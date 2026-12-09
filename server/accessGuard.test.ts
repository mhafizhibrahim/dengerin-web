import { describe, expect, it } from 'vitest'
import type { IncomingMessage } from 'node:http'
import {
  isDesktopAuthPath,
  isHealthPath,
  isLocalOnlyPath,
  isLoopbackAddress,
  isLoopbackOnlyRequest,
  isLoopbackRequest,
  isNetworkInfoPath,
  isPairingPath,
} from './accessGuard'

describe('accessGuard', () => {
  it('mengenali seluruh bentuk alamat loopback kernel', () => {
    expect(isLoopbackAddress('127.0.0.1')).toBe(true)
    expect(isLoopbackAddress('::1')).toBe(true)
    expect(isLoopbackAddress('::ffff:127.0.0.1')).toBe(true)
    expect(isLoopbackAddress('192.168.1.10')).toBe(false)
    expect(isLoopbackAddress('10.0.0.4')).toBe(false)
    expect(isLoopbackAddress(undefined)).toBe(false)
  })

  it('membaca alamat dari socket permintaan', () => {
    const request = (remoteAddress?: string, headers: Record<string, string> = {}) => ({ socket: { remoteAddress }, headers }) as unknown as IncomingMessage
    expect(isLoopbackRequest(request('127.0.0.1'))).toBe(true)
    expect(isLoopbackRequest(request('192.168.1.10'))).toBe(false)
    expect(isLoopbackRequest(request(undefined))).toBe(false)
    // Cloudflare tunnel/proxy: socket loopback tapi header forwarding => dianggap remote.
    expect(isLoopbackRequest(request('127.0.0.1', { 'cf-connecting-ip': '1.2.3.4' }))).toBe(false)
    expect(isLoopbackRequest(request('127.0.0.1', { 'cf-ray': 'abc123' }))).toBe(false)
    expect(isLoopbackRequest(request('127.0.0.1', { 'x-forwarded-for': '1.2.3.4' }))).toBe(false)
    // Host publik lewat tunnel lokal juga bukan loopback asli desktop.
    expect(isLoopbackRequest(request('127.0.0.1', { host: 'connect.soniv.my.id' }))).toBe(false)
    // Request desktop/WebView lokal tetap lolos.
    expect(isLoopbackRequest(request('127.0.0.1', { host: '127.0.0.1:3001' }))).toBe(true)
  })

  it('menandai rute sensitif yang wajib loopback', () => {
    expect(isDesktopAuthPath('/api/auth/google/start')).toBe(true)
    expect(isDesktopAuthPath('/api/auth/google/poll')).toBe(true)
    expect(isHealthPath('/health', 'GET')).toBe(true)
    expect(isHealthPath('/health', 'HEAD')).toBe(true)
    expect(isHealthPath('/health', 'POST')).toBe(false)
    expect(isNetworkInfoPath('/api/network-info', 'GET')).toBe(true)
    expect(isLocalOnlyPath('/api/local/library')).toBe(true)
    expect(isLocalOnlyPath('/api/offline/state')).toBe(true)
    expect(isLocalOnlyPath('/api/activity')).toBe(true)
    expect(isLocalOnlyPath('/api/search')).toBe(false)
  })

  it('non-loopback wajib 403 untuk health, aktivitas, lokal, offline, dan login', () => {
    const loopbackOnly = [
      '/health',
      '/api/network-info',
      '/api/activity',
      '/api/local/library',
      '/api/offline/state',
      '/api/auth/google/start',
    ]
    for (const pathname of loopbackOnly) {
      expect(isLoopbackOnlyRequest(pathname, 'GET')).toBe(true)
    }
  })

  it('rute online biasa tetap melewati gerbang token LAN, bukan 403 loopback', () => {
    expect(isLoopbackOnlyRequest('/api/search', 'GET')).toBe(false)
    expect(isLoopbackOnlyRequest('/api/stream', 'GET')).toBe(false)
    expect(isLoopbackOnlyRequest('/api/browse', 'GET')).toBe(false)
    expect(isLoopbackOnlyRequest('/health', 'POST')).toBe(false)
  })

  it('hanya endpoint pairing yang boleh tanpa token LAN', () => {
    expect(isPairingPath('/api/connect-pair')).toBe(true)
    expect(isPairingPath('/api/connect-pair/')).toBe(false)
    expect(isPairingPath('/api/connect-session')).toBe(false)
    expect(isPairingPath('/api/search')).toBe(false)
    expect(isPairingPath('/api/stream')).toBe(false)
    expect(isPairingPath('/api/connect-token')).toBe(false)
  })

  it('rute persetujuan hanya tersedia dari loopback', () => {
    expect(isLoopbackOnlyRequest('/api/connect-approve', 'POST')).toBe(true)
    expect(isLoopbackOnlyRequest('/api/connect-revoke', 'POST')).toBe(true)
  })
})
