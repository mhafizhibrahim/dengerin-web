import type { IncomingMessage, ServerResponse } from 'node:http'
import { handleIceServers } from './_lib/iceServers.js'

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    await handleIceServers(req, res)
  } catch {
    if (!res.headersSent) {
      res.statusCode = 500
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.setHeader('Cache-Control', 'no-store')
      res.end(JSON.stringify({ error: 'Konfigurasi ICE tidak tersedia', code: 'ICE_SERVERS_FAILED' }))
    } else if (!res.writableEnded) {
      res.end()
    }
  }
}
