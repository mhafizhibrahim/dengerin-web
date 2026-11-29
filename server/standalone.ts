import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { createApiMiddleware, createLocalApiMiddleware } from '../api/_lib/musicApi.js'

const HOST = '127.0.0.1'
const PORT = 3001
const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|tauri\.localhost)(:\d+)?$/i

const localApi = createLocalApiMiddleware()
const api = createApiMiddleware()

function applyLocalHeaders(req: IncomingMessage, res: ServerResponse): boolean {
  const origin = req.headers.origin
  if (origin && LOCAL_ORIGIN.test(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*')
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range')
  res.setHeader('Access-Control-Expose-Headers', 'Accept-Ranges, Content-Range, Content-Length, X-Dengerin-Audio')

  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
    return true
  }
  return false
}

const server = createServer((req, res) => {
  if (applyLocalHeaders(req, res)) return

  const pathname = new URL(req.url ?? '/', `http://${HOST}:${PORT}`).pathname
  if (pathname === '/health' && (req.method === 'GET' || req.method === 'HEAD')) {
    res.statusCode = 200
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.end(req.method === 'HEAD' ? undefined : JSON.stringify({ ok: true, service: 'dengerin-backend' }))
    return
  }

  localApi(req, res, () => {
    api(req, res, () => {
      if (res.headersSent || res.writableEnded) return
      res.statusCode = 404
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify({ error: 'Rute tidak ditemukan', code: 'ROUTE_NOT_FOUND' }))
    })
  })
})

// Potongan audio berikutnya memakai koneksi yang sama; kurangi jeda antar Range.
server.keepAliveTimeout = 65_000
server.headersTimeout = 70_000

server.listen(PORT, HOST, () => {
  console.log(`[dengerin] backend lokal aktif di http://${HOST}:${PORT}`)
})
