import { randomBytes, timingSafeEqual } from 'node:crypto'
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { networkInterfaces } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { apiRuntimeStats, createApiMiddleware, createLocalApiMiddleware, isValidDeviceAccessToken, sweepApiCaches } from '../api/_lib/musicApi.js'
import {
  hasForwardedClientHeaders,
  isConnectTunnelHost,
  isDesktopAuthPath,
  isHealthPath,
  isLoopbackRequest,
  isLocalOnlyPath,
  isNetworkInfoPath,
  isPairingPath,
} from './accessGuard.js'
import { createDesktopLocalRoutes } from './localRoutes.js'

/**
 * youtubei.js mencetak stack "JIT generated this class" untuk node YouTube baru.
 * Itu bukan kegagalan stream dan hanya mengganggu backend.log, jadi disaring.
 */
const nativeWarn = console.warn.bind(console)
const nativeError = console.error.bind(console)
const isParserNoise = (args: unknown[]): boolean =>
  args.some((item) => typeof item === 'string' && item.startsWith('[YOUTUBEJS][Parser]'))
console.warn = (...args: unknown[]): void => { if (!isParserNoise(args)) nativeWarn(...args) }
console.error = (...args: unknown[]): void => { if (!isParserNoise(args)) nativeError(...args) }

const HOST = '0.0.0.0'
const LOOPBACK_HOST = '127.0.0.1'
const PORT = Number(process.env.SONIV_PORT ?? 3001) || 3001
const PRIVATE_IPV4 = /^(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|169\.254\.\d{1,3}\.\d{1,3})$/
/** Token LAN dibuat sekali per proses; desktop loopback tidak pernah memakainya. */
const LAN_TOKEN = randomBytes(24).toString('hex')
const DEFAULT_PUBLIC_CONNECT_URL = 'https://connect.soniv.my.id'

function publicConnectUrl(): string {
  const raw = process.env.SONIV_PUBLIC_CONNECT_URL?.trim() ?? ''
  if (!raw) return DEFAULT_PUBLIC_CONNECT_URL
  try {
    const parsed = new URL(raw)
    if (parsed.protocol !== 'https:' || !isConnectTunnelHost(parsed.hostname)) return DEFAULT_PUBLIC_CONNECT_URL
    return parsed.origin
  } catch {
    return DEFAULT_PUBLIC_CONNECT_URL
  }
}
const localApi = createLocalApiMiddleware()
const desktopRoutes = createDesktopLocalRoutes()
const api = createApiMiddleware()

const scriptDir = path.dirname(fileURLToPath(import.meta.url))

function readBuildInfo(): { version: string; buildId: string } {
  try {
    const info = JSON.parse(readFileSync(path.join(scriptDir, 'build-info.json'), 'utf8')) as {
      version?: string
      buildId?: string
    }
    return {
      version: info.version || '1.0.0',
      buildId: info.buildId || 'dev',
    }
  } catch {
    return { version: '1.0.0', buildId: 'dev' }
  }
}

const BUILD_INFO = readBuildInfo()
const siblingDist = path.join(scriptDir, 'dist')
const repoDist = path.resolve(scriptDir, '../../../dist')
const DIST_DIR = process.env.SONIV_DIST_DIR
  ? path.resolve(process.env.SONIV_DIST_DIR)
  : [siblingDist, repoDist].find((directory) => existsSync(path.join(directory, 'index.html'))) ?? siblingDist

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
}

function lanAddresses(): string[] {
  const found: string[] = []
  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (!entry || entry.internal) continue
      if (entry.family !== 4 && entry.family !== 'IPv4') continue
      if (!PRIVATE_IPV4.test(entry.address) || found.includes(entry.address)) continue
      found.push(entry.address)
    }
  }
  const rank = (address: string) => {
    if (address.startsWith('192.168.')) return 0
    if (address.startsWith('10.')) return 1
    if (address.startsWith('172.')) return 2
    return 3
  }
  return found.sort((left, right) => (
    rank(left) - rank(right) || left.localeCompare(right, undefined, { numeric: true })
  ))
}

