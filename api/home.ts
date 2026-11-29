import type { IncomingMessage, ServerResponse } from 'node:http'
import { handleApiRequest } from '../server/musicApi.js'

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    await handleApiRequest(req, res)
  } catch (error) {
    const message = error instanceof Error && error.message ? error.message : 'Permintaan gagal'
    if (!res.headersSent) {
      res.statusCode = 500
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.setHeader('Cache-Control', 'no-store')
      res.end(JSON.stringify({ error: message, code: 'FUNCTION_INVOCATION_FAILED' }))
    } else if (!res.writableEnded) {
      res.end()
    }
  }
}
