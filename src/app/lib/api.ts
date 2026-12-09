import type { AudioQuality, OfflineJob, OfflineState } from '../../../shared/types'
import type {
  ApiArtistDetail,
  ApiTrack,
  BrowseCategoriesResponse,
  CategoryTracksResponse,
  ConnectCommandType,
  ConnectOutputTarget,
  ConnectPairResponse,
  ConnectRepeatMode,
  ConnectSessionCommand,
  ConnectSessionPlaylist,
  ConnectSessionResponse,
  ConnectSessionTrack,
  ConnectSpotifyImport,
  HomeResponse,
  LocalLibrary,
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
  return lanToken ? { ...base, 'X-Soniv-Token': lanToken } : base
}

/** Audio desktop selalu memakai backend lokal, bukan origin Vercel/Wispbyte. */
export function streamPath(
  id: string,
  quality: AudioQuality,
  hint?: { title?: string; artist?: string; duration?: number },
): string {
  const base = isDesktopApp ? 'http://127.0.0.1:3001' : ''
  const params = new URLSearchParams({ id, quality })
  // Petunjuk ini hanya dipakai backend lokal untuk mencocokkan berkas lossless.
  if (quality === 'lossless' && hint) {
    if (hint.title) params.set('title', hint.title)
    if (hint.artist) params.set('artist', hint.artist)
    if (hint.duration && hint.duration > 0) params.set('duration', String(Math.round(hint.duration)))
  }
  return `${base}/api/stream?${params.toString()}`
}

const warmInFlight = new Map<string, Promise<void>>()
const warmDoneAt = new Map<string, number>()
const WARM_COOLDOWN_MS = 90_000

/** Hangatkan metadata stream (bukan byte audio) agar TTFA rendah. Dedupe in-flight + cooldown. */
export async function warmStreamMetadata(
  id: string,
  quality: AudioQuality,
  hint?: { title?: string; artist?: string; duration?: number },
): Promise<void> {
  if (!id || isOffline()) return
  const key = `${id}:${quality}`
  const now = Date.now()
  const doneAt = warmDoneAt.get(key) ?? 0
  if (now - doneAt < WARM_COOLDOWN_MS) return
  const pending = warmInFlight.get(key)
  if (pending) return pending
  const task = (async () => {
    try {
      const params = new URLSearchParams({ id, quality, warm: '1' })
      if (hint?.title) params.set('title', hint.title)
      if (hint?.artist) params.set('artist', hint.artist)
      if (hint?.duration && hint.duration > 0) params.set('duration', String(Math.round(hint.duration)))
      await fetch(apiPath(`/api/stream?${params.toString()}`), {
        headers: lanHeaders(),
        signal: AbortSignal.timeout(12_000),
      })
      warmDoneAt.set(key, Date.now())
    } catch {
      // Warmup adalah best-effort; jangan ganggu pemutaran.
    } finally {
      warmInFlight.delete(key)
    }
  })()
  warmInFlight.set(key, task)
  return task
}

/** Audio perpustakaan lokal, selalu dari backend loopback. */
export function localStreamPath(localId: string): string {
  const base = isDesktopApp ? 'http://127.0.0.1:3001' : ''
  return `${base}/api/local/stream?id=${encodeURIComponent(localId)}`
}

/** Audio dari cache offline; fallback online ditangani pemanggil. */
export function offlineStreamPath(id: string): string {
  const base = isDesktopApp ? 'http://127.0.0.1:3001' : ''
  return `${base}/api/offline/stream?id=${encodeURIComponent(id)}`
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
  publicConnectUrl?: string
  addresses: string[]
  lanToken: string
}

/** Bentuk ringkas /health backend lokal; hanya angka cache, bukan payload/token. */
export interface BackendCacheMetrics {
  resolvedStreams: number
  resolve: number
  spotify: number
  ytmPlaylists: number
  categories: number
  covers: number
  searches: number
  artists: number
  streams: number
  images: number
  chunkHints: number
}