/**
 * Hanya origin yang benar-benar dikenal yang mendapat header CORS.
 * Loopback boleh dari port apa pun (dev/Tauri); IP LAN hanya dari port 3001
 * dan harus cocok dengan antarmuka jaringan yang sedang aktif.
 * Tunnel publik hanya diizinkan untuk host connect yang eksplisit.
 */
function isAllowedOrigin(origin: string): boolean {
  let url: URL
  try {
    url = new URL(origin)
  } catch {
    return false
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (url.protocol === 'http:') {
    if (host === 'localhost' || host === '127.0.0.1' || host === 'tauri.localhost' || host === '::1') {
      return true
    }
    return url.port === String(PORT) && lanAddresses().includes(host)
  }
  if (url.protocol === 'https:') {
    if (host === 'tauri.localhost') return true
    if (host === 'soniv.my.id' || host === 'www.soniv.my.id') return true
    const configured = publicConnectUrl()
    try {
      if (new URL(configured).origin === url.origin) return true
    } catch {
      // Abaikan konfigurasi yang tidak sah; allowlist default tetap berlaku.
    }
    return isConnectTunnelHost(host)
  }
  return false
}

function requestHost(req: IncomingMessage, fallback: URL): string {
  const forwarded = req.headers['x-forwarded-host']
  const raw = typeof forwarded === 'string' && forwarded.trim()
    ? forwarded.split(',')[0]?.trim() ?? ''
    : (req.headers.host ?? '')
  const value = raw || fallback.host
  try {
    return new URL(`http://${value}`).hostname.toLowerCase().replace(/^\[|\]$/g, '')
  } catch {
    return ''
  }
}

function isPublicTunnelRequest(req: IncomingMessage, url: URL): boolean {
  return hasForwardedClientHeaders(req) || isConnectTunnelHost(requestHost(req, url))
}

function readLanToken(req: IncomingMessage, url: URL): string {
  const header = req.headers['x-soniv-token']
  if (typeof header === 'string' && header.trim()) return header.trim()
  return url.searchParams.get('token')?.trim() ?? ''
}

function isValidLanToken(value: string): boolean {
  if (!value) return false
  const provided = Buffer.from(value)
  const expected = Buffer.from(LAN_TOKEN)
  return provided.length === expected.length && timingSafeEqual(provided, expected)
}

/** Aset yang cukup untuk memuat halaman /connect tanpa membuka seluruh SPA. */
function isPublicStaticPath(pathname: string): boolean {
  if (pathname === '/' || pathname === '/connect' || pathname === '/connect/' || pathname === '/index.html') {
    return true
  }
  if (pathname.startsWith('/assets/')) return true
  return [
    '/favicon.ico',
    '/favicon.svg',
    '/soniv-logo.svg',
    '/manifest.webmanifest',
    '/site.webmanifest',
    '/robots.txt',
  ].includes(pathname)
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(body))
}

function applyLocalHeaders(req: IncomingMessage, res: ServerResponse): boolean {
  const origin = req.headers.origin
  const allowed = typeof origin === 'string' && isAllowedOrigin(origin)
  res.setHeader('Vary', 'Origin')
  if (allowed) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, DELETE, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range, X-Soniv-Token')
    res.setHeader('Access-Control-Expose-Headers', 'Accept-Ranges, Content-Range, Content-Length, X-Soniv-Audio, X-Soniv-Source')
  }

  if (req.method === 'OPTIONS') {
    if (!allowed) {
      sendJson(res, 403, { error: 'Origin tidak diizinkan', code: 'ORIGIN_FORBIDDEN' })
      return true
    }
    res.statusCode = 204
    res.end()
    return true
  }
  return false
}

