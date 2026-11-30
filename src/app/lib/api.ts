import type { AudioQuality } from '../../../shared/types'
import type {
  ApiArtistDetail,
  BrowseCategoriesResponse,
  CategoryTracksResponse,
  ConnectCommandType,
  ConnectOutputTarget,
  ConnectSessionCommand,
  ConnectSessionResponse,
  ConnectSessionTrack,
  HomeResponse,
  ResolvedTrack,
  SearchResponse,
  SpotifyPlaylist,
  YtmPlaylistResponse,
} from '../../../shared/types'

export const isDesktopApp = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

export const API_BASE = isDesktopApp ? 'http://127.0.0.1:3001' : ''

/**
 * Token LAN hanya diisi oleh halaman /connect yang dibuka dari QR desktop.
 * Desktop loopback tetap 100% tanpa token.
 */
let lanToken = ''

export function setLanToken(token: string | null | undefined): void {
  const next = token?.trim() ?? ''
  lanToken = /^[a-f0-9]{32,128}$/i.test(next) ? next : ''
}

export function apiPath(path: string): string {
  return `${API_BASE}${path}`
}

/** URL yang menyertakan token LAN bila halaman ponsel memilikinya. */
export function apiUrl(path: string): string {
  if (!lanToken) return apiPath(path)
  const separator = path.includes('?') ? '&' : '?'
  return apiPath(`${path}${separator}token=${encodeURIComponent(lanToken)}`)
}

function lanHeaders(base: Record<string, string> = {}): Record<string, string> {
  return lanToken ? { ...base, 'X-Dengerin-Token': lanToken } : base
}

/** Audio desktop selalu memakai backend lokal, bukan origin Vercel/Wispbyte. */
export function streamPath(id: string, quality: AudioQuality): string {
  const base = isDesktopApp ? 'http://127.0.0.1:3001' : ''
  return `${base}/api/stream?id=${encodeURIComponent(id)}&quality=${quality}`
}

export function isOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

export function isOfflineLikeError(error: unknown): boolean {
  if (isOffline()) return true
  if (error instanceof TypeError) return true
  return error instanceof Error && /failed to fetch|networkerror|load failed/i.test(error.message)
}

export interface NetworkInfoResponse {
  ok: boolean
  ip: string
  port: number
  address: string
  baseUrl: string
  addresses: string[]
  lanToken: string
}

/** React bisa render lebih cepat daripada proses Node lokal selesai booting. */
const STARTUP_RETRY_DELAYS = [200, 300, 400, 500, 600, 700, 800, 900, 1000, 1100]
const STARTUP_RETRY_BUDGET_MS = 4000

function isStartupNetworkError(error: unknown): boolean {
  if (error instanceof TypeError) return true
  return error instanceof Error && /failed to fetch|networkerror|load failed/i.test(error.message)
}

function waitForStartup(delay: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'))
      return
    }
    const finish = (abortError?: DOMException) => {
      window.clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      if (abortError) reject(abortError)
      else resolve()
    }
    const timer = window.setTimeout(() => finish(), delay)
    const onAbort = () => finish(new DOMException('Aborted', 'AbortError'))
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

async function fetchWithStartupRetry(
  url: string,
  init: RequestInit,
  signal?: AbortSignal,
): Promise<Response> {
  const startedAt = Date.now()
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await fetch(url, init)
    } catch (error) {
      if (isOffline() || !isDesktopApp || !isStartupNetworkError(error) || signal?.aborted) throw error
      const delay = STARTUP_RETRY_DELAYS[attempt]
      if (delay === undefined || Date.now() - startedAt + delay > STARTUP_RETRY_BUDGET_MS) throw error
      await waitForStartup(delay, signal)
    }
  }
}

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetchWithStartupRetry(apiUrl(path), { signal, headers: lanHeaders() }, signal)
  if (!response.ok) {
    let message = `Permintaan gagal (${response.status})`
    try {
      const body = await response.json() as { error?: string }
      if (body.error) message = body.error
    } catch {
      // Respons bukan JSON, pesan default tetap dipakai.
    }
    throw new Error(message)
  }
  return response.json() as Promise<T>
}