export interface BackendHealth {
  ok: boolean
  service: string
  version: string
  buildId: string
  caches?: BackendCacheMetrics
  connectSessions?: number
  connectFailures?: number
}

/** Batas waktu request JSON non-stream. Stream audio tidak lewat helper ini. */
export const DEFAULT_REQUEST_TIMEOUT_MS = 15_000
export const HEALTH_REQUEST_TIMEOUT_MS = 5_000
export const CONNECT_REQUEST_TIMEOUT_MS = 6_000
export const BACKEND_UNREACHABLE_EVENT = 'soniv:backend-unreachable'

export class RequestTimeoutError extends Error {
  readonly timeoutMs: number

  constructor(timeoutMs: number) {
    super(`Permintaan melewati batas waktu ${Math.round(timeoutMs / 1000)} detik.`)
    this.name = 'TimeoutError'
    this.timeoutMs = timeoutMs
  }
}

export function isRequestTimeoutError(error: unknown): boolean {
  return error instanceof RequestTimeoutError
    || (error instanceof Error && error.name === 'TimeoutError')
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

interface TimedSignal {
  signal: AbortSignal | undefined
  timedOut: () => boolean
  cleanup: () => void
}

/**
 * Gabungkan AbortSignal pemanggil dengan timer internal tanpa `AbortSignal.any`,
 * supaya tetap kompatibel di WebView2 Windows lama.
 */
function withTimeoutSignal(signal: AbortSignal | undefined, timeoutMs: number): TimedSignal {
  if (!signal && timeoutMs <= 0) {
    return { signal: undefined, timedOut: () => false, cleanup: () => undefined }
  }
  const controller = new AbortController()
  let timedOut = false
  let timer = 0
  const onAbort = () => controller.abort()
  if (signal) {
    if (signal.aborted) controller.abort()
    else signal.addEventListener('abort', onAbort, { once: true })
  }
  if (timeoutMs > 0) {
    timer = window.setTimeout(() => {
      timedOut = true
      controller.abort()
    }, timeoutMs)
  }
  return {
    signal: controller.signal,
    timedOut: () => timedOut,
    cleanup: () => {
      if (timer) window.clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
    },
  }
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

function isBackendUnreachableError(error: unknown): boolean {
  if (isAbortError(error)) return false
  return isRequestTimeoutError(error) || isStartupNetworkError(error)
}

/** Sinyal ringan agar banner backend langsung tampil saat sidecar mati. */
function reportBackendUnreachable(error: unknown): void {
  if (!isDesktopApp || typeof window === 'undefined' || !isBackendUnreachableError(error)) return
  try {
    window.dispatchEvent(new CustomEvent(BACKEND_UNREACHABLE_EVENT, {
      detail: { message: error instanceof Error ? error.message : 'Backend tidak merespons.' },
    }))
  } catch {
    // Observability tidak boleh menggagalkan request utama.
  }
}

async function requestJson<T>(
  path: string,
  init: RequestInit,
  signal: AbortSignal | undefined,
  timeoutMs: number,
): Promise<T> {
  const timed = withTimeoutSignal(signal, timeoutMs)
  try {
    const response = await fetchWithStartupRetry(apiUrl(path), { ...init, signal: timed.signal }, timed.signal)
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
  } catch (error) {
    if (timed.timedOut()) {
      const timeoutError = new RequestTimeoutError(timeoutMs)
      reportBackendUnreachable(timeoutError)
      throw timeoutError
    }
    reportBackendUnreachable(error)
    throw error
  } finally {
    timed.cleanup()
  }
}

async function getJson<T>(
  path: string,
  signal?: AbortSignal,
  timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
): Promise<T> {
  return requestJson<T>(path, { headers: lanHeaders() }, signal, timeoutMs)
}

/** Alamat LAN backend desktop dipakai QR Connect; loopback dipakai bila tidak ada. */
export function fetchNetworkInfo(signal?: AbortSignal): Promise<NetworkInfoResponse> {
  return getJson<NetworkInfoResponse>('/api/network-info', signal)
}

/** Status /health backend lokal. Timeout sengaja pendek agar banner cepat reaksi. */
export function fetchBackendHealth(signal?: AbortSignal): Promise<BackendHealth> {
  return getJson<BackendHealth>('/health', signal, HEALTH_REQUEST_TIMEOUT_MS)
}

async function postJson<T>(
  path: string,
  body: unknown,
  signal?: AbortSignal,
  timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
): Promise<T> {
  return requestJson<T>(path, {
    method: 'POST',
    headers: lanHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
  }, signal, timeoutMs)
}

async function deleteJson<T>(
  path: string,
  signal?: AbortSignal,
  timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
): Promise<T> {
  return requestJson<T>(path, { method: 'DELETE', headers: lanHeaders() }, signal, timeoutMs)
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

/**
 * Satu halaman lagu kategori. Snapshot backend stabil selama TTL, jadi
 * `cursor`/`page` cukup memotong snapshot yang sama tanpa duplikat.
 */
export function fetchCategoryTracks(
  id: string,
  options: { page?: number; cursor?: string; limit?: number; signal?: AbortSignal } = {},
) {
  const params = new URLSearchParams({ id })
  const token = options.cursor ?? (options.page ? String(options.page) : '')
  if (token) params.set('page', token)
  if (options.limit) params.set('limit', String(options.limit))
  return getJson<CategoryTracksResponse>(`/api/category?${params.toString()}`, options.signal)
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
  receiverOutput?: ConnectOutputTarget
  track?: ConnectSessionTrack | null
  isPlaying?: boolean
  positionSec?: number
  queue?: ConnectSessionTrack[]
  playlists?: ConnectSessionPlaylist[]
  shuffle?: boolean
  repeat?: ConnectRepeatMode
  volume?: number
}

export function fetchConnectSession(code: string, signal?: AbortSignal) {
  return getJson<ConnectSessionResponse>(`/api/connect-session?code=${encodeURIComponent(code)}`, signal, CONNECT_REQUEST_TIMEOUT_MS)
}

export function updateConnectSession(input: ConnectSessionUpdate, signal?: AbortSignal) {
  return postJson<ConnectSessionResponse>('/api/connect-session', input, signal, CONNECT_REQUEST_TIMEOUT_MS)
}

export type ConnectCommandExtras = {
  track?: ConnectSessionTrack | null
  playlistId?: string
  shuffle?: boolean
  repeat?: ConnectRepeatMode
  output?: ConnectOutputTarget
  spotify?: ConnectSpotifyImport
}

export function sendConnectCommand(
  code: string,
  type: ConnectCommandType,
  value?: number,
  receiverName?: string,
  extras?: ConnectCommandExtras,
) {
  const command: ConnectSessionCommand = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type,
    ...(typeof value === 'number' ? { value } : {}),
    ...(extras ?? {}),
  }
  return postJson<ConnectSessionResponse>('/api/connect-session', {
    code,
    command,
    ...(receiverName ? { receiverName } : {}),
  }, undefined, CONNECT_REQUEST_TIMEOUT_MS)
}

export function clearConnectCommand(code: string) {
  return postJson<ConnectSessionResponse>('/api/connect-session', { code, clearCommand: true }, undefined, CONNECT_REQUEST_TIMEOUT_MS)
}

/* ------------------------------------------------------------------ *
 * Pairing QR-only: ponsel meminta izin, desktop menyetujui.
 * ------------------------------------------------------------------ */

/** Ponsel meminta izin; status `pending` berarti menunggu desktop. */
export function pairConnectDevice(input: {
  code: string
  deviceId: string
  deviceName: string
  retry?: boolean
}, signal?: AbortSignal) {
  return postJson<ConnectPairResponse>('/api/connect-pair', input, signal, CONNECT_REQUEST_TIMEOUT_MS)
}

/** Desktop (loopback) menyetujui atau menolak permintaan perangkat. */
export function approveConnectDevice(deviceId: string, approve = true, signal?: AbortSignal) {
  return postJson<{ ok: boolean; approved: boolean }>(
    '/api/connect-approve',
    { deviceId, approve },
    signal,
    CONNECT_REQUEST_TIMEOUT_MS,
  )
}

/** Desktop (loopback) memutus satu perangkat atau semua perangkat pada kode ini. */
export function revokeConnectDevice(input: {
  deviceId?: string
  code?: string
  all?: boolean
}, signal?: AbortSignal) {
  return postJson<{ ok: boolean; revoked: number }>(
    '/api/connect-revoke',
    input,
    signal,
    CONNECT_REQUEST_TIMEOUT_MS,
  )
}

/* ------------------------------------------------------------------ *
 * Perpustakaan lokal & cache offline (desktop loopback saja).
 * ------------------------------------------------------------------ */

export function fetchLocalLibrary(signal?: AbortSignal) {
  return getJson<LocalLibrary>('/api/local/library', signal)
}

export function addLocalRoot(folder: string, signal?: AbortSignal) {
  return postJson<LocalLibrary>('/api/local/roots', { path: folder }, signal)
}

export function removeLocalRoot(folder: string, signal?: AbortSignal) {
  return deleteJson<LocalLibrary>(`/api/local/roots?path=${encodeURIComponent(folder)}`, signal)
}

export function rescanLocalLibrary(signal?: AbortSignal) {
  // Pemindaian folder besar bisa lama; jangan dipotong timeout default.
  return postJson<LocalLibrary>('/api/local/rescan', {}, signal, 0)
}

export interface OfflineLookup {
  id: string
  cached: boolean
  entry: {
    id: string
    title: string
    artist: string
    duration: number
    quality: AudioQuality
    size: number
    format: string
    createdAt: number
  } | null
}

export function fetchOfflineState(signal?: AbortSignal) {
  return getJson<OfflineState>('/api/offline', signal)
}

export function downloadOffline(input: {
  id: string
  title: string
  artist: string
  duration?: number
  quality?: AudioQuality
}, signal?: AbortSignal) {
  // Unduhan offline besar tidak boleh dipotong timeout klien.
  return postJson<OfflineJob>('/api/offline/download', input, signal, 0)
}

export function deleteOfflineEntry(id: string, signal?: AbortSignal) {
  return deleteJson<OfflineState>(`/api/offline?id=${encodeURIComponent(id)}`, signal)
}

export function lookupOffline(id: string, signal?: AbortSignal) {
  return getJson<OfflineLookup>(`/api/offline/lookup?id=${encodeURIComponent(id)}`, signal)
}

/** Ubah lagu apa pun menjadi track yang bisa diputar dari perpustakaan lokal. */
export function localTrackToApiTrack(track: {
  id: string
  title: string
  artist: string
  album?: string
  duration: number
  format: string
  bitrate: number
  sampleRate: number
  bitDepth: number
  size: number
  lossless: boolean
  hiRes: boolean
  artworkUrl: string
  bpm?: number
}): ApiTrack {
  return {
    id: `local:${track.id}`,
    localId: track.id,
    title: track.title,
    artist: track.artist,
    artists: track.artist.split(/\s*,\s*/).filter(Boolean),
    album: track.album,
    duration: Math.max(0, Math.round(track.duration)),
    thumbnail: track.artworkUrl,
    coverUrl: track.artworkUrl,
    source: 'local',
    lossless: track.lossless,
    hiRes: track.hiRes,
    format: track.format,
    bitrate: track.bitrate,
    sampleRate: track.sampleRate,
    bitDepth: track.bitDepth,
    fileSize: track.size,
    ...(track.bpm && track.bpm > 0 ? { bpm: Math.round(track.bpm) } : {}),
  }
}