function serveStatic(req: IncomingMessage, res: ServerResponse, pathname: string): void {
  const entry = path.join(DIST_DIR, 'index.html')
  if (!existsSync(entry)) {
    sendJson(res, 503, { error: 'Aset antarmuka belum tersedia', code: 'DIST_NOT_FOUND' })
    return
  }

  let decoded: string
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    sendJson(res, 400, { error: 'Alamat tidak sah', code: 'BAD_PATH' })
    return
  }

  const root = path.resolve(DIST_DIR)
  const requested = path.resolve(root, decoded.replace(/^\/+/, '') || 'index.html')
  if (requested !== root && !requested.startsWith(`${root}${path.sep}`)) {
    sendJson(res, 403, { error: 'Akses ditolak', code: 'PATH_FORBIDDEN' })
    return
  }

  let file = requested
  try {
    if (!existsSync(file) || !statSync(file).isFile() || !path.extname(file)) {
      file = entry
    }
    if (!existsSync(file) || !statSync(file).isFile()) {
      sendJson(res, 404, { error: 'Berkas tidak ditemukan', code: 'FILE_NOT_FOUND' })
      return
    }
  } catch {
    sendJson(res, 404, { error: 'Berkas tidak ditemukan', code: 'FILE_NOT_FOUND' })
    return
  }

  const extension = path.extname(file).toLowerCase()
  res.statusCode = 200
  res.setHeader('Content-Type', MIME[extension] ?? 'application/octet-stream')
  res.setHeader('Cache-Control', extension === '.html'
    ? 'no-cache'
    : 'public, max-age=31536000, immutable')
  if (req.method === 'HEAD') {
    res.end()
    return
  }
  createReadStream(file).pipe(res)
}

/* ------------------------------------------------------------------ *
 * OAuth Google desktop lewat browser sistem + callback loopback.
 * State & nonce sekali pakai, TTL 5 menit, polling maksimal 3 menit.
 * ------------------------------------------------------------------ */

type DesktopAuthConfig = {
  apiKey: string
  authDomain: string
  projectId: string
  storageBucket: string
  messagingSenderId: string
  appId: string
}

type DesktopAuthSession = {
  nonce: string
  createdAt: number
  firebaseConfig: DesktopAuthConfig
  idToken?: string
  accessToken?: string
}

const DESKTOP_AUTH_TTL_MS = 5 * 60 * 1000
const desktopAuthSessions = new Map<string, DesktopAuthSession>()

function desktopAuthCleanup(): void {
  const now = Date.now()
  for (const [state, session] of desktopAuthSessions) {
    if (now - session.createdAt > DESKTOP_AUTH_TTL_MS) desktopAuthSessions.delete(state)
  }
}

function asNonEmptyString(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function parseDesktopConfig(value: unknown): DesktopAuthConfig | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  const config: DesktopAuthConfig = {
    apiKey: asNonEmptyString(record.apiKey, 200),
    authDomain: asNonEmptyString(record.authDomain, 200),
    projectId: asNonEmptyString(record.projectId, 120),
    storageBucket: asNonEmptyString(record.storageBucket, 200),
    messagingSenderId: asNonEmptyString(record.messagingSenderId, 80),
    appId: asNonEmptyString(record.appId, 200),
  }
  if (!config.apiKey || !config.authDomain || !config.projectId || !config.appId) return null
  if (!/^[a-z0-9.-]+\.firebaseapp\.com$/i.test(config.authDomain)) return null
  if (!/^[a-z0-9-]+$/i.test(config.projectId)) return null
  return config
}

function readRequestBody(req: IncomingMessage, limit = 64 * 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0
    let tooLarge = false
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > limit) {
        tooLarge = true
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (tooLarge) reject(new Error('BODY_TOO_LARGE'))
      else resolve(Buffer.concat(chunks).toString('utf8'))
    })
    req.on('error', reject)
  })
}

function sendHtml(res: ServerResponse, status: number, html: string): void {
  res.statusCode = status
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.end(html)
}

