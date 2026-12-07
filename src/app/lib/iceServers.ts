import { isDesktopApp } from './api'
import { DEFAULT_PUBLIC_CONNECT_URL } from './connectAddress'

export interface IceServersPayload {
  iceServers: RTCIceServer[]
  hasTurn: boolean
}

/** Cadangan saat endpoint tidak dapat dihubungi; cukup untuk banyak jaringan. */
export const DEFAULT_STUN: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
]

const CACHE_MS = 60_000
const TIMEOUT_MS = 4_000

let cached: { at: number; payload: IceServersPayload } | null = null

function fallback(): IceServersPayload {
  return { iceServers: DEFAULT_STUN, hasTurn: false }
}

function endpoint(): string {
  if (!isDesktopApp) return '/api/ice-servers'
  try {
    return `${new URL(DEFAULT_PUBLIC_CONNECT_URL).origin}/api/ice-servers`
  } catch {
    return 'https://soniv.my.id/api/ice-servers'
  }
}

function normalize(value: unknown): IceServersPayload | null {
  if (!value || typeof value !== 'object') return null
  const record = value as { iceServers?: unknown; hasTurn?: unknown }
  if (!Array.isArray(record.iceServers)) return null
  const iceServers = record.iceServers.filter((entry): entry is RTCIceServer => {
    if (!entry || typeof entry !== 'object') return false
    const urls = (entry as { urls?: unknown }).urls
    return typeof urls === 'string' || Array.isArray(urls)
  })
  if (!iceServers.length) return null
  return { iceServers, hasTurn: record.hasTurn === true }
}

/**
 * Ambil konfigurasi ICE dari server. Kredensial TURN tidak pernah disimpan di
 * bundel; endpoint boleh mengembalikan STUN saja. Kegagalan selalu jatuh ke
 * STUN agar Connect tetap bisa mencoba P2P tanpa memblokir UI.
 */
export async function fetchIceServers(signal?: AbortSignal): Promise<IceServersPayload> {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.payload
  const controller = new AbortController()
  const timer = globalThis.setTimeout(() => controller.abort(), TIMEOUT_MS)
  const abort = () => controller.abort()
  signal?.addEventListener('abort', abort)
  try {
    const response = await fetch(endpoint(), {
      method: 'GET',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    if (!response.ok) return fallback()
    const payload = normalize(await response.json())
    if (!payload) return fallback()
    cached = { at: Date.now(), payload }
    return payload
  } catch {
    return fallback()
  } finally {
    globalThis.clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
}

export function resetIceServersCache(): void {
  cached = null
}
