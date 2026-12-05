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

export function isLoopbackRequest(req: IncomingMessage): boolean {
  return isLoopbackAddress(req.socket.remoteAddress)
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
 * Ruang sambung boleh dibuka dari LAN tanpa token: kode enam angka adalah
 * kunci pairing, dan responsnya memberikan token LAN untuk rute lain.
 * Ini yang membuat input kode manual di ponsel tetap bisa dipakai.
 */
export function isPairingPath(pathname: string): boolean {
  return pathname === '/api/connect-session'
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
    || isHealthPath(pathname, method)
    || isNetworkInfoPath(pathname, method)
    || isLocalOnlyPath(pathname)
}