function desktopAuthPage(state: string, nonce: string, config: DesktopAuthConfig): string {
  const payload = JSON.stringify({ state, nonce, config }).replace(/</g, '\\u003c')
  return `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Masuk soniv</title>
<style>
:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0d0c;color:#f3f7f4;font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}
.card{width:min(92vw,420px);background:#141816;border-radius:28px;padding:32px;box-shadow:0 30px 90px rgba(0,0,0,.65)}
h1{margin:0;font-size:24px;letter-spacing:-.03em}p{color:#a7b0aa;font-size:14px;line-height:1.6}
button{width:100%;height:48px;border:0;border-radius:999px;background:#25F16B;color:#04140a;font-size:15px;font-weight:800;cursor:pointer}
button:disabled{opacity:.6;cursor:wait}.status{min-height:20px;font-size:13px;color:#25F16B}.err{color:#ff8080}.small{font-size:11px;color:#77807a}
</style></head><body><main class="card">
<p style="margin:0 0 6px;font-size:11px;font-weight:800;letter-spacing:.18em;color:#77807a">SONIV DESKTOP</p>
<h1>Masuk dengan Google</h1>
<p>Login ini menghubungkan aktivitas PC dan Android. Setelah selesai, kembali ke aplikasi soniv.</p>
<button id="login" type="button">Lanjutkan dengan Google</button>
<p id="status" class="status" role="status" aria-live="polite"></p>
<p class="small">Halaman ini hanya dapat diakses dari perangkat ini. Jangan tutup sebelum login selesai.</p>
</main>
<script src="https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js"></script>
<script src="https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js"></script>
<script>
(function(){
  var DATA = ${payload};
  var status = document.getElementById('status');
  var button = document.getElementById('login');
  function setStatus(text, isError){ status.textContent = text; status.className = 'status' + (isError ? ' err' : ''); }
  try { firebase.initializeApp(DATA.config); } catch (error) { setStatus('Firebase gagal dimuat: ' + error.message, true); return; }
  var auth = firebase.auth();
  button.addEventListener('click', function(){
    button.disabled = true;
    setStatus('Membuka jendela Google...');
    var provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    auth.signInWithPopup(provider).then(function(result){
      var cred = result && result.credential ? result.credential : null;
      var idToken = cred && cred.idToken ? cred.idToken : '';
      var accessToken = cred && cred.accessToken ? cred.accessToken : '';
      if (!idToken && !accessToken) throw new Error('Google tidak mengembalikan kredensial login.');
      setStatus('Memverifikasi akun...');
      return fetch('/api/auth/google/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: DATA.state, nonce: DATA.nonce, idToken: idToken, accessToken: accessToken })
      });
    }).then(function(response){
      if (!response.ok) throw new Error('Server menolak sesi login (' + response.status + ').');
      setStatus('Berhasil! Kembali ke soniv...');
      button.textContent = 'Login selesai';
      setTimeout(function(){ window.close(); }, 1200);
    }).catch(function(error){
      button.disabled = false;
      setStatus(error && error.message ? error.message : 'Login gagal. Coba lagi.', true);
    });
  });
})();
</script></body></html>`
}

