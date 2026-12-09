import type { IncomingMessage } from 'node:http'

/** Alamat loopback yang diterima dari kernel pada berbagai platform. */
export const LOOPBACK_ADDRESSES: ReadonlySet<string> = new Set([
  '127.0.0.1',
  '::1',
  '::ffff:127.0.0.1',
])

export function isLoopbackAddress(address: string | undefined): boolean {
  return typeof address === 'string' && LOOPBACK_ADDRESSES.has(address)
}

function headerValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0]?.trim() ?? ''
  return typeof value === 'string' ? value.trim() : ''
}

function normalizeHostname(value: string): string {
  return value.trim().toLowerCase().replace(/^\[|\]$/g, '')
}

function hostHeaderHostname(req: IncomingMessage): string {
  const host = headerValue(req.headers?.host)
  if (!host) return ''
  try {
    return normalizeHostname(new URL(`http://${host}`).hostname)
  } catch {
    return normalizeHostname(host.replace(/:\d+$/, ''))
  }
}

/**
 * Request dari Cloudflare Tunnel/local reverse proxy masuk lewat socket loopback,
 * tetapi membawa header forwarding. Ini harus diperlakukan sebagai remote agar
 * endpoint loopback-only tidak bocor ke internet.
 */
export function hasForwardedClientHeaders(req: IncomingMessage): boolean {
  const headers = (req.headers ?? {}) as IncomingMessage['headers']
  return Boolean(
    headerValue(headers['cf-connecting-ip'])
    || headerValue(headers['cf-ray'])
    || headerValue(headers['cf-visitor'])
    || headerValue(headers['x-forwarded-for'])
    || headerValue(headers['x-real-ip'])
    || headerValue(headers['forwarded'])
    || headerValue(headers['true-client-ip']),
  )
}

export function isLoopbackHostHeader(req: IncomingMessage): boolean {
  const host = hostHeaderHostname(req)
  return host === '' || host === '127.0.0.1' || host === 'localhost' || host === '::1'
}

export function isLoopbackRequest(req: IncomingMessage): boolean {
  return isLoopbackAddress(req.socket.remoteAddress)
    && !hasForwardedClientHeaders(req)
    && isLoopbackHostHeader(req)
}

/** Hostname yang dipakai untuk tunnel publik Connect. */
export function isConnectTunnelHost(hostname: string): boolean {
  const host = normalizeHostname(hostname)
  return host === 'connect.soniv.my.id' || host.endsWith('.trycloudflare.com')
}

/** Perpustakaan lokal, cache offline, dan aktivitas tidak pernah dibuka dari LAN. */
export function isLocalOnlyPath(pathname: string): boolean {
  return pathname.startsWith('/api/local/')
    || pathname.startsWith('/api/offline')
    || pathname === '/api/activity'
}

/** Login Google desktop hanya lewat browser sistem di perangkat yang sama. */
export function isDesktopAuthPath(pathname: string): boolean {
  return pathname.startsWith('/api/auth/google/')
}

/**
 * Hanya endpoint pairing QR-only yang menerima token QR. Token itu tidak
 * memberi akses kontrol; desktop tetap harus menyetujui perangkat.
 */
export function isPairingPath(pathname: string): boolean {
  return pathname === '/api/connect-pair'
}

/** Rute persetujuan perangkat wajib loopback (hanya desktop). */
export function isConnectAdminPath(pathname: string): boolean {
  return pathname === '/api/connect-approve' || pathname === '/api/connect-revoke'
}

export function isHealthPath(pathname: string, method: string): boolean {
  return pathname === '/health' && (method === 'GET' || method === 'HEAD')
}

export function isNetworkInfoPath(pathname: string, method: string): boolean {
  return pathname === '/api/network-info' && (method === 'GET' || method === 'HEAD')
}

/**
 * Rute yang wajib loopback. Non-loopback harus mendapat `403 LOOPBACK_ONLY`
 * sebelum gerbang token LAN, sehingga token yang bocor pun tidak membuka rute
 * perpustakaan lokal, cache offline, aktivitas, health, atau login.
 */
export function isLoopbackOnlyRequest(pathname: string, method = 'GET'): boolean {
  return isDesktopAuthPath(pathname)
    || isConnectAdminPath(pathname)
    || isHealthPath(pathname, method)
    || isNetworkInfoPath(pathname, method)
    || isLocalOnlyPath(pathname)
}
