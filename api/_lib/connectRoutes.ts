import type { IncomingMessage } from 'node:http'

/**
 * Vercel Hobby hanya mengizinkan 12 Serverless Function per deployment, jadi
 * `/api/ice-servers` ditulis ulang oleh `vercel.json` ke `api/connect-session.ts`
 * memakai penanda query. Deteksi ini juga menerima path asli supaya tetap benar
 * bila runtime meneruskan URL sebelum rewrite.
 */
export const ICE_SERVERS_PATH = '/api/ice-servers'

export function isIceServersRequest(req: Pick<IncomingMessage, 'url'>): boolean {
  const url = req.url || ''
  const queryStart = url.indexOf('?')
  const pathname = queryStart < 0 ? url : url.slice(0, queryStart)
  if (pathname === ICE_SERVERS_PATH) return true
  if (queryStart < 0) return false
  return new URLSearchParams(url.slice(queryStart + 1)).get('__soniv') === 'ice-servers'
}