async function handleDesktopAuth(req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> {
  const pathname = url.pathname
  if (pathname === '/api/auth/google/start' && req.method === 'POST') {
    desktopAuthCleanup()
    let body: unknown
    try {
      body = JSON.parse(await readRequestBody(req))
    } catch {
      sendJson(res, 400, { error: 'Body login tidak sah', code: 'BAD_BODY' })
      return true
    }
    const config = parseDesktopConfig((body as { firebaseConfig?: unknown } | null)?.firebaseConfig)
    if (!config) {
      sendJson(res, 400, { error: 'Konfigurasi Firebase tidak sah', code: 'BAD_FIREBASE_CONFIG' })
      return true
    }
    const state = randomBytes(24).toString('hex')
    const nonce = randomBytes(24).toString('hex')
    desktopAuthSessions.set(state, { nonce, createdAt: Date.now(), firebaseConfig: config })
    sendJson(res, 200, {
      state,
      url: `http://${LOOPBACK_HOST}:${PORT}/api/auth/google/authorize?state=${state}`,
      expiresAt: Date.now() + DESKTOP_AUTH_TTL_MS,
    })
    return true
  }

  if (pathname === '/api/auth/google/start' && req.method === 'DELETE') {
    const state = url.searchParams.get('state')?.trim() ?? ''
    if (state) desktopAuthSessions.delete(state)
    sendJson(res, 200, { ok: true })
    return true
  }

  if (pathname === '/api/auth/google/authorize' && (req.method === 'GET' || req.method === 'HEAD')) {
    desktopAuthCleanup()
    const state = url.searchParams.get('state')?.trim() ?? ''
    const session = desktopAuthSessions.get(state)
    if (!session) {
      sendHtml(res, 410, '<!doctype html><meta charset="utf-8"><title>Sesi berakhir</title><body style="background:#0b0d0c;color:#f3f7f4;font-family:sans-serif;padding:40px"><h1>Sesi login berakhir</h1><p>Kembali ke soniv lalu coba lagi.</p></body>')
      return true
    }
    if (req.method === 'HEAD') {
      res.statusCode = 200
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.end()
      return true
    }
    sendHtml(res, 200, desktopAuthPage(state, session.nonce, session.firebaseConfig))
    return true
  }

  if (pathname === '/api/auth/google/complete' && req.method === 'POST') {
    desktopAuthCleanup()
    let body: { state?: unknown; nonce?: unknown; idToken?: unknown; accessToken?: unknown }
    try {
      body = JSON.parse(await readRequestBody(req, 16 * 1024)) as typeof body
    } catch {
      sendJson(res, 400, { error: 'Body callback tidak sah', code: 'BAD_BODY' })
      return true
    }
    const state = asNonEmptyString(body.state, 128)
    const nonce = asNonEmptyString(body.nonce, 128)
    const idToken = asNonEmptyString(body.idToken, 16 * 1024)
    const accessToken = asNonEmptyString(body.accessToken, 4 * 1024)
    const session = desktopAuthSessions.get(state)
    if (!session) {
      sendJson(res, 410, { error: 'Sesi login berakhir', code: 'STATE_NOT_FOUND' })
      return true
    }
    if (session.nonce !== nonce) {
      sendJson(res, 403, { error: 'Nonce login tidak cocok', code: 'NONCE_MISMATCH' })
      return true
    }
    if (session.idToken || session.accessToken) {
      sendJson(res, 409, { error: 'Sesi login sudah dipakai', code: 'STATE_ALREADY_USED' })
      return true
    }
    // id_token Google berbentuk JWT; access token OAuth bersifat opaque.
    if (idToken && idToken.split('.').length !== 3) {
      sendJson(res, 400, { error: 'ID token tidak sah', code: 'BAD_ID_TOKEN' })
      return true
    }
    if (!idToken && !accessToken) {
      sendJson(res, 400, { error: 'Kredensial Google tidak dikirim', code: 'MISSING_CREDENTIAL' })
      return true
    }
    session.idToken = idToken || undefined
    session.accessToken = accessToken || undefined
    sendJson(res, 200, { ok: true })
    return true
  }

  if (pathname === '/api/auth/google/poll' && req.method === 'GET') {
    desktopAuthCleanup()
    const state = url.searchParams.get('state')?.trim() ?? ''
    const session = desktopAuthSessions.get(state)
    if (!session) {
      sendJson(res, 404, { error: 'Sesi login tidak ditemukan', code: 'STATE_NOT_FOUND' })
      return true
    }
    if (session.idToken || session.accessToken) {
      const idToken = session.idToken ?? ''
      const accessToken = session.accessToken ?? ''
      desktopAuthSessions.delete(state)
      sendJson(res, 200, { idToken, accessToken })
      return true
    }
    sendJson(res, 200, { pending: true })
    return true
  }

  sendJson(res, 404, { error: 'Rute login tidak ditemukan', code: 'ROUTE_NOT_FOUND' })
  return true
}

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://${LOOPBACK_HOST}:${PORT}`)
  const pathname = url.pathname
  const method = req.method ?? 'GET'
  const loopback = isLoopbackRequest(req)
  const publicTunnel = !loopback && isPublicTunnelRequest(req, url)

  // Rute login tidak boleh menyentuh CORS/LAN sama sekali: non-loopback selalu 403.
  if (isDesktopAuthPath(pathname) && !loopback) {
    sendJson(res, 403, { error: 'Hanya tersedia dari perangkat ini', code: 'LOOPBACK_ONLY' })
    return
  }

  if (applyLocalHeaders(req, res)) return

  if (isDesktopAuthPath(pathname)) {
    void handleDesktopAuth(req, res, url).catch((error) => {
      if (res.headersSent || res.writableEnded) return
      sendJson(res, 500, { error: error instanceof Error ? error.message : 'Login gagal', code: 'AUTH_INTERNAL' })
    })
    return
  }

  if (isHealthPath(pathname, method)) {
    if (!loopback) {
      sendJson(res, 403, { error: 'Hanya tersedia dari perangkat ini', code: 'LOOPBACK_ONLY' })
      return
    }
    const runtime = apiRuntimeStats()
    res.statusCode = 200
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.end(method === 'HEAD' ? undefined : JSON.stringify({
      ok: true,
      service: 'soniv-backend',
      version: BUILD_INFO.version,
      buildId: BUILD_INFO.buildId,
      caches: runtime.caches,
      connectSessions: runtime.connectSessions,
      connectFailures: runtime.connectFailures,
    }))
    return
  }

  if (isNetworkInfoPath(pathname, method)) {
    if (!loopback) {
      sendJson(res, 403, { error: 'Hanya tersedia dari perangkat ini', code: 'LOOPBACK_ONLY' })
      return
    }
    const addresses = lanAddresses()
    const address = addresses[0] ?? LOOPBACK_HOST
    const body = {
      ok: true,
      ip: address,
      port: PORT,
      address,
      baseUrl: `http://${address}:${PORT}`,
      publicConnectUrl: publicConnectUrl(),
      addresses,
      lanToken: LAN_TOKEN,
    }
    res.statusCode = 200
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.end(method === 'HEAD' ? undefined : JSON.stringify(body))
    return
  }

  // Perpustakaan lokal dan cache offline tidak pernah boleh dibuka dari LAN,
  // bahkan dengan token yang sah. Balas 403 sebelum gerbang token.
  if (!loopback && isLocalOnlyPath(pathname)) {
    sendJson(res, 403, { error: 'Hanya tersedia dari perangkat ini', code: 'LOOPBACK_ONLY' })
    return
  }

  // Persetujuan/penolakan/pencabutan perangkat hanya boleh dari desktop.
  if (!loopback && (pathname === '/api/connect-approve' || pathname === '/api/connect-revoke')) {
    sendJson(res, 403, { error: 'Hanya tersedia dari perangkat ini', code: 'LOOPBACK_ONLY' })
    return
  }

  // Request tunnel publik harus memakai host yang eksplisit dan origin yang sah
  // untuk mencegah DNS rebinding / pemakaian tunnel sebagai proxy terbuka.
  if (publicTunnel) {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : ''
    if (origin && !isAllowedOrigin(origin)) {
      sendJson(res, 403, { error: 'Origin tidak diizinkan', code: 'ORIGIN_FORBIDDEN' })
      return
    }
    if (!isConnectTunnelHost(requestHost(req, url))) {
      sendJson(res, 404, { error: 'Berkas tidak ditemukan', code: 'FILE_NOT_FOUND' })
      return
    }
  }

  if (!loopback) {
    if (pathname.startsWith('/api/')) {
      // Ping publik dipakai halaman web untuk mengecek apakah PC/tunnel aktif.
      if (pathname === '/api/connect-ping' && (method === 'GET' || method === 'HEAD')) {
        sendJson(res, 200, { ok: true, service: 'soniv-connect' })
        return
      }
      const token = readLanToken(req, url)
      if (isPairingPath(pathname)) {
        // Token QR hanya boleh dipakai untuk meminta izin. Token perangkat yang
        // sudah disetujui desktop tetap diterima agar polling tetap mulus.
        if (!isValidLanToken(token) && !isValidDeviceAccessToken(token)) {
          sendJson(res, 401, { error: 'Akses LAN tidak diizinkan', code: 'LAN_TOKEN_REQUIRED' })
          return
        }
      } else if (!isValidDeviceAccessToken(token)) {
        sendJson(res, 401, {
          error: 'Ponsel belum diizinkan di komputer. Pindai QR lagi, lalu tekan Izinkan di desktop.',
          code: 'DEVICE_TOKEN_REQUIRED',
        })
        return
      }
    } else if (!isPublicStaticPath(pathname)) {
      sendJson(res, 404, { error: 'Berkas tidak ditemukan', code: 'FILE_NOT_FOUND' })
      return
    }
  }

  desktopRoutes(req, res, () => {
    localApi(req, res, () => {
      api(req, res, () => {
        if (res.headersSent || res.writableEnded) return
        if (pathname.startsWith('/api/')) {
          sendJson(res, 404, { error: 'Rute tidak ditemukan', code: 'ROUTE_NOT_FOUND' })
          return
        }
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          res.statusCode = 405
          res.setHeader('Allow', 'GET, HEAD')
          res.end()
          return
        }
        serveStatic(req, res, pathname)
      })
    })
  })
})