/** Alamat LAN backend desktop dipakai QR Connect; loopback dipakai bila tidak ada. */
export function fetchNetworkInfo(signal?: AbortSignal): Promise<NetworkInfoResponse> {
  return getJson<NetworkInfoResponse>('/api/network-info', signal)
}

async function postJson<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetchWithStartupRetry(apiUrl(path), {
    method: 'POST',
    headers: lanHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
    signal,
  }, signal)
  if (!response.ok) {
    let message = `Permintaan gagal (${response.status})`
    try {
      const result = await response.json() as { error?: string }
      if (result.error) message = result.error
    } catch {
      // Respons bukan JSON, pesan default tetap dipakai.
    }
    throw new Error(message)
  }
  return response.json() as Promise<T>
}

export type SearchType = 'all' | 'songs' | 'artists' | 'playlists'

export function searchMusic(query: string, type: SearchType, signal?: AbortSignal) {
  const params = new URLSearchParams({ q: query, type })
  return getJson<SearchResponse>(`/api/search?${params.toString()}`, signal)
}

export function fetchHome(signal?: AbortSignal) {
  return getJson<HomeResponse>('/api/home', signal)
}

/** `params` mis. `offset=0&limit=12` atau `ids=charts,new-releases`. */
export function fetchBrowseCategories(params = '', signal?: AbortSignal) {
  const suffix = params ? `?${params}` : ''
  return getJson<BrowseCategoriesResponse>(`/api/browse-categories${suffix}`, signal)
}

export function fetchCategoryTracks(id: string, signal?: AbortSignal) {
  return getJson<CategoryTracksResponse>(`/api/category?id=${encodeURIComponent(id)}`, signal)
}

export function fetchArtist(id: string, name: string, signal?: AbortSignal) {
  const params = new URLSearchParams()
  if (id) params.set('id', id)
  if (name) params.set('name', name)
  return getJson<ApiArtistDetail>(`/api/artist?${params.toString()}`, signal)
}

/** Detail playlist YouTube Music: videoId asli, tanpa resolve ulang. */
export function fetchYtmPlaylist(id: string, signal?: AbortSignal) {
  return getJson<YtmPlaylistResponse>(`/api/ytm-playlist?id=${encodeURIComponent(id)}`, signal)
}

export function importSpotifyPlaylist(url: string, signal?: AbortSignal) {
  const params = new URLSearchParams({ url })
  return getJson<SpotifyPlaylist>(`/api/import-spotify?${params.toString()}`, signal)
}

export function resolveTrack(
  input: { title: string; artist: string; duration: number; exclude?: string; force?: boolean },
  signal?: AbortSignal,
) {
  const params = new URLSearchParams({
    title: input.title,
    artist: input.artist,
    durationMs: String(Math.round(input.duration * 1000)),
  })
  if (input.exclude) params.set('exclude', input.exclude)
  if (input.force) params.set('force', '1')
  return getJson<ResolvedTrack>(`/api/resolve-track?${params.toString()}`, signal)
}

export type ConnectSessionUpdate = {
  code?: string
  hostName?: string
  receiverName?: string | null
  outputTarget?: ConnectOutputTarget
  track?: ConnectSessionTrack | null
  isPlaying?: boolean
  positionSec?: number
}

export function fetchConnectSession(code: string, signal?: AbortSignal) {
  return getJson<ConnectSessionResponse>(`/api/connect-session?code=${encodeURIComponent(code)}`, signal)
}

export function updateConnectSession(input: ConnectSessionUpdate, signal?: AbortSignal) {
  return postJson<ConnectSessionResponse>('/api/connect-session', input, signal)
}

export function sendConnectCommand(
  code: string,
  type: ConnectCommandType,
  value?: number,
  receiverName?: string,
) {
  const command: ConnectSessionCommand = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type,
    ...(typeof value === 'number' ? { value } : {}),
  }
  return postJson<ConnectSessionResponse>('/api/connect-session', {
    code,
    command,
    ...(receiverName ? { receiverName } : {}),
  })
}

export function clearConnectCommand(code: string) {
  return postJson<ConnectSessionResponse>('/api/connect-session', { code, clearCommand: true })
}
