import { randomBytes, timingSafeEqual } from 'node:crypto'
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { networkInterfaces } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApiMiddleware, createLocalApiMiddleware } from '../api/_lib/musicApi.js'
import { createDesktopLocalRoutes, isLocalOnlyPath } from './localRoutes.js'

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
const PORT = 3001
const PRIVATE_IPV4 = /^(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|169\.254\.\d{1,3}\.\d{1,3})$/
const LOOPBACK_ADDRESSES = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])
/** Token LAN dibuat sekali per proses; desktop loopback tidak pernah memakainya. */
const LAN_TOKEN = randomBytes(24).toString('hex')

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

function isLoopbackAddress(address: string | undefined): boolean {
  return typeof address === 'string' && LOOPBACK_ADDRESSES.has(address)
}

function isLoopbackRequest(req: IncomingMessage): boolean {
  return isLoopbackAddress(req.socket.remoteAddress)
}

/**
 * Hanya origin yang benar-benar dikenal yang mendapat header CORS.
 * Loopback boleh dari port apa pun (dev/Tauri); IP LAN hanya dari port 3001
 * dan harus cocok dengan antarmuka jaringan yang sedang aktif.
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
  if (url.protocol === 'https:') return host === 'tauri.localhost'
  return false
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

const server = createServer((req, res) => {
  if (applyLocalHeaders(req, res)) return

  const url = new URL(req.url ?? '/', `http://${LOOPBACK_HOST}:${PORT}`)
  const pathname = url.pathname
  const loopback = isLoopbackRequest(req)

  if (pathname === '/health' && (req.method === 'GET' || req.method === 'HEAD')) {
    if (!loopback) {
      sendJson(res, 403, { error: 'Hanya tersedia dari perangkat ini', code: 'LOOPBACK_ONLY' })
      return
    }
    res.statusCode = 200
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.end(req.method === 'HEAD' ? undefined : JSON.stringify({
      ok: true,
      service: 'soniv-backend',
      version: BUILD_INFO.version,
      buildId: BUILD_INFO.buildId,
    }))
    return
  }

  if (pathname === '/api/network-info' && (req.method === 'GET' || req.method === 'HEAD')) {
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
      addresses,
      lanToken: LAN_TOKEN,
    }
    res.statusCode = 200
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.end(req.method === 'HEAD' ? undefined : JSON.stringify(body))
    return
  }

  // Perpustakaan lokal dan cache offline tidak pernah boleh dibuka dari LAN,
  // bahkan dengan token yang sah. Balas 403 sebelum gerbang token.
  if (!loopback && isLocalOnlyPath(pathname)) {
    sendJson(res, 403, { error: 'Hanya tersedia dari perangkat ini', code: 'LOOPBACK_ONLY' })
    return
  }

  if (!loopback) {
    if (pathname.startsWith('/api/')) {
      if (!isValidLanToken(readLanToken(req, url))) {
        sendJson(res, 401, { error: 'Akses LAN tidak diizinkan', code: 'LAN_TOKEN_REQUIRED' })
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

// Potongan audio berikutnya memakai koneksi yang sama; kurangi jeda antar Range.
server.keepAliveTimeout = 65_000
server.headersTimeout = 70_000

server.listen(PORT, HOST, () => {
  const lan = lanAddresses().map((address) => `http://${address}:${PORT}`).join(', ')
  console.log(`[soniv] backend lokal aktif di http://${LOOPBACK_HOST}:${PORT}${lan ? ` | LAN: ${lan}` : ''}`)
})