const isMainModule = !process.env.VITEST && process.argv[1] && (
  process.argv[1].endsWith('standalone.js') || process.argv[1].endsWith('standalone.ts') || process.argv[1].endsWith('standalone.mjs')
)

/** Sapu cache dan sesi sambung tiap lima menit agar memori tidak menumpuk saat idle. */
const CACHE_SWEEP_INTERVAL_MS = 5 * 60 * 1000
let cacheSweepTimer: ReturnType<typeof setInterval> | null = null

function shutdown(signal: string): void {
  if (cacheSweepTimer) clearInterval(cacheSweepTimer)
  console.log(`[soniv] backend berhenti (${signal})`)
  server.close(() => process.exit(0))
  // Stream yang masih terbuka dapat menahan server.close(); batasi waktu tunggu.
  const forceExit = setTimeout(() => process.exit(0), 3000)
  forceExit.unref()
}

if (isMainModule) {
  cacheSweepTimer = setInterval(sweepApiCaches, CACHE_SWEEP_INTERVAL_MS)
  cacheSweepTimer.unref()
  process.once('SIGINT', () => shutdown('SIGINT'))
  process.once('SIGTERM', () => shutdown('SIGTERM'))
}

// Potongan audio berikutnya memakai koneksi yang sama; kurangi jeda antar Range.
server.keepAliveTimeout = 65_000
server.headersTimeout = 70_000

const listenHost = process.env.SONIV_BIND_HOST?.trim() || HOST
const listenPort = Number(process.env.SONIV_PORT ?? PORT) || PORT

if (isMainModule) {
  server.listen(listenPort, listenHost, () => {
    const lan = lanAddresses().map((address) => `http://${address}:${listenPort}`).join(', ')
    console.log(`[soniv] backend lokal aktif di http://${LOOPBACK_HOST}:${listenPort}${lan ? ` | LAN: ${lan}` : ''}`)
  })
}

export { server, isAllowedOrigin }
