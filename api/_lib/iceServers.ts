import type { IncomingMessage, ServerResponse } from 'node:http'

/** Satu entri ICE server; bentuknya sama dengan `RTCIceServer` browser. */
export interface IceServerConfig {
  urls: string | string[]
  username?: string
  credential?: string
}

export interface IceServersPayload {
  iceServers: IceServerConfig[]
  hasTurn: boolean
}

/**
 * STUN publik tanpa biaya. Dipakai saat relay TURN belum dikonfigurasi atau
 * penyedia gagal dihubungi; aplikasi tetap bisa mencoba P2P.
 */
export const DEFAULT_STUN_SERVERS: IceServerConfig[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
]

/** Origin yang boleh memanggil endpoint ini dari browser/webview. */
const ALLOWED_ORIGINS = new Set([
  'https://soniv.my.id',
  'https://www.soniv.my.id',
  'https://connect.soniv.my.id',
  'http://tauri.localhost',
  'https://tauri.localhost',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
])

const FETCH_TIMEOUT_MS = 3_000

function isIceUrl(value: string): boolean {
  return /^(stuns?|turns?):/i.test(value)
}

function extractList(value: unknown): unknown[] {
  if (Array.isArray(value)) return value
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    if (Array.isArray(record.iceServers)) return record.iceServers
  }
  return []
}

function sanitizeServers(input: unknown): IceServerConfig[] {
  const output: IceServerConfig[] = []
  for (const raw of extractList(input)) {
    if (!raw || typeof raw !== 'object') continue
    const record = raw as Record<string, unknown>
    const urls = (Array.isArray(record.urls) ? record.urls : [record.urls])
      .filter((value): value is string => typeof value === 'string')
      .map((value) => value.trim())
      .filter(isIceUrl)
    if (!urls.length) continue
    const entry: IceServerConfig = { urls: urls.length === 1 ? urls[0] : urls }
    if (typeof record.username === 'string' && record.username) {
      entry.username = record.username.slice(0, 200)
    }
    if (typeof record.credential === 'string' && record.credential) {
      entry.credential = record.credential.slice(0, 400)
    }
    output.push(entry)
    if (output.length >= 8) break
  }
  return output
}

function entryKey(entry: IceServerConfig): string {
  const urls = Array.isArray(entry.urls) ? [...entry.urls].sort() : [entry.urls]
  return urls.join('|').toLowerCase()
}

/** Gabungkan STUN default dengan relay dari penyedia tanpa duplikasi. */
function finalize(relay: IceServerConfig[]): IceServersPayload {
  const merged = new Map<string, IceServerConfig>()
  for (const entry of [...DEFAULT_STUN_SERVERS, ...relay]) {
    const key = entryKey(entry)
    if (!key || merged.has(key)) continue
    merged.set(key, entry)
  }
  const iceServers = [...merged.values()]
  const hasTurn = iceServers.some((entry) => {
    const urls = Array.isArray(entry.urls) ? entry.urls : [entry.urls]
    return urls.some((url) => /^turns?:/i.test(url))
  })
  return { iceServers, hasTurn }
}

function fromJsonEnv(raw: string | undefined): IceServerConfig[] {
  if (!raw?.trim()) return []
  try {
    return sanitizeServers(JSON.parse(raw))
  } catch {
    return []
  }
}

async function fetchJson(url: string, headers: Record<string, string> = {}): Promise<unknown> {
  const controller = new AbortController()
  const timer = globalThis.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const response = await fetch(url, { headers, signal: controller.signal })
    if (!response.ok) return null
    return await response.json()
  } catch {
    return null
  } finally {
    globalThis.clearTimeout(timer)
  }
}

async function fromMetered(): Promise<IceServerConfig[]> {
  const domain = (process.env.SONIV_METERED_DOMAIN || '').trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '')
  const apiKey = (process.env.SONIV_METERED_API_KEY || '').trim()
  if (!domain || !apiKey) return []
  const url = `https://${domain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(apiKey)}`
  return sanitizeServers(await fetchJson(url))
}

async function fromTurnApi(): Promise<IceServerConfig[]> {
  const url = (process.env.SONIV_TURN_API_URL || '').trim()
  if (!url) return []
  const key = (process.env.SONIV_TURN_API_KEY || '').trim()
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (key) headers.Authorization = `Bearer ${key}`
  return sanitizeServers(await fetchJson(url, headers))
}

/**
 * Urutan sumber relay: JSON self-host, Metered, lalu endpoint TURN generik.
 * Semua kegagalan jatuh ke STUN; endpoint tidak pernah mengembalikan error
 * sehingga klien tetap bisa mencoba P2P gratis.
 */
export async function resolveIceServers(): Promise<IceServersPayload> {
  const json = fromJsonEnv(process.env.SONIV_TURN_ICE_SERVERS_JSON)
  if (json.length) return finalize(json)

  const metered = await fromMetered()
  if (metered.length) return finalize(metered)

  const remote = await fromTurnApi()
  if (remote.length) return finalize(remote)

  return finalize([])
}

function applyHeaders(res: ServerResponse, origin: string): void {
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('Pragma', 'no-cache')
  res.setHeader('Vary', 'Origin')
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    res.setHeader('Access-Control-Max-Age', '600')
  }
}

export async function handleIceServers(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : ''
  const method = (req.method || 'GET').toUpperCase()
  applyHeaders(res, origin)

  if (method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
    return
  }
  if (method !== 'GET' && method !== 'HEAD') {
    res.statusCode = 405
    res.setHeader('Allow', 'GET, HEAD, OPTIONS')
    res.end(JSON.stringify({ error: 'Metode tidak didukung', code: 'METHOD_NOT_ALLOWED' }))
    return
  }

  const payload = await resolveIceServers()
  res.statusCode = 200
  if (method === 'HEAD') {
    res.end()
    return
  }
  res.end(JSON.stringify(payload))
}
