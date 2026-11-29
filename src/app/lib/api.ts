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

export function apiPath(path: string): string {
  return `${API_BASE}${path}`
}

/** Audio desktop selalu memakai backend lokal, bukan origin Vercel/Wispbyte. */
export function streamPath(id: string, quality: AudioQuality): string {
  const base = isDesktopApp ? 'http://127.0.0.1:3001' : ''
  return `${base}/api/stream?id=${encodeURIComponent(id)}&quality=${quality}`
}

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(apiPath(path), { signal })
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

async function postJson<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(apiPath(path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })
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
  input: { title: string; artist: string; duration: number },
  signal?: AbortSignal,
) {
  const params = new URLSearchParams({
    title: input.title,
    artist: input.artist,
    durationMs: String(Math.round(input.duration * 1000)),
  })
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
