import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { networkInterfaces } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApiMiddleware, createLocalApiMiddleware } from '../api/_lib/musicApi.js'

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
const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|tauri\.localhost)(:\d+)?$/i
const PRIVATE_IPV4 = /^(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|169\.254\.\d{1,3}\.\d{1,3})$/

const localApi = createLocalApiMiddleware()
const api = createApiMiddleware()

const scriptDir = path.dirname(fileURLToPath(import.meta.url))

function readBuildInfo(): { version: string; buildId: string } {
  try {
    const info = JSON.parse(readFileSync(path.join(scriptDir, 'build-info.json'), 'utf8')) as {
      version?: string
      buildId?: string
    }
    return {
      version: info.version || '0.1.0',
      buildId: info.buildId || 'dev',
    }
  } catch {
    return { version: '0.1.0', buildId: 'dev' }
  }
}

const BUILD_INFO = readBuildInfo()
const siblingDist = path.join(scriptDir, 'dist')
const repoDist = path.resolve(scriptDir, '../../../dist')
const DIST_DIR = process.env.DENGERIN_DIST_DIR
  ? path.resolve(process.env.DENGERIN_DIST_DIR)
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

function isAllowedOrigin(origin: string): boolean {
  if (LOCAL_ORIGIN.test(origin)) return true
  try {
    const url = new URL(origin)
    if (!/^https?:$/.test(url.protocol)) return false
    const host = url.hostname.replace(/^\[|\]$/g, '')
    return host === '::1' || PRIVATE_IPV4.test(host)
  } catch {
    return false
  }
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(body))
}

function applyLocalHeaders(req: IncomingMessage, res: ServerResponse): boolean {
  const origin = req.headers.origin
  if (typeof origin === 'string' && (LOCAL_ORIGIN.test(origin) || isAllowedOrigin(origin))) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*')
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range')
  res.setHeader('Access-Control-Expose-Headers', 'Accept-Ranges, Content-Range, Content-Length, X-Dengerin-Audio, X-Dengerin-Source')

  if (req.method === 'OPTIONS') {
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

  const pathname = new URL(req.url ?? '/', `http://${LOOPBACK_HOST}:${PORT}`).pathname

  if (pathname === '/health' && (req.method === 'GET' || req.method === 'HEAD')) {
    res.statusCode = 200
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.end(req.method === 'HEAD' ? undefined : JSON.stringify({
      ok: true,
      service: 'dengerin-backend',
      version: BUILD_INFO.version,
      buildId: BUILD_INFO.buildId,
    }))
    return
  }

  if (pathname === '/api/network-info' && (req.method === 'GET' || req.method === 'HEAD')) {
    const addresses = lanAddresses()
    const address = addresses[0] ?? LOOPBACK_HOST
    const body = {
      ok: true,
      port: PORT,
      address,
      baseUrl: `http://${address}:${PORT}`,
      addresses,
    }
    res.statusCode = 200
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.end(req.method === 'HEAD' ? undefined : JSON.stringify(body))
    return
  }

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

// Potongan audio berikutnya memakai koneksi yang sama; kurangi jeda antar Range.
server.keepAliveTimeout = 65_000
server.headersTimeout = 70_000

server.listen(PORT, HOST, () => {
  const lan = lanAddresses().map((address) => `http://${address}:${PORT}`).join(', ')
  console.log(`[dengerin] backend lokal aktif di http://${LOOPBACK_HOST}:${PORT}${lan ? ` | LAN: ${lan}` : ''}`)
})
