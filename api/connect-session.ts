import type { IncomingMessage, ServerResponse } from 'node:http'
import { isIceServersRequest } from './_lib/connectRoutes.js'
import { handleIceServers } from './_lib/iceServers.js'
import { handleApiRequest } from './_lib/musicApi.js'

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const iceServers = isIceServersRequest(req)
  try {
    if (iceServers) {
      await handleIceServers(req, res)
      return
    }
    await handleApiRequest(req, res)
  } catch (error) {
    const message = error instanceof Error && error.message ? error.message : 'Permintaan gagal'
    if (!res.headersSent) {
      res.statusCode = 500
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.setHeader('Cache-Control', 'no-store')
      res.end(JSON.stringify(
        iceServers
          ? { error: 'Konfigurasi ICE tidak tersedia', code: 'ICE_SERVERS_FAILED' }
          : { error: message, code: 'FUNCTION_INVOCATION_FAILED' },
      ))
    } else if (!res.writableEnded) {
      res.end()
    }
  }
}
