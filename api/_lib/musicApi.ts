import { randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Readable } from 'node:stream'
import type { ReadableStream as WebReadableStream } from 'node:stream/web'
import { ClientType, Innertube, UniversalCache } from 'youtubei.js'
import type {
  ApiArtist,
  ApiArtistDetail,
  ApiCollection,
  ApiTrack,
  AudioQuality,
  BrowseCategoriesResponse,
  ConnectCommandType,
  ConnectDevice,
  ConnectOutputTarget,
  ConnectPairResponse,
  ConnectRepeatMode,
  ConnectSession,
  ConnectSessionPlaylist,
  ConnectSessionTrack,
  ConnectSpotifyImport,
  BrowseCategory,
  CategoryTracksResponse,
  HomeResponse,
  HomeSection,
  ResolvedTrack,
  SearchResponse,
  SearchResult,
  SpotifyPlaylist,
  SpotifyTrack,
  StreamInfo,
  YtmPlaylistResponse,
  YtmPlaylistSummary,
  YtmPlaylistTrack,
} from './types.js'
import type { Types } from 'youtubei.js'
import {
  BROWSE_CATEGORIES,
  categorySourcesFor,
  findBrowseCategory,
  genreArtistsFor,
  type BrowseCategoryDefinition,
  type CategorySource,
} from './browseCategories.js'
import { MAX_PLAYLIST_TRACKS } from './types.js'
import { TtlCache } from './ttlCache.js'
import {
  isRejectedCandidate,
  scoreResolveCandidate,
} from './resolveScoring.js'
import {
  lyricsSearchQueries,
  pickBestLyrics,
  type LyricsCandidate,
} from './lyricsMatch.js'
import {
  lyricsOverrideStage,
  lyricaRequestUrl,
  parseLyricaPayload,
} from './lyricsSources.js'

type LooseItem = Record<string, any>

const SEARCH_TTL = 5 * 60 * 1000
const HOME_TTL = 15 * 60 * 1000
/** URL langsung googlevideo dipakai ulang sampai 3,5 jam selama proses hidup. */
const DIRECT_URL_TTL = 3.5 * 60 * 60 * 1000
const SPOTIFY_TTL = 30 * 60 * 1000
const RESOLVE_TTL = 30 * 60 * 1000
const BROWSE_TTL = 24 * 60 * 60 * 1000
const CATEGORY_TTL = 60 * 60 * 1000
/** Satu halaman kategori yang cukup untuk dua layar desktop. */
const CATEGORY_PAGE_SIZE = 24
const CATEGORY_MAX_PAGE_SIZE = 50
/** Batas snapshot agar memori cache tetap wajar untuk 64 kategori. */
const CATEGORY_MAX_TRACKS = 80
const CATEGORY_QUERY_TIMEOUT_MS = 3_500
const CATEGORY_BUILD_BUDGET_MS = 7_000
const COVER_CONCURRENCY = 3
const YTM_PLAYLIST_TTL = 30 * 60 * 1000
const YTM_PLAYLIST_MAX_PAGES = 100
/** Anggaran waktu total untuk kontinuitas playlist besar (ms). */
const YTM_PLAYLIST_BUDGET_MS = 25_000
const RESOLVED_STREAM_CACHE_MAX = 120
const RESOLVE_CACHE_MAX = 500
const SPOTIFY_CACHE_MAX = 40
const YTM_PLAYLIST_CACHE_MAX = 40
const CATEGORY_CACHE_MAX = 64
const COVER_CACHE_MAX = 64
const SPOTIFY_PAGE_LIMIT = 100
const SPOTIFY_EXTRA_BUDGET_MS = 18_000
/** Batas konkurensi pencarian upstream agar tidak memicu rate-limit. */
const UPSTREAM_CONCURRENCY = 4
/** Potongan awal kecil agar `canplay` cepat. */
const FIRST_CHUNK_BYTES = 256 * 1024
/** Googlevideo menolak rentang > ~1 MB; 512 KB adalah batas aman lanjutan. */
const NEXT_CHUNK_BYTES = 512 * 1024
/** Probe ekor berjalan di latar; hasilnya dipakai request berikutnya, bukan menahan TTFA. */
const TAIL_PROBE_TIMEOUT = 8_000
const TAIL_PROBE_TTL = 6 * 60 * 1000
const TAIL_PROBE_CACHE_MAX = 160
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/
const SPOTIFY_ID = /^[A-Za-z0-9]{22}$/
/** Host gambar yang diizinkan masuk proxy. Tidak ada akhiran domain bebas. */
const ALLOWED_IMAGE_HOSTS = new Set([
  'lh3.googleusercontent.com',
  'yt3.googleusercontent.com',
  'i.ytimg.com',
  'i.scdn.co',
  'mosaic.scdn.co',
])
const IMAGE_CACHE_TTL = 12 * 60 * 60 * 1000
const IMAGE_CACHE_MAX = 250
const IMAGE_FETCH_TIMEOUT = 6000
const IMAGE_CACHE_CONTROL = 'public, max-age=604800, s-maxage=604800, immutable'
/** Sesi sambung perangkat living di memori dan kedaluwarsa setelah dua jam. */
const CONNECT_TTL = 2 * 60 * 60 * 1000
const CONNECT_CODE = /^\d{6}$/
const CONNECT_COMMANDS = new Set<ConnectCommandType>([
  'play',
  'pause',
  'next',
  'prev',
  'seek',
  'shuffle',
  'repeat',
  'volume',
  'playTrack',
  'playPlaylist',
  'importPlaylist',
  'output',
])

/** Metadata stream disimpan, byte audio tidak pernah ditampung di memori. */
export interface StreamMetadata {
  url: string
  quality: AudioQuality
  codec: 'AAC' | 'Opus'
  contentType: string
  totalSize: number
  bitrateKbps: number
  itag: number
  expiresAt: number
  /** Header wajib untuk hulu relay (Invidious), misalnya User-Agent browser. */
  upstreamHeaders?: Record<string, string>
  source?: 'googlevideo' | 'relay'
}

export type ResolvedStream = StreamInfo & { url: string; upstreamHeaders?: Record<string, string>; source?: 'googlevideo' | 'relay' }

const searchCache = new Map<string, { expiresAt: number; value: SearchResponse }>()
const ytmPlaylistCache = new TtlCache<{ expiresAt: number; value: YtmPlaylistResponse }>(YTM_PLAYLIST_CACHE_MAX, YTM_PLAYLIST_TTL)
const ytmPlaylistPending = new Map<string, Promise<YtmPlaylistResponse>>()
const spotifyCache = new TtlCache<{ expiresAt: number; value: SpotifyPlaylist }>(SPOTIFY_CACHE_MAX, SPOTIFY_TTL)
const resolveCache = new TtlCache<{ expiresAt: number; value: ResolvedTrack }>(RESOLVE_CACHE_MAX, RESOLVE_TTL)
const artistCache = new Map<string, { expiresAt: number; value: ApiArtistDetail }>()
const resolvedStreamCache = new TtlCache<ResolvedStream>(RESOLVED_STREAM_CACHE_MAX, DIRECT_URL_TTL)
const streamCache = new Map<string, StreamMetadata>()
/** Hasil probe ekor per `videoId:quality`; URL disimpan agar hasil URL lama tidak salah pakai. */
interface TailProbeState {
  url: string
  tailBroken: boolean
  checkedAt: number
  expiresAt: number
}
const tailProbeCache = new TtlCache<TailProbeState>(TAIL_PROBE_CACHE_MAX, TAIL_PROBE_TTL)
const tailProbeInFlight = new Map<string, Promise<void>>()
/** Ukuran potongan terakhir yang diterima hulu, dipakai untuk menghindari probe gagal. */
const upstreamChunkHints = new Map<string, { bytes: number; expiresAt: number }>()
let homeCacheEntry: { expiresAt: number; value: HomeResponse } | null = null

/**
 * Seam pengujian deterministik: metadata dan fetch dapat diganti tanpa jaringan.
 * Tidak dipakai di jalur produksi (keduanya null).
 */
type StreamMetadataProvider = (
  id: string,
  quality: AudioQuality,
  force: boolean,
  preferRelay: boolean,
) => StreamMetadata | Promise<StreamMetadata>
let testMetadataProvider: StreamMetadataProvider | null = null
let testFetch: typeof fetch | null = null

function streamFetch(input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]): Promise<Response> {
  return (testFetch ?? fetch)(input, init)
}

async function streamMetadataFor(
  id: string,
  quality: AudioQuality,
  retry: boolean,
): Promise<StreamMetadata> {
  if (retry) invalidateResolvedStream(id, quality)
  const preferRelay = retry || hasBrokenTail(id, quality)
  if (testMetadataProvider) return testMetadataProvider(id, quality, retry, preferRelay)
  return getStreamMetadata(id, quality, retry, preferRelay)
}

export function _setStreamMetadataForTests(
  provider: StreamMetadataProvider | null,
  fetchImpl: typeof fetch | null = null,
): void {
  testMetadataProvider = provider
  testFetch = fetchImpl
}

export function _seedResolvedStreamForTests(
  id: string,
  quality: AudioQuality,
  resolved: ResolvedStream,
): void {
  resolvedStreamCache.set(`${id}:${quality}`, { ...resolved, expiresAt: Date.now() + DIRECT_URL_TTL })
}

export async function _drainTailProbesForTests(): Promise<void> {
  while (tailProbeInFlight.size > 0) {
    await Promise.allSettled([...tailProbeInFlight.values()])
  }
}

export function _resetStreamStateForTests(): void {
  testMetadataProvider = null
  testFetch = null
  resolvedStreamCache.clear()
  streamCache.clear()
  tailProbeCache.clear()
  tailProbeInFlight.clear()
  upstreamChunkHints.clear()
}

export function _streamLocalForTests(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): Promise<void> {
  return streamLocal(req, res, url)
}

/**
 * Cache dan janji sesi Innertube disimpan di `globalThis` supaya tetap hangat
 * antar-invokasi di dalam container yang sama. `UniversalCache(false)` memakai
 * direktori sementara sistem operasi, sehingga bekerja di Vercel maupun Windows
 * tanpa jalur hard-coded `/tmp`.
 */

interface InnertubeSingleton {
  clientPromise: Promise<Innertube> | null
  cache: UniversalCache
}

const globalForInnertube = globalThis as typeof globalThis & {
  __sonivInnertube?: InnertubeSingleton
}

const innertubeSingleton: InnertubeSingleton = globalForInnertube.__sonivInnertube
  ?? (globalForInnertube.__sonivInnertube = {
    clientPromise: null,
    cache: new UniversalCache(false),
  })

const youtubeCache = innertubeSingleton.cache

type InnertubeConfig = NonNullable<Parameters<typeof Innertube.create>[0]>

/**
 * WEB_REMIX (YTMUSIC) dipakai lebih dulu, lalu WEB, lalu ANDROID.
 * generate_session_locally menghindari panggilan pembuatan sesi yang sering
 * ditolak dari alamat IP pusat data. fail_fast=false memberi fallback lokal.
 */
const CLIENT_CONFIGS: InnertubeConfig[] = [
  {
    cache: youtubeCache,
    client_type: ClientType.MUSIC,
    generate_session_locally: true,
    retrieve_player: true,
    fail_fast: false,
    enable_session_cache: true,
    lang: 'id',
    location: 'ID',
  },
  {
    cache: youtubeCache,
    client_type: ClientType.WEB,
    generate_session_locally: true,
    retrieve_player: false,
    fail_fast: false,
    enable_session_cache: true,
    lang: 'id',
    location: 'ID',
  },
  {
    cache: youtubeCache,
    client_type: ClientType.ANDROID,
    generate_session_locally: true,
    retrieve_player: false,
    fail_fast: false,
    enable_session_cache: true,
    lang: 'id',
    location: 'ID',
  },
]

async function createClient(): Promise<Innertube> {
  let lastError: unknown
  for (const config of CLIENT_CONFIGS) {
    try {
      return await Innertube.create(config)
    } catch (error) {
      lastError = error
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Sesi musik tidak tersedia')
}

/**
 * Sesi anonim googlevideo dapat membatasi URL tertentu ke bagian awal media.
 * Probe ekor (`bytes=(total-1)-(total-1)`) dijalankan di latar setelah metadata
 * pertama kembali, lalu hasilnya di-cache per `videoId:quality`. Request
 * berikutnya memakai `resolveRelayStream()` bila URL direct ditandai rusak,
 * sehingga Time-To-First-Audio tetap cepat tanpa mengorbankan akhir lagu.
 */
/**
 * Host relay pihak ketiga untuk fallback bila URL googlevideo terbatas.
 * Default `yt.chocolatemoo53.com`. Set `SONIV_AUDIO_RELAY=none` (atau string
 * kosong) untuk menonaktifkan relay sepenuhnya; beberapa host dapat dipisah
 * koma. Saat dinonaktifkan, pemutaran tetap memakai URL googlevideo langsung.
 */
function parseAudioRelayHosts(value: string | undefined): string[] {
  if (value === undefined) return ['yt.chocolatemoo53.com']
  const trimmed = value.trim()
  if (!trimmed || trimmed.toLowerCase() === 'none') return []
  return trimmed
    .split(',')
    .map((host) => host.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, ''))
    .filter(Boolean)
}

const AUDIO_RELAY_HOSTS = parseAudioRelayHosts(process.env.SONIV_AUDIO_RELAY)
const AUDIO_RELAY_HEADERS: Record<string, string> = { 'User-Agent': 'Mozilla/5.0' }
const AUDIO_RELAY_TIMEOUT = 8_000

const VISIONOS_CONFIG: InnertubeConfig = {
  client_type: ClientType.VISIONOS,
  generate_session_locally: true,
  retrieve_player: true,
  fail_fast: false,
  enable_session_cache: false,
  lang: 'id',
  location: 'ID',
}

let visionosClientPromise: Promise<Innertube> | null = null

/** Singleton VisionOS dengan in-flight promise agar request paralel tidak init ganda. */
export async function getVisionosClient(factory: (config: InnertubeConfig) => Promise<Innertube> = (config) => Innertube.create(config)): Promise<Innertube> {
  if (!visionosClientPromise) {
    visionosClientPromise = factory(VISIONOS_CONFIG).catch((error) => {
      visionosClientPromise = null
      throw error
    })
  }
  return visionosClientPromise
}

/** @internal pengujian: reset singleton VisionOS. */
export function _resetVisionosClientForTests(): void {
  visionosClientPromise = null
}

/** VISIONOS menghasilkan URL googlevideo tanpa batas ~60 detik untuk sebagian video. */
async function resolveVisionStream(id: string, quality: AudioQuality): Promise<ResolvedStream | null> {
  try {
    const client = await getVisionosClient()
    const format = await client.getStreamingData(id, {
      type: 'audio',
      itag: quality === 'saver' ? 139 : 140,
    })
    const url = asText(format.url)
    if (!url) return null
    const bitrate = Number(format.bitrate || 0)
    const estimatedBytes = Number(format.content_length || 0)
      || Math.round((bitrate / 8) * (Number(format.approx_duration_ms || 0) / 1000))
    const mimeType = String(format.mime_type || 'audio/mp4').split(';')[0]
    return {
      url,
      quality,
      codec: /opus/i.test(mimeType) ? 'Opus' : 'AAC',
      mimeType,
      bitrate,
      estimatedBytes,
      itag: Number(format.itag || 0),
      expiresAt: Date.now() + DIRECT_URL_TTL,
      source: 'googlevideo',
    }
  } catch {
    return null
  }
}

async function resolveRelayStream(id: string, quality: AudioQuality): Promise<ResolvedStream | null> {
  const wantedItag = quality === 'saver' ? 139 : 140
  for (const host of AUDIO_RELAY_HOSTS) {
    try {
      const response = await fetch(`https://${host}/api/v1/videos/${id}?local=true`, {
        headers: AUDIO_RELAY_HEADERS,
        signal: AbortSignal.timeout(AUDIO_RELAY_TIMEOUT),
      })
      if (!response.ok) continue
      const payload = await response.json() as LooseItem
      const formats = (payload.adaptiveFormats ?? []) as LooseItem[]
      const audio = formats.filter((format) => /^audio\//.test(String(format.type ?? format.mime_type ?? '')))
      const format = audio.find((item) => Number(item.itag) === wantedItag)
        ?? audio.find((item) => Number(item.itag) === (wantedItag === 139 ? 140 : 139))
        ?? audio[0]
      if (!format) continue
      const url = asText(format.url)
      if (!url || new URL(url).host !== host) continue
      const total = Number(format.clen ?? format.contentLength ?? new URL(url).searchParams.get('clen') ?? 0)
      const mimeType = String(format.type ?? format.mimeType ?? format.mime_type ?? 'audio/mp4').split(';')[0]
      return {
        url,
        quality,
        codec: /opus/i.test(mimeType) ? 'Opus' : 'AAC',
        mimeType,
        bitrate: Number(format.bitrate ?? format.bps ?? 0) || (quality === 'saver' ? 48_000 : 131_000),
        estimatedBytes: total,
        itag: Number(format.itag ?? wantedItag),
        expiresAt: Date.now() + DIRECT_URL_TTL,
        upstreamHeaders: AUDIO_RELAY_HEADERS,
        source: 'relay',
      }
    } catch {
      continue
    }
  }
  return null
}

export function invalidateResolvedStream(id: string, quality: AudioQuality): void {
  resolvedStreamCache.delete(`${id}:${quality}`)
  for (const key of [`${id}:${quality}:AAC`, `${id}:${quality}:Opus`]) {
    streamCache.delete(key)
  }
}

function tailKey(id: string, quality: AudioQuality): string {
  return `${id}:${quality}`
}

function rememberTailProbe(id: string, quality: AudioQuality, url: string, tailBroken: boolean): void {
  tailProbeCache.set(tailKey(id, quality), {
    url,
    tailBroken,
    checkedAt: Date.now(),
    expiresAt: Date.now() + TAIL_PROBE_TTL,
  })
}

function markTailBroken(id: string, quality: AudioQuality, url: string): void {
  rememberTailProbe(id, quality, url, true)
}

function isTailBroken(id: string, quality: AudioQuality, url: string): boolean {
  const cached = tailProbeCache.get(tailKey(id, quality))
  return Boolean(cached && cached.url === url && cached.tailBroken)
}

function hasBrokenTail(id: string, quality: AudioQuality): boolean {
  const key = tailKey(id, quality)
  const probe = tailProbeCache.get(key)
  if (!probe?.tailBroken) return false
  // Setelah kandidat sehat dipakai, URL aktif berbeda dari URL yang rusak;
  // jangan paksa relay lagi hanya karena penanda lama masih tersimpan.
  const resolved = resolvedStreamCache.get(key)
  return !resolved || resolved.url === probe.url
}

/**
 * Probe ekor non-blocking. Dipanggil setelah metadata kembali; hasil disimpan
 * per `videoId:quality` dan dipakai request berikutnya, sehingga tidak menahan
 * byte pertama audio.
 */
function scheduleTailProbe(
  id: string,
  quality: AudioQuality,
  url: string,
  totalSize: number,
  upstreamHeaders?: Record<string, string>,
  source?: 'googlevideo' | 'relay',
): void {
  const key = tailKey(id, quality)
  const cached = tailProbeCache.get(key)
  if (cached && cached.url === url) return
  if (tailProbeInFlight.has(key)) return
  if (!Number.isFinite(totalSize) || totalSize <= 0) return
  const task = (async () => {
    let broken = false
    try {
      const response = await streamFetch(url, {
        headers: {
          ...(upstreamHeaders ?? {}),
          Range: `bytes=${totalSize - 1}-${totalSize - 1}`,
        },
        signal: AbortSignal.timeout(TAIL_PROBE_TIMEOUT),
      })
      broken = response.status !== 200 && response.status !== 206
      try {
        await response.body?.cancel()
      } catch {
        // Body sudah selesai atau dibatalkan hulu.
      }
    } catch {
      broken = true
    }
    rememberTailProbe(id, quality, url, broken)
    if (broken) {
      const resolved = resolvedStreamCache.get(key)
      if (resolved?.url === url) resolvedStreamCache.delete(key)
      console.error(`[soniv-api] tail probe gagal id=${id} quality=${quality} source=${source ?? 'unknown'}`)
    }
  })().finally(() => {
    tailProbeInFlight.delete(key)
  })
  tailProbeInFlight.set(key, task)
}

interface CoverEntry {
  coverUrl: string
  coverFallbackUrl: string
  expiresAt: number
}

/** Snapshot penuh satu kategori; pagination hanya memotong snapshot ini. */
export interface CategorySnapshot {
  id: string
  title: string
  color: string
  tracks: ApiTrack[]
  expiresAt: number
}

const coverCache = new TtlCache<CoverEntry>(COVER_CACHE_MAX, BROWSE_TTL)
const coverPending = new Map<string, Promise<CoverEntry>>()
const categoryCache = new TtlCache<{ expiresAt: number; value: CategorySnapshot }>(CATEGORY_CACHE_MAX, CATEGORY_TTL)
const categoryPending = new Map<string, Promise<CategorySnapshot>>()

interface CachedImage {
  body: Buffer
  contentType: string
  expiresAt: number
}

const imageCache = new Map<string, CachedImage>()
const inFlightImages = new Map<string, Promise<CachedImage>>()

let activeUpstream = 0
const upstreamWaiters: Array<() => void> = []

/** Maksimal empat pencarian upstream berjalan bersamaan. */
async function withUpstreamLimit<T>(work: () => Promise<T>): Promise<T> {
  if (activeUpstream >= UPSTREAM_CONCURRENCY) {
    await new Promise<void>((resolve) => upstreamWaiters.push(resolve))
  }
  activeUpstream += 1
  try {
    return await work()
  } finally {
    activeUpstream -= 1
    upstreamWaiters.shift()?.()
  }
}

let activeCovers = 0
const coverWaiters: Array<() => void> = []

/** Antrean terpisah untuk pencarian sampul agar tidak membanjiri upstream. */
async function withCoverLimit<T>(work: () => Promise<T>): Promise<T> {
  if (activeCovers >= COVER_CONCURRENCY) {
    await new Promise<void>((resolve) => coverWaiters.push(resolve))
  }
  activeCovers += 1
  try {
    return await work()
  } finally {
    activeCovers -= 1
    coverWaiters.shift()?.()
  }
}

/** Menghentikan penungguan halaman lanjutan bila sumber tidak merespons. */
async function withTimeout<T>(work: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      work.finally(() => { if (timer !== undefined) clearTimeout(timer) }),
      new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), Math.max(1, ms)) }),
    ])
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

function streamKey(id: string, quality: AudioQuality, codec: 'AAC' | 'Opus'): string {
  return `${id}:${quality}:${codec}`
}

/**
 * Membatasi aliran upstream tanpa mengumpulkan chunk ke Buffer. Berguna bila
 * sumber mengabaikan header Range dan mengirim seluruh file sebagai 200.
 */
async function* readUpstreamSlice(
  body: WebReadableStream<Uint8Array>,
  skip: number,
  limit: number,
): AsyncGenerator<Uint8Array> {
  const source = Readable.fromWeb(body)
  let skipped = 0
  let sent = 0
  for await (const piece of source) {
    const chunk = piece as Uint8Array
    let offset = 0
    if (skipped < skip) {
      const needed = skip - skipped
      if (chunk.length <= needed) {
        skipped += chunk.length
        continue
      }
      offset = needed
      skipped = skip
    }
    if (sent >= limit) break
    const size = Math.min(limit - sent, chunk.length - offset)
    if (size > 0) {
      yield chunk.subarray(offset, offset + size)
      sent += size
    }
    if (sent >= limit) break
  }
}

function sliceUpstreamBody(
  body: WebReadableStream<Uint8Array>,
  skip: number,
  limit: number,
): Readable {
  return Readable.from(readUpstreamSlice(body, skip, limit))
}

function getClient(): Promise<Innertube> {
  if (!innertubeSingleton.clientPromise) {
    innertubeSingleton.clientPromise = createClient().catch((error) => {
      innertubeSingleton.clientPromise = null
      throw error
    })
  }
  return innertubeSingleton.clientPromise
}

function asText(value: unknown): string {
  if (!value) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'object' && 'text' in value) return String((value as LooseItem).text ?? '')
  return String(value)
}

function parseClock(value: string): number {
  const parts = value
    .split(':')
    .map((part) => Number.parseInt(part.trim(), 10))
    .filter((part) => Number.isFinite(part))
  if (!parts.length) return 0
  return parts.reduce((total, part) => total * 60 + part, 0)
}

/**
 * Durasi item pencarian YTM. Locale `id` tidak mengisi `duration`, jadi angka
 * juga dibaca dari kolom teks: "3:57" atau bentuk lokal "4.11".
 */
export function durationFromSearchItem(item: LooseItem): number {
  const direct = Number(item?.duration?.seconds)
  if (Number.isFinite(direct) && direct > 0) return Math.round(direct)
  const fromText = parseClock(asText(item?.duration?.text))
  if (fromText > 0) return fromText

  const columns = [
    ...(Array.isArray(item?.fixed_columns) ? item.fixed_columns : []),
    ...(Array.isArray(item?.flex_columns) ? item.flex_columns : []),
  ]
  for (const column of columns) {
    const text = asText(column?.title?.text) || asText(column?.text)
    if (!text) continue
    const clock = /(?:^|\s)(\d{1,3}):([0-5]\d)(?:\s|$)/.exec(text)
    if (clock) return Number(clock[1]) * 60 + Number(clock[2])
    // Locale `id` menulis durasi sebagai "4.11" setelah pemisah butir.
    const dotted = /\u2022\s*(\d{1,3})\.([0-5]\d)\s*$/.exec(text)
    if (dotted) return Number(dotted[1]) * 60 + Number(dotted[2])
  }
  return 0
}

/** Nama artis cadangan dari kolom "Artis • Lagu • 3.57" saat `artists` kosong. */
function artistFromSearchColumns(item: LooseItem): string {
  const columns = Array.isArray(item?.flex_columns) ? item.flex_columns : []
  for (const column of columns) {
    const text = asText(column?.title?.text) || asText(column?.text)
    if (!text.includes('\u2022')) continue
    const first = text.split('\u2022')[0]?.trim() ?? ''
    if (!first || /^\d/.test(first)) continue
    if (/\b(pemutaran|plays?|ditonton|views?)\b/i.test(first)) continue
    return first
  }
  return ''
}

function coverFor(id: string): string {
  return `https://i.ytimg.com/vi/${id}/sddefault.jpg`
}

function imageUrl(value: unknown): string {
  if (typeof value === 'string') return /^https?:\/\//.test(value) ? value : ''
  if (!value || typeof value !== 'object') return ''
  const node = value as LooseItem
  const candidate = asText(node.url) || asText(node.src)
  if (/^https?:\/\//.test(candidate)) return candidate
  const sources = Array.isArray(node.sources) ? node.sources : []
  for (const source of sources) {
    const url = imageUrl(source)
    if (url) return url
  }
  return ''
}

interface ArtworkEntry {
  url: string
  width: number
  height: number
}

/**
 * Semua bentuk thumbnail YouTube Music: array `thumbnails`, pembungkus
 * `musicThumbnailRenderer`, dan `croppedSquareThumbnailRenderer`. Bentuk
 * bersarang ditelusuri agar sampul HD tidak terlewat.
 */
function collectArtworkEntries(value: unknown, depth = 0): ArtworkEntry[] {
  if (!value || depth > 4) return []
  if (Array.isArray(value)) return value.flatMap((item) => collectArtworkEntries(item, depth + 1))
  if (typeof value !== 'object') return []
  const node = value as LooseItem
  const entries: ArtworkEntry[] = []
  const url = imageUrl(node)
  if (url) {
    entries.push({ url, width: Number(node.width) || 0, height: Number(node.height) || 0 })
  }
  for (const key of [
    'thumbnails',
    'thumbnail',
    'musicThumbnailRenderer',
    'croppedSquareThumbnailRenderer',
    'contents',
    'sources',
  ]) {
    if (node[key] === undefined) continue
    entries.push(...collectArtworkEntries(node[key], depth + 1))
  }
  return entries
}

const GOOGLE_ARTWORK_HOSTS = new Set([
  'lh3.googleusercontent.com',
  'yt3.ggpht.com',
  'yt3.googleusercontent.com',
])

/**
 * Naikkan resolusi sampul yang masih kecil. Google/YouTube Music memakai
 * parameter `=w60-h60` atau `=s120`; thumbnail statis memakai varian
 * `default/mqdefault`. Semua hasil tetap punya rantai `onError` di frontend.
 */
export function upgradeHdArtwork(raw: string): string {
  const url = imageUrl(raw) || raw.trim()
  if (!url) return ''
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.toLowerCase()
    if (host === 'i.ytimg.com') {
      const match = /^\/vi\/([A-Za-z0-9_-]{11})\/(default|mqdefault|hqdefault|sddefault)\.jpg$/i.exec(parsed.pathname)
      if (!match) return url
      const variant = match[2].toLowerCase()
      const upgraded = variant === 'default' ? 'sddefault' : variant === 'mqdefault' ? 'hqdefault' : variant
      return `https://i.ytimg.com/vi/${match[1]}/${upgraded}.jpg`
    }
    if (GOOGLE_ARTWORK_HOSTS.has(host)) {
      const cut = url.indexOf('=')
      const base = cut >= 0 ? url.slice(0, cut) : url
      return `${base}=w544-h544-l90-rj`
    }
    return url
  } catch {
    return url
  }
}

function crispArtwork(url: string): string {
  return upgradeHdArtwork(url)
}

/** Avatar kanal, monogram huruf, dan placeholder bukan sampul musik. */
export function isGenericArtworkUrl(url: string): boolean {
  if (!url) return true
  if (/artist_avatar|default_avatar|no_image|blank|placeholder|monogram|letter_avatar/i.test(url)) return true
  if (/gstatic\.com\/youtube\/media\/ytm\/images\//i.test(url)) return true
  try {
    const host = new URL(url).hostname.toLowerCase()
    return host === 'yt3.ggpht.com' || host === 'yt3.googleusercontent.com'
  } catch {
    return false
  }
}

/** Sampul lagu selalu memakai CDN statis bila videoId tersedia. */
function squareArtwork(value: unknown, videoId = ''): string {
  if (VIDEO_ID.test(videoId)) return coverFor(videoId)
  const seen = new Set<string>()
  const ranked = collectArtworkEntries(value)
    .filter((entry) => !isGenericArtworkUrl(entry.url) && !seen.has(entry.url) && Boolean(seen.add(entry.url)))
    .map((entry) => {
      const width = entry.width || 1
      const height = entry.height || 1
      const aspect = Math.abs(Math.log(width / height))
      const squareHint = /square|s544|h544|w544-h544/i.test(entry.url) ? 4 : 1
      return { ...entry, score: width * height * squareHint / (1 + aspect * 4) }
    })
    .sort((left, right) => right.score - left.score)
  return crispArtwork(ranked[0]?.url ?? '')
}

function artistImage(url?: string): string {
  if (!url) return '/soniv-logo.svg'
  return crispArtwork(url)
}

/** Sampul milik satu lagu. Hanya membaca cabang gambar pada item lagu,
 * sehingga sampul playlist tidak pernah menimpa sampul individual.
 */
function spotifyTrackCover(item: LooseItem): string {
  const found: Array<{ url: string; area: number }> = []
  const consider = (value: unknown): void => {
    if (!value || typeof value !== 'object') return
    const node = value as LooseItem
    const url = imageUrl(node)
    if (url) {
      const area = (Number(node.width) || 0) * (Number(node.height) || 0)
      found.push({ url, area })
    }
    for (const [key, child] of Object.entries(node)) {
      if (!/image|thumb|cover|art/i.test(key)) continue
      if (Array.isArray(child)) child.forEach(consider)
      else consider(child)
    }
  }
  for (const key of ['album', 'track', 'images', 'image', 'coverArt', 'artwork', 'thumbnails']) {
    const value = item?.[key]
    if (Array.isArray(value)) value.forEach(consider)
    else consider(value)
  }
  found.sort((left, right) => right.area - left.area)
  return found[0]?.url ?? ''
}

function decodeHtmlAttribute(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&#x2F;/gi, '/')
    .replace(/&#47;/g, '/')
    .replace(/&quot;/g, '"')
    .trim()
}

function spotifyMetaImage(html: string): string {
  const patterns = [
    /<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image(?::secure_url)?["']/i,
    /<meta[^>]+name=["']twitter:image(?::src)?["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image(?::src)?["']/i,
    /"image"\s*:\s*"((?:https?:)?\/\/[^"]+)"/i,
  ]
  for (const pattern of patterns) {
    const match = pattern.exec(html)
    if (!match) continue
    const url = decodeHtmlAttribute(match[1])
    if (/^https?:\/\//i.test(url)) return url
  }
  return ''
}

/**
 * Sampul resmi playlist: utamakan entity embed (resolusi terbesar), lalu
 * metadata Open Graph, lalu sumber coverArt mana pun di HTML. Bila semuanya
 * kosong, biarkan kosong agar UI memakai kolase sampul lagu.
 */
function spotifyPlaylistCover(html: string, entity: LooseItem): string {
  const fromEntity = spotifyTrackCover(entity)
  if (fromEntity) return fromEntity
  const fromMeta = spotifyMetaImage(html)
  if (fromMeta) return fromMeta
  const coverMatch = /"coverArt"\s*:\s*\{[\s\S]*?"url"\s*:\s*"([^"]+)"/i.exec(html)
  if (coverMatch) {
    const url = decodeHtmlAttribute(coverMatch[1])
    if (/^https?:\/\//i.test(url)) return url
  }
  return ''
}

function splitSubtitle(subtitle: string): string[] {
  return subtitle
    .split('•')
    .map((part) => part.trim())
    .filter(Boolean)
}

function artistFromTitle(title: string): string {
  const parts = title.split(/\s+[-–—]\s+/)
  return parts.length > 1 ? parts[0].trim() : 'soniv'
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function tokenOverlap(left: string, right: string): number {
  const leftTokens = new Set(left.split(' ').filter(Boolean))
  const rightTokens = new Set(right.split(' ').filter(Boolean))
  if (!leftTokens.size || !rightTokens.size) return 0
  const shared = [...rightTokens].filter((token) => leftTokens.has(token)).length
  return shared / Math.max(leftTokens.size, rightTokens.size)
}

function spotifyPlaylistId(raw: string): string {
  const value = raw.trim()
  const uri = /^spotify:playlist:([A-Za-z0-9]+)$/.exec(value)
  if (uri) return SPOTIFY_ID.test(uri[1]) ? uri[1] : ''
  try {
    const url = new URL(value)
    if (!/(^|\.)spotify\.com$/.test(url.hostname)) return ''
    const match = /^\/(?:embed\/)?playlist\/([A-Za-z0-9]+)/.exec(url.pathname)
    if (!match || !SPOTIFY_ID.test(match[1])) return ''
    return match[1]
  } catch {
    return ''
  }
}

function dedupeTracks(tracks: ApiTrack[]): ApiTrack[] {
  const seen = new Set<string>()
  return tracks.filter((track) => {
    if (seen.has(track.id)) return false
    seen.add(track.id)
    return true
  })
}

function collectItems(result: LooseItem): LooseItem[] {
  const items: LooseItem[] = []
  for (const node of result?.contents ?? []) {
    if (node?.type === 'MusicResponsiveListItem') items.push(node)
    for (const child of node?.contents ?? []) {
      if (child?.type === 'MusicResponsiveListItem') items.push(child)
    }
  }
  return items
}

function trackFromItem(item: LooseItem): ApiTrack | null {
  const id = item?.id
  if (typeof id !== 'string' || !VIDEO_ID.test(id)) return null
  const title = asText(item.title) || asText(item.flex_columns?.[0]?.text)
  if (!title) return null
  const names = (Array.isArray(item.artists) && item.artists.length
    ? item.artists
    : Array.isArray(item.authors) ? item.authors : [])
    .map((entry: LooseItem) => asText(entry?.name))
    .filter(Boolean)
  const artist = names[0] || artistFromSearchColumns(item) || artistFromTitle(title)
  const duration = durationFromSearchItem(item)
  const channelId = item.artists?.[0]?.channel_id ?? item.authors?.[0]?.channel_id
  return {
    id,
    title,
    artist,
    artists: names.length ? names : [artist],
    album: item.album?.name ? asText(item.album.name) : undefined,
    duration: Number.isFinite(duration) ? duration : 0,
    thumbnail: squareArtwork([
      item.thumbnails,
      item.musicThumbnailRenderer,
      item.croppedSquareThumbnailRenderer,
    ], id),
    channelId,
    source: 'ytm',
  }
}

function trackFromVideo(video: LooseItem): ApiTrack | null {
  const id = video?.video_id
  if (typeof id !== 'string' || !VIDEO_ID.test(id)) return null
  const title = asText(video?.title)
  if (!title) return null
  const artist = artistFromTitle(title)
  const duration = durationFromSearchItem(video)
  return {
    id,
    title,
    artist,
    artists: [artist],
    duration: Number.isFinite(duration) ? duration : 0,
    thumbnail: squareArtwork([
      video.thumbnails,
      video.musicThumbnailRenderer,
      video.croppedSquareThumbnailRenderer,
    ], id),
    source: 'video',
  }
}

function artistFromItem(item: LooseItem): ApiArtist | null {
  const id = item?.id
  if (typeof id !== 'string' || !id) return null
  const name = asText(item.name) || asText(item.title)
  if (!name) return null
  const subtitle = asText(item.subtitle?.text).replace(/^Artist\s*•\s*/i, '')
  return {
    id,
    name,
    thumbnail: artistImage(item.thumbnails?.at(-1)?.url),
    audience: subtitle || undefined,
  }
}

function collectionFromItem(item: LooseItem): ApiCollection | null {
  const id = item?.id
  if (typeof id !== 'string' || !id) return null
  const title = asText(item.title)
  if (!title) return null
  return {
    id,
    title,
    thumbnail: artistImage(item.thumbnails?.at(-1)?.url),
    kind: item.item_type === 'album' ? 'album' : 'playlist',
  }
}

/** Kartu playlist YouTube Music hasil `music.search`, tanpa data sumber lain. */
function ytmPlaylistFromItem(item: LooseItem): YtmPlaylistSummary | null {
  const id = asText(item?.endpoint?.payload?.browseId) || item?.id
  if (typeof id !== 'string' || !id) return null
  const title = asText(item.title)
  if (!title) return null
  const subtitle = asText(item.subtitle?.text ?? item.subtitle)
  const parts = splitSubtitle(subtitle)
  const author = asText(item.author?.name)
    || asText(item.authors?.[0]?.name)
    || parts.find((part) => !/^\d/.test(part) && !/^(playlist|album|lagu)$/i.test(part))
    || 'YouTube Music'
  const rawCount = asText(item.item_count ?? item.song_count)
  const subtitleCount = /(\d[\d.,]*)\s*(?:tracks?|lagu|songs?)/i.exec(subtitle)?.[1] ?? ''
  const trackCount = Number((rawCount || subtitleCount).replace(/[^\d]/g, '')) || 0
  const playlistId = asText(item.overlay?.content?.endpoint?.payload?.playlistId) || id
  return {
    id,
    playlistId,
    title,
    author,
    trackCount,
    coverUrl: squareArtwork(item.thumbnails) || squareArtwork(item),
    source: 'ytm',
  }
}

const SPOTIFY_WEB_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9',
}

function spotifyTrackFingerprint(title: string, artist: string, durationMs: number): string {
  return `${normalizeText(title)}|${normalizeText(artist)}|${Math.round(durationMs / 1000)}`
}

/** Token anonim web untuk membaca halaman lanjutan playlist publik. */
async function spotifyWebToken(timeoutMs: number): Promise<string> {
  const response = await fetch('https://open.spotify.com/get_access_token?reason=transport&productType=web_player', {
    headers: { ...SPOTIFY_WEB_HEADERS, Accept: 'application/json' },
    signal: AbortSignal.timeout(Math.max(1, timeoutMs)),
  })
  if (!response.ok) return ''
  const payload = await response.json() as LooseItem
  return typeof payload.accessToken === 'string' && payload.accessToken ? payload.accessToken : ''
}

/**
 * Embed memberi 100 lagu pertama secara instan. Bila token anonim web tersedia,
 * halaman berikutnya diambil bertahap sampai habis atau batas kapas tercapai.
 * Kegagalan di tengah jalan tidak membuang lagu yang sudah berhasil dibaca.
 */
async function appendSpotifyPages(
  id: string,
  initial: SpotifyTrack[],
  playlistCover: string,
  deadline: number,
): Promise<SpotifyTrack[]> {
  const tracks = [...initial]
  if (tracks.length >= MAX_PLAYLIST_TRACKS) return tracks.slice(0, MAX_PLAYLIST_TRACKS)
  let token = ''
  try {
    token = await spotifyWebToken(Math.min(6000, Math.max(1, deadline - Date.now())))
  } catch {
    return tracks
  }
  if (!token) return tracks

  const seen = new Set(tracks.map((track) => spotifyTrackFingerprint(track.title, track.artist, track.durationMs)))
  let offset = tracks.length >= SPOTIFY_PAGE_LIMIT ? tracks.length : 0
  let total = MAX_PLAYLIST_TRACKS
  while (offset < total && offset < MAX_PLAYLIST_TRACKS && tracks.length < MAX_PLAYLIST_TRACKS) {
    const remaining = deadline - Date.now()
    if (remaining <= 0) break
    try {
      const response = await fetch(
        `https://api.spotify.com/v1/playlists/${encodeURIComponent(id)}/tracks?limit=${SPOTIFY_PAGE_LIMIT}&offset=${offset}`,
        {
          headers: { ...SPOTIFY_WEB_HEADERS, Authorization: `Bearer ${token}`, Accept: 'application/json' },
          signal: AbortSignal.timeout(Math.min(6000, remaining)),
        },
      )
      if (!response.ok) break
      const payload = await response.json() as LooseItem
      const reported = Number(payload.total)
      if (Number.isFinite(reported) && reported > 0) total = Math.min(reported, MAX_PLAYLIST_TRACKS)
      const items = Array.isArray(payload.items) ? payload.items as LooseItem[] : []
      if (!items.length) break
      for (const item of items) {
        if (tracks.length >= MAX_PLAYLIST_TRACKS) break
        const track = item?.track as LooseItem | undefined
        if (!track || (track.type && track.type !== 'track')) continue
        const title = asText(track.name).trim()
        const artist = (Array.isArray(track.artists) ? track.artists as LooseItem[] : [])
          .map((person) => asText(person.name))
          .filter(Boolean)
          .join(', ')
          .trim()
        const durationMs = Number(track.duration_ms || 0)
        if (!title || !artist || !Number.isFinite(durationMs)) continue
        const key = spotifyTrackFingerprint(title, artist, durationMs)
        if (seen.has(key)) continue
        seen.add(key)
        const individual = spotifyTrackCover({ album: track.album, images: track.images, coverArt: track.coverArt })
        tracks.push({
          title,
          artist,
          durationMs,
          coverUrl: individual && individual !== playlistCover ? individual : '',
        })
      }
      offset = payload.next ? offset + SPOTIFY_PAGE_LIMIT : total
    } catch {
      break
    }
  }
  return tracks
}

async function buildSpotifyPlaylist(id: string): Promise<SpotifyPlaylist> {
  const response = await fetch(`https://open.spotify.com/embed/playlist/${id}`, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    signal: AbortSignal.timeout(30_000),
  })
  if (!response.ok) throw new Error('Playlist tidak dapat diakses. Periksa kembali tautan yang dimasukkan.')
  const html = await response.text()
  const match = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/)
  if (!match) throw new Error('Metadata playlist tidak dapat dibaca. Coba tautan playlist publik lainnya.')
  let next: LooseItem
  try {
    next = JSON.parse(match[1]) as LooseItem
  } catch {
    throw new Error('Metadata playlist tidak dapat dibaca. Coba tautan playlist publik lainnya.')
  }
  const entity = next?.props?.pageProps?.state?.data?.entity as LooseItem | undefined
  if (!entity || entity.type !== 'playlist') {
    throw new Error('Playlist tidak ditemukan atau tidak dapat diakses.')
  }

  const coverUrl = spotifyPlaylistCover(html, entity)
  const rawTracks = Array.isArray(entity.trackList) ? entity.trackList as LooseItem[] : []
  const tracks: SpotifyTrack[] = []
  for (const item of rawTracks.slice(0, MAX_PLAYLIST_TRACKS)) {
    const title = asText(item.title).trim()
    const artist = asText(item.subtitle).replace(/\u00a0/g, ' ').trim()
    const durationMs = Number(item.duration || 0)
    if (!title || !artist || !Number.isFinite(durationMs)) continue
    const individualCover = spotifyTrackCover(item)
    tracks.push({ title, artist, durationMs, coverUrl: individualCover && individualCover !== coverUrl ? individualCover : '' })
  }
  if (!tracks.length) throw new Error('Playlist ini tidak memiliki lagu yang dapat diimpor.')

  const subtitle = asText(entity.subtitle)
  const enriched = await appendSpotifyPages(
    id,
    tracks,
    coverUrl,
    Date.now() + SPOTIFY_EXTRA_BUDGET_MS,
  )
  return {
    id,
    name: asText(entity.name) || asText(entity.title) || 'Playlist soniv',
    coverUrl,
    source: 'spotify_import',
    description: subtitle && subtitle.toLowerCase() !== 'spotify' ? subtitle : undefined,
    tracks: enriched,
  }
}

async function importSpotify(rawUrl: string): Promise<SpotifyPlaylist> {
  const id = spotifyPlaylistId(rawUrl)
  if (!id) throw new Error('Tautan playlist tidak valid. Gunakan tautan playlist yang didukung.')
  const cached = spotifyCache.get(id)
  if (cached && cached.expiresAt > Date.now()) return cached.value
  const value = await buildSpotifyPlaylist(id)
  spotifyCache.set(id, { expiresAt: Date.now() + SPOTIFY_TTL, value })
  return value
}

/**
 * Skor kandidat resolve didelegasikan ke modul murni `resolveScoring` supaya
 * aturan studio-audio, artis utama, durasi, dan penanda versi bisa diuji tanpa
 * jaringan.
 */
function scoreCandidate(track: ApiTrack, title: string, artist: string, durationMs: number): number {
  return scoreResolveCandidate(track, { title, artist, durationMs })
}

/** Batas atas durasi lagu: menolak kompilasi berjam-jam dari pencarian umum. */
const MAX_RESOLVE_DURATION = 15 * 60
const NON_SONG_TITLE = /\b(1|2|3|4|5|6|8|10|12|24)\s*(hour|hr|jam)\b|\b(full album|nonstop|megamix|compilation|kumpulan lagu|playlist mix|loop)\b/i

function isReasonableResolveCandidate(track: ApiTrack, strictDuration: boolean): boolean {
  if (NON_SONG_TITLE.test(track.title)) return false
  if (track.duration > MAX_RESOLVE_DURATION) return false
  return !strictDuration || track.duration > 0
}

type ResolveSearchKind = 'song' | 'all' | 'video'

async function searchResolveCandidates(query: string, kind: ResolveSearchKind): Promise<ApiTrack[]> {
  try {
    const client = await getClient()
    if (kind === 'video') {
      const result = await withUpstreamLimit(() => client.search(query, { type: 'video' }))
      return result.results
        .filter((node) => node.type === 'Video')
        .map((node) => trackFromVideo(node as unknown as LooseItem))
        .filter((track): track is ApiTrack => Boolean(track))
    }
    const result = await withUpstreamLimit(() => client.music.search(
      query,
      kind === 'song' ? { type: 'song' } : undefined,
    )) as unknown as LooseItem
    return collectItems(result).map(trackFromItem).filter((track): track is ApiTrack => Boolean(track))
  } catch {
    // Tingkat pencarian berikutnya tetap dicoba bila satu kueri gagal.
    return []
  }
}

/**
 * Pencarian bertingkat: katalog musik, lalu katalog musik umum, lalu video YouTube.
 * `exclude` selalu dipakai sebelum penilaian agar kandidat yang sudah gagal
 * distream tidak pernah dipilih lagi.
 */
async function findMatchingTrack(
  title: string,
  artist: string,
  durationMs: number,
  exclude: Set<string>,
): Promise<ApiTrack | null> {
  const base = `${title} ${artist}`
  const tiers: Array<{ query: string; kind: ResolveSearchKind; strictDuration: boolean }> = [
    { query: base, kind: 'song', strictDuration: false },
    { query: `${base} audio`, kind: 'all', strictDuration: false },
    { query: `${base} official audio`, kind: 'video', strictDuration: true },
  ]
  for (const tier of tiers) {
    const candidates = (await searchResolveCandidates(tier.query, tier.kind)).filter(
      (track) => VIDEO_ID.test(track.id) && !exclude.has(track.id)
        && isReasonableResolveCandidate(track, tier.strictDuration),
    )
    if (!candidates.length) continue
    const unique = dedupeTracks(candidates)
    const query = { title, artist, durationMs }
    const clean = unique.filter((track) => !isRejectedCandidate(track, query))
    const pool = clean.length ? clean : unique
    pool.sort((left, right) => scoreCandidate(right, title, artist, durationMs) - scoreCandidate(left, title, artist, durationMs))
    return pool[0] ?? null
  }
  return null
}

async function resolveSpotifyTrack(
  title: string,
  artist: string,
  durationMs: number,
  excludeIds: string[] = [],
  force = false,
): Promise<ResolvedTrack> {
  const exclude = new Set(excludeIds.filter((id) => VIDEO_ID.test(id)))
  const key = `${normalizeText(artist)}|${normalizeText(title)}|${Math.round(durationMs / 1000)}`
  if (!exclude.size && !force) {
    const cached = resolveCache.get(key)
    if (cached && cached.expiresAt > Date.now() && !exclude.has(cached.value.videoId)) return cached.value
  }
  const track = await findMatchingTrack(title, artist, durationMs, exclude)
  if (!track || !VIDEO_ID.test(track.id) || exclude.has(track.id)) {
    throw new Error('Audio YouTube untuk lagu ini tidak ditemukan.')
  }
  const value: ResolvedTrack = {
    videoId: track.id,
    title: track.title,
    artist: track.artist,
    duration: track.duration,
    thumbnail: track.thumbnail,
  }
  resolveCache.set(key, { expiresAt: Date.now() + RESOLVE_TTL, value })
  return value
}

function topResultFromSearch(result: LooseItem, songs: ApiTrack[], artists: ApiArtist[], query: string): SearchResult {
  const wanted = normalizeText(query)
  const exactArtist = artists.find((artist) => normalizeText(artist.name) === wanted)
  if (exactArtist) return exactArtist

  const card = (result?.contents ?? []).find((node: LooseItem) => node?.type === 'MusicCardShelf')
  const cardTitle = asText(card?.title)
  const artistBrowseId = asText(card?.title?.runs?.[0]?.endpoint?.payload?.browseId)
    || asText(card?.endpoint?.payload?.browseId)
  const cardPageType = asText(card?.title?.runs?.[0]?.endpoint?.payload
    ?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType)
    || asText(card?.endpoint?.payload
      ?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType)
  if (normalizeText(cardTitle) === wanted && /ARTIST/i.test(cardPageType) && artistBrowseId) {
    const parts = splitSubtitle(asText(card?.subtitle))
    return {
      id: artistBrowseId,
      name: cardTitle,
      thumbnail: artistImage(asText(card?.thumbnail?.contents?.at(-1)?.url)),
      audience: parts.find((part) => /audience|pendengar/i.test(part)),
    }
  }

  const id = card?.on_tap?.payload?.videoId
  if (typeof id === 'string' && VIDEO_ID.test(id)) {
    const title = asText(card?.title) || songs[0]?.title || ''
    const parts = splitSubtitle(asText(card?.subtitle))
    const artist = parts.find((part) => part !== title
      && !/^\d/.test(part)
      && !/\bviews?\b/i.test(part)
      && !/^(video|song|lagu|single)$/i.test(part))
      || parts[1]
      || artistFromTitle(title)
    const clock = parts.find((part) => /^\d+:\d+$/.test(part)) || ''
    const cardSong: ApiTrack = {
      id,
      title,
      artist,
      artists: [artist],
      duration: parseClock(clock),
      thumbnail: coverFor(id),
    }
    const matched = songs.find((song) => normalizeText(song.title).includes(wanted) || wanted.includes(normalizeText(song.title)))
    return matched && matched.title !== title ? matched : cardSong
  }
  return songs[0] ?? null
}

async function buildSearch(query: string, type: 'all' | 'songs' | 'artists' | 'playlists'): Promise<SearchResponse> {
  const client = await getClient()
  const filter = type === 'songs'
    ? { type: 'song' as const }
    : type === 'artists'
      ? { type: 'artist' as const }
      : type === 'playlists'
        ? { type: 'playlist' as const }
        : undefined
  const result = await withUpstreamLimit(() => client.music.search(query, filter)) as unknown as LooseItem
  const items = collectItems(result)

  let songs = dedupeTracks(items.map(trackFromItem).filter((track): track is ApiTrack => Boolean(track)))
  if ((type === 'all' || type === 'songs') && songs.length < 6) {
    try {
      const general = await withUpstreamLimit(() => client.search(query, { type: 'video' }))
      const videos = general.results
        .filter((node) => node.type === 'Video')
        .map((node) => trackFromVideo(node as unknown as LooseItem))
        .filter((track): track is ApiTrack => Boolean(track))
      songs = dedupeTracks([...songs, ...videos])
    } catch {
      // Katalog musik tetap dipakai bila pencarian video tidak tersedia.
    }
  }

  const artists: ApiArtist[] = []
  const collections: YtmPlaylistSummary[] = []
  const seenArtists = new Set<string>()
  const seenCollections = new Set<string>()
  for (const item of items) {
    if (item.item_type === 'artist') {
      const artist = artistFromItem(item)
      if (artist && !seenArtists.has(artist.id)) {
        seenArtists.add(artist.id)
        artists.push(artist)
      }
    }
    if (['playlist', 'community_playlist', 'featured_playlist'].includes(String(item.item_type))) {
      const collection = ytmPlaylistFromItem(item)
      if (collection && !seenCollections.has(collection.id)) {
        seenCollections.add(collection.id)
        collections.push(collection)
      }
    }
  }

  let topResult: SearchResult = null
  if (type === 'all') topResult = topResultFromSearch(result, songs, artists, query)
  else if (type === 'artists') topResult = artists[0] ?? null

  return {
    query,
    topResult,
    songs: type === 'artists' || type === 'playlists' ? [] : songs.slice(0, 10),
    artists: type === 'songs' || type === 'playlists' ? [] : artists.slice(0, 8),
    collections: type === 'songs' || type === 'artists' ? [] : collections.slice(0, 8),
  }
}

async function search(query: string, type: 'all' | 'songs' | 'artists' | 'playlists'): Promise<SearchResponse> {
  const key = `${type}:${query.toLowerCase()}`
  const cached = searchCache.get(key)
  if (cached && cached.expiresAt > Date.now()) return cached.value
  const value = await buildSearch(query, type)
  searchCache.set(key, { expiresAt: Date.now() + SEARCH_TTL, value })
  if (searchCache.size > 120) {
    const oldest = searchCache.keys().next().value
    if (oldest) searchCache.delete(oldest)
  }
  return value
}

/** Terima browseId hasil pencarian, playlistId mentah, atau tautan YouTube Music. */
function normalizeYtmPlaylistId(raw: string): string {
  const value = raw.trim()
  if (!value) return ''
  try {
    const parsed = new URL(value)
    const list = parsed.searchParams.get('list')
    if (list) return normalizeYtmPlaylistId(list)
  } catch {
    // Bukan tautan penuh; lanjut sebagai identifier.
  }
  if (/^VL[A-Za-z0-9_-]+$/.test(value)) return value
  if (/^(PL|OL|UU|LL|FL|RD)[A-Za-z0-9_-]+$/.test(value)) return `VL${value}`
  return /^[A-Za-z0-9_-]{10,}$/.test(value) ? value : ''
}

function playlistAuthor(header: LooseItem, microformat: LooseItem): string {
  const candidates = [
    asText(header?.author?.name),
    ...splitSubtitle(asText(header?.subtitle?.text ?? header?.subtitle)),
    ...splitSubtitle(asText(header?.strapline_text_one)),
    ...splitSubtitle(asText(microformat?.description)),
  ]
  return candidates.find((part) => part && !/^\d/.test(part) && !/^(playlist|album|lagu|song)/i.test(part))
    || 'YouTube Music'
}

/** Detail playlist YouTube Music lengkap dengan kontinuitas, siap diputar. */
async function getYtmPlaylist(rawId: string): Promise<YtmPlaylistResponse> {
  const id = normalizeYtmPlaylistId(rawId)
  if (!id) throw new Error('Id playlist YouTube Music tidak valid')

  const cached = ytmPlaylistCache.get(id)
  if (cached && cached.expiresAt > Date.now()) return cached.value
  const pending = ytmPlaylistPending.get(id)
  if (pending) return pending

  const task = (async () => {
    const client = await getClient()
    const firstPage = await withUpstreamLimit(() => client.music.getPlaylist(id) as unknown as Promise<LooseItem>)
    let cursor = firstPage
    const rows = [...((cursor.contents ?? []) as LooseItem[])]

    // Kontinuitas dibaca sampai habis, batas halaman, atau anggaran waktu habis.
    // Setiap halaman juga punya pengaman sendiri agar satu permintaan yang
    // menggantung tidak pernah menahan seluruh respons playlist.
    let fetched = 0
    const deadline = Date.now() + YTM_PLAYLIST_BUDGET_MS
    while (cursor.has_continuation && fetched < YTM_PLAYLIST_MAX_PAGES) {
      const remaining = deadline - Date.now()
      if (remaining <= 0) break
      try {
        const page = await withTimeout(
          withUpstreamLimit(() => cursor.getContinuation() as unknown as Promise<LooseItem>),
          remaining,
        )
        if (!page) break
        cursor = page
        rows.push(...((cursor.contents ?? []) as LooseItem[]))
        fetched += 1
      } catch {
        break
      }
    }

    // Header hanya ada di halaman pertama; halaman lanjutan berisi baris lagu saja.
    const header = (firstPage.header ?? {}) as LooseItem
    const microformat = (firstPage.page?.microformat ?? {}) as LooseItem
    const title = asText(header.title) || asText(microformat.title) || 'Playlist YouTube Music'
    const description = asText(header.description?.description ?? header.description?.text ?? header.description)
    const coverUrl = squareArtwork([
      header.thumbnail,
      header.thumbnails,
      header.musicThumbnailRenderer,
      header.croppedSquareThumbnailRenderer,
      microformat.thumbnail,
      microformat.musicThumbnailRenderer,
      firstPage.background,
    ])
    const author = playlistAuthor(header, microformat)

    const tracks: YtmPlaylistTrack[] = []
    const seen = new Set<string>()
    for (const item of rows) {
      if (tracks.length >= MAX_PLAYLIST_TRACKS) break
      const track = trackFromItem(item)
      if (!track || !VIDEO_ID.test(track.id) || seen.has(track.id)) continue
      seen.add(track.id)
      tracks.push({
        videoId: track.id,
        title: track.title,
        artist: track.artist || artistFromTitle(track.title),
        duration: track.duration,
        coverUrl: coverFor(track.id) || track.thumbnail,
      })
    }

    const canonical = asText(microformat.url_canonical)
    const playlistId = /[?&]list=([^&]+)/.exec(canonical)?.[1] || id
    const value: YtmPlaylistResponse = {
      id,
      playlistId,
      title,
      author,
      description,
      coverUrl: coverUrl || coverFor(tracks[0]?.videoId ?? ''),
      trackCount: tracks.length,
      tracks,
      source: 'ytm',
      expiresAt: Date.now() + YTM_PLAYLIST_TTL,
    }
    ytmPlaylistCache.set(id, { expiresAt: value.expiresAt, value })
    return value
  })().finally(() => ytmPlaylistPending.delete(id))

  ytmPlaylistPending.set(id, task)
  return task
}

function youtubeFallbackUrl(videoId: string): string {
  return VIDEO_ID.test(videoId) ? `https://i.ytimg.com/vi/${videoId}/sddefault.jpg` : ''
}

interface CoverCandidate {
  url: string
  videoId: string
}

/**
 * Hanya sampul lagu/playlist yang dipakai. Avatar artis tidak pernah menjadi
 * sampul kategori karena sering berupa monogram huruf atau logo kanal.
 */
function coverCandidatesFrom(result: SearchResponse): CoverCandidate[] {
  const found: CoverCandidate[] = []
  const push = (url: string, videoId: string) => {
    const clean = crispArtwork(url)
    if (!clean || isGenericArtworkUrl(clean) || found.some((item) => item.url === clean)) return
    found.push({ url: clean, videoId: VIDEO_ID.test(videoId) ? videoId : '' })
  }
  for (const song of result.songs.slice(0, 6)) {
    push(song.thumbnail, song.id)
    if (VIDEO_ID.test(song.id)) push(coverFor(song.id), song.id)
  }
  for (const collection of result.collections.slice(0, 3)) push(collection.coverUrl, '')
  return found
}

/** Sampul dari lagu teratas snapshot yang sudah lolos filter dan upgrade HD. */
function coverFromSnapshot(def: BrowseCategoryDefinition): CoverEntry | null {
  const snapshot = categoryCache.get(categorySnapshotCacheKey(def))?.value
  if (!snapshot?.tracks.length) return null
  for (const track of snapshot.tracks) {
    const raw = track.thumbnail || track.coverUrl || ''
    const url = crispArtwork(raw) || (VIDEO_ID.test(track.id) ? coverFor(track.id) : '')
    if (!url || isGenericArtworkUrl(url)) continue
    return {
      coverUrl: url,
      coverFallbackUrl: youtubeFallbackUrl(track.videoId || track.id),
      expiresAt: Date.now() + BROWSE_TTL,
    }
  }
  return null
}

const METADATA_ARTWORK_TTL = 24 * 60 * 60 * 1000
const metadataArtworkCache = new Map<string, { url: string; expiresAt: number }>()
const metadataArtworkPending = new Map<string, Promise<string>>()

function highResPublicArtwork(url: string): string {
  const clean = url.trim()
  if (!/^https:\/\//i.test(clean)) return ''
  if (/itunes\.apple\.com/.test(clean)) return clean.replace(/\d+x\d+bb/i, '600x600bb')
  return clean
}

/**
 * Sampul cadangan dari metadata publik bila thumbnail upstream gagal. Hasil
 * (termasuk miss) di-cache agar browse tidak menembak jaringan berulang.
 */
async function publicMetadataArtwork(artist: string, title = ''): Promise<string> {
  const term = [artist, title].map((part) => part.trim()).filter(Boolean).join(' ')
  if (!term) return ''
  const key = term.toLowerCase()
  const cached = metadataArtworkCache.get(key)
  if (cached && cached.expiresAt > Date.now()) return cached.url
  if (cached && cached.expiresAt <= Date.now()) metadataArtworkCache.delete(key)
  const pending = metadataArtworkPending.get(key)
  if (pending) return pending

  const task = (async () => {
    const store = (url: string) => {
      const clean = highResPublicArtwork(url)
      if (!clean) return ''
      metadataArtworkCache.set(key, { url: clean, expiresAt: Date.now() + METADATA_ARTWORK_TTL })
      return clean
    }
    try {
      const params = new URLSearchParams({ term, entity: 'song', limit: '1' })
      const response = await withTimeout(
        fetch(`https://itunes.apple.com/search?${params.toString()}`),
        2200,
      )
      if (response?.ok) {
        const payload = await response.json() as { results?: Array<{ artworkUrl100?: string }> }
        const found = store(payload.results?.[0]?.artworkUrl100 ?? '')
        if (found) return found
      }
    } catch {
      // Lanjut ke Deezer.
    }
    try {
      const params = new URLSearchParams({ q: term, limit: '1' })
      const response = await withTimeout(
        fetch(`https://api.deezer.com/search?${params.toString()}`),
        2200,
      )
      if (response?.ok) {
        const payload = await response.json() as {
          data?: Array<{ album?: { cover_xl?: string; cover_big?: string } }>
        }
        const album = payload.data?.[0]?.album
        const found = store(album?.cover_xl || album?.cover_big || '')
        if (found) return found
      }
    } catch {
      // Tidak ada metadata publik; pemanggil memakai cadangan statis.
    }
    return ''
  })().finally(() => metadataArtworkPending.delete(key))

  metadataArtworkPending.set(key, task)
  return task
}

const LAST_RESORT_IDS = ['lB8ASupNtlw', 'Zq1Jg0H5fzc', 'pNNnrE_RSdE']

/**
 * Resolver sampul: snapshot kategori → kueri lagu resmi/kurasi. Avatar artis
 * tidak pernah dipakai. Pencarian dibatasi antrean `withCoverLimit` agar
 * pembukaan Jelajahi Semua tidak memicu ledakan permintaan.
 */
async function resolveCover(def: BrowseCategoryDefinition, taken: Set<string>, refresh: boolean): Promise<CoverEntry> {
  const now = Date.now()
  const cached = coverCache.get(def.id)
  if (!refresh && cached && cached.expiresAt > now && !taken.has(cached.coverUrl)
    && /^https:\/\/i\.ytimg\.com\/vi\/[A-Za-z0-9_-]{11}\/sddefault\.jpg$/.test(cached.coverFallbackUrl)) {
    taken.add(cached.coverUrl)
    return cached
  }

  const pending = coverPending.get(def.id)
  if (pending) return pending

  const task = (async () => {
    if (!refresh) {
      const snapshotEntry = coverFromSnapshot(def)
      if (snapshotEntry && !taken.has(snapshotEntry.coverUrl)) {
        taken.add(snapshotEntry.coverUrl)
        coverCache.set(def.id, snapshotEntry)
        return snapshotEntry
      }
    }

    const sourceQueries = categorySourcesFor(def).map((source) => source.query)
    const queries = Array.from(new Set(
      (refresh
        ? [def.coverFallbackQuery, ...sourceQueries]
        : [def.coverQuery, ...def.seedQueries, def.coverFallbackQuery])
        .map((query) => query.trim())
        .filter(Boolean),
    ))
    const candidates: CoverCandidate[] = []
    for (const query of queries) {
      if (candidates.length >= 2) break
      try {
        const result = await withCoverLimit(() => search(query, 'songs'))
        for (const candidate of coverCandidatesFrom(result)) {
          if (!candidates.some((item) => item.url === candidate.url)) candidates.push(candidate)
        }
      } catch {
        // Kueri berikutnya tetap dicoba bila satu kueri gagal.
      }
    }

    if (!candidates.length) {
      const metadata = await publicMetadataArtwork(def.coverQuery)
      if (metadata) candidates.push({ url: metadata, videoId: '' })
      // Warm snapshot di latar agar kunjungan berikutnya memakai sampul lagu asli.
      void categoryTracks(def).catch(() => undefined)
    }

    const chosen = candidates.find((candidate) => !taken.has(candidate.url)) ?? candidates[0]
    const index = BROWSE_CATEGORIES.findIndex((item) => item.id === def.id)
    const emergencyId = LAST_RESORT_IDS[Math.max(0, index) % LAST_RESORT_IDS.length]
    // Setiap kategori selalu punya cadangan statis yang valid, meskipun foto
    // utamanya berasal dari halaman artis tanpa videoId.
    const fallbackVideoId = chosen?.videoId || candidates.find((candidate) => candidate.videoId)?.videoId || emergencyId
    const fallbackUrl = youtubeFallbackUrl(fallbackVideoId)
    const entry: CoverEntry = chosen
      ? { coverUrl: chosen.url, coverFallbackUrl: fallbackUrl, expiresAt: Date.now() + BROWSE_TTL }
      : { coverUrl: fallbackUrl, coverFallbackUrl: fallbackUrl, expiresAt: Date.now() + BROWSE_TTL }
    taken.add(entry.coverUrl)
    coverCache.set(def.id, entry)
    return entry
  })().finally(() => coverPending.delete(def.id))

  coverPending.set(def.id, task)
  return task
}

async function browseCategories(ids: string[], refreshIds: Set<string>): Promise<BrowseCategoriesResponse> {
  const defs = ids
    .map((id) => findBrowseCategory(id))
    .filter((def): def is BrowseCategoryDefinition => Boolean(def))
  const taken = new Set<string>()
  const entries = await Promise.all(defs.map((def) => resolveCover(def, taken, refreshIds.has(def.id))))
  const categories: BrowseCategory[] = defs.map((def, index) => ({
    id: def.id,
    title: def.title,
    color: def.color,
    coverUrl: entries[index].coverUrl,
    coverFallbackUrl: entries[index].coverFallbackUrl,
  }))
  return {
    categories,
    expiresAt: Date.now() + BROWSE_TTL,
    total: BROWSE_CATEGORIES.length,
    count: categories.length,
  }
}

/** Katalog tetap terisi bila pencarian upstream gagal seluruhnya. */
function fallbackBrowseCategories(ids: string[]): BrowseCategoriesResponse {
  const categories = ids
    .map((id) => findBrowseCategory(id))
    .filter((def): def is BrowseCategoryDefinition => Boolean(def))
    .map((def, index) => {
      const cover = youtubeFallbackUrl(LAST_RESORT_IDS[index % LAST_RESORT_IDS.length])
      return {
        id: def.id,
        title: def.title,
        color: def.color,
        coverUrl: cover,
        coverFallbackUrl: cover,
      }
    })
  return {
    categories,
    expiresAt: Date.now() + 5 * 60 * 1000,
    total: BROWSE_CATEGORIES.length,
    count: categories.length,
  }
}

function fallbackSearch(query: string): SearchResponse {
  return { query, topResult: null, songs: [], artists: [], collections: [] }
}

/** Snapshot darurat agar kategori tidak pernah tampil kosong saat upstream putus. */
function fallbackCategorySnapshot(def: BrowseCategoryDefinition): CategorySnapshot {
  return {
    id: def.id,
    title: def.title,
    color: def.color,
    tracks: dedupeCategoryTracks(FALLBACK_TRACKS),
    expiresAt: Date.now() + 5 * 60 * 1000,
  }
}

/** Detail artis tetap bisa dirender bila seluruh pencarian upstream gagal. */
function fallbackArtist(id: string, name: string): ApiArtistDetail {
  const label = name || id || 'Artis'
  return {
    id: id || label,
    name: label,
    thumbnail: youtubeFallbackUrl(LAST_RESORT_IDS[0]),
    verified: false,
    topTracks: FALLBACK_TRACKS,
    albums: [],
  }
}

/** Beranda tetap terisi bila pembuatan sesi atau pencarian upstream gagal. */
function fallbackHome(): HomeResponse {
  return {
    sections: HOME_PRESETS.map((preset) => ({
      id: preset.id,
      title: preset.title,
      subtitle: preset.subtitle,
      tracks: FALLBACK_TRACKS,
    })),
  }
}

/** Kategori yang memang ambient/instrumental boleh menyimpan kata instrumental. */
const AMBIENT_CATEGORY_IDS = new Set(['lofi-belajar', 'tidur-sleep', 'instrumental'])
const AMBIENT_ALLOWED = new Set(['instrumental', 'sped up', 'nightcore', '8d audio', 'slowed', 'reverb'])
const NON_SONG_MARKERS = [
  '1 hour', '2 hours', '3 hours', '10 hours', '24 hours', 'full album', 'nonstop', 'megamix',
  'playlist mix', 'compilation', 'compilasi', 'kumpulan lagu', 'reaction', 'reaksi', 'tutorial',
  'how to', 'podcast', 'interview', 'wawancara', 'vlog', 'review', 'unboxing', 'shorts',
  'behind the scenes', 'karaoke', 'minus one', 'sped up', 'nightcore', '8d audio', 'slowed', 'reverb',
]

function isNonSongTrack(track: ApiTrack, def: BrowseCategoryDefinition): boolean {
  const text = normalizeText(`${track.title} ${track.artist} ${track.artists.join(' ')}`)
  if (!text) return true
  for (const marker of NON_SONG_MARKERS) {
    if (!text.includes(normalizeText(marker))) continue
    if (AMBIENT_CATEGORY_IDS.has(def.id) && AMBIENT_ALLOWED.has(marker)) continue
    return true
  }
  if (normalizeText(track.artist) === 'soniv') return true
  return /(^|\s)#shorts\b|\bfull\s*album\b|\(\s*现场\s*\)/i.test(`${track.title} ${track.artist}`)
}

const CATEGORY_MAX_PER_ARTIST = 2

/** Huruf kecil, tanpa diakritik, hanya alfanumerik dan spasi. */
function categoryNormalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const TITLE_NOISE_TAG = /\b(official|audio|video|lyric|lyrics|visuali[sz]er|hd|4k|8k|live|remaster(?:ed)?|version|explicit|clean|mv|m\/v|performance|session|sped up|slowed|reverb|nightcore)\b/i

/** Buang tag versi di kurung dan suffix " - Official Audio" agar versi sama menyatu. */
function stripTitleNoise(title: string): string {
  return title
    .replace(/[\(\[\{][^\)\]\}]*[\)\]\}]/g, (tag) => (TITLE_NOISE_TAG.test(tag) ? ' ' : tag))
    .replace(/\s*[-–—]\s*(?:official|audio|video|lyrics?|visuali[sz]er|hd|4k|live|remaster(?:ed)?)\b.*$/i, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Buang awalan "Artis - " dari judul sebelum dinormalisasi. */
function stripArtistPrefix(title: string, artist: string): string {
  const wanted = categoryNormalize(artist)
  if (!wanted) return title
  const parts = title.split(/\s*[-–—:|]\s*/)
  if (parts.length > 1 && categoryNormalize(parts[0]) === wanted) {
    return parts.slice(1).join(' - ')
  }
  return title
}

function categoryTrackVideoKey(track: ApiTrack): string {
  return track.videoId || track.id || ''
}

/** Kunci judul+artis yang stabil untuk mendeteksi versi dengan durasi berbeda. */
function categoryTrackPairKey(track: ApiTrack): string {
  const rawArtist = track.artist || track.artists[0] || ''
  const title = categoryNormalize(stripTitleNoise(stripArtistPrefix(track.title, rawArtist)))
  if (!title) return ''
  return `${categoryNormalize(rawArtist)}::${title}`
}

/** Artis utama; nama fitur tidak ikut membatasi kuota artis. */
function categoryArtistKey(track: ApiTrack): string {
  const raw = track.artists[0] || track.artist || ''
  const primary = raw.split(/\s*(?:,|&|\bfeat\.?\b|\bft\.?\b|\bx\b)\s*/i)[0] ?? raw
  return categoryNormalize(primary)
}

/** Kunci pengumpulan awal; dedupe final memakai videoId DAN pasangan judul+artis. */
function categoryTrackKey(track: ApiTrack): string {
  return categoryTrackVideoKey(track) || categoryTrackPairKey(track)
}

/** Buang judul yang sama meski videoId atau durasinya berbeda. */
export function dedupeCategoryTracks(tracks: ApiTrack[]): ApiTrack[] {
  const seenVideo = new Set<string>()
  const seenPair = new Set<string>()
  const result: ApiTrack[] = []
  for (const track of tracks) {
    const videoKey = categoryTrackVideoKey(track)
    const pairKey = categoryTrackPairKey(track)
    if ((videoKey && seenVideo.has(videoKey)) || (pairKey && seenPair.has(pairKey))) continue
    if (videoKey) seenVideo.add(videoKey)
    if (pairKey) seenPair.add(pairKey)
    result.push(track)
  }
  return result
}

/** Key cache eksplisit per kategori agar snapshot tidak pernah tercampur. */
export function categorySnapshotCacheKey(def: BrowseCategoryDefinition): string {
  return def.id
}

/** Kanal resmi, bobot sumber, dan kecocokan kata kunci genre menaikkan skor. */
function categoryTrackScore(track: ApiTrack, def: BrowseCategoryDefinition, weight = 0): number {
  const channel = normalizeText(`${track.artist} ${track.artists.join(' ')}`)
  let score = weight * 3
  if (/topic|vevo|official|records|label|music|channel/.test(channel)) score += 14
  const genre = normalizeText(`${def.title} ${def.coverQuery} ${def.seedQueries.join(' ')}`)
  score += Math.round(tokenOverlap(genre, normalizeText(`${track.artist} ${track.title}`)) * 30)
  return score
}

const GENRE_STOPWORDS = new Set([
  'official', 'audio', 'music', 'song', 'songs', 'lagu', 'hits', 'terbaru', 'track', 'version',
  'feat', 'live', 'remix', 'cover', 'instrumental', 'edit', 'mix', 'video', 'new', 'the', 'of',
  'and', 'to', 'in', 'for', 'my', 'with', 'from', 'part', 'radio', 'best', 'top', 'chart',
  'charts', 'tangga', 'populer', 'group', 'boy', 'girl', 'title', 'release', 'rilis',
])

/** Kata kunci genre = judul + kueri + artis jangkar, tanpa kata umum. */
function genreTokenSet(def: BrowseCategoryDefinition): Set<string> {
  const source = `${def.title} ${def.coverQuery} ${def.seedQueries.join(' ')} ${genreArtistsFor(def.id).join(' ')}`
  return new Set(normalizeText(source).split(' ').filter((token) => token.length > 1 && !GENRE_STOPWORDS.has(token)))
}

function hasGenreOverlap(track: ApiTrack, tokens: Set<string>): boolean {
  const text = normalizeText(`${track.title} ${track.artist} ${track.artists.join(' ')}`)
  return text.split(' ').some((token) => tokens.has(token))
}

export interface CategoryCandidate {
  track: ApiTrack
  weight: number
}

/**
 * Susun snapshot: lagu relevan lebih dulu, lalu hasil lain dari kueri
 * resmi/kurasi genre yang sama sebagai pengisi. Durasi yang tidak tersedia
 * dianggap valid, dan dedupe judul+artis serta batas dua lagu per artis
 * menjaga daftar tetap beragam.
 */
export function finalizeCategoryTracks(candidates: CategoryCandidate[], def: BrowseCategoryDefinition): ApiTrack[] {
  const tokens = genreTokenSet(def)
  const anchors = new Set(genreArtistsFor(def.id).map((artist) => normalizeText(artist)).filter(Boolean))
  const strong: CategoryCandidate[] = []
  const soft: CategoryCandidate[] = []

  for (const candidate of candidates) {
    const { track } = candidate
    if (isNonSongTrack(track, def)) continue
    if (track.duration > 0
      && (track.duration < def.durationRange.min || track.duration > def.durationRange.max)) continue
    const text = normalizeText(`${track.title} ${track.artist} ${track.artists.join(' ')}`)
    const anchored = [...anchors].some((artist) => artist && text.includes(artist))
    if (hasGenreOverlap(track, tokens) || anchored) strong.push(candidate)
    else soft.push(candidate)
  }

  const byScore = (left: CategoryCandidate, right: CategoryCandidate) => categoryTrackScore(right.track, def, right.weight)
    - categoryTrackScore(left.track, def, left.weight)
  strong.sort(byScore)
  soft.sort(byScore)

  const seenVideo = new Set<string>()
  const seenPair = new Set<string>()
  const perArtist = new Map<string, number>()
  const tracks: ApiTrack[] = []

  const push = (candidate: CategoryCandidate) => {
    if (tracks.length >= CATEGORY_MAX_TRACKS) return
    const { track } = candidate
    const videoKey = categoryTrackVideoKey(track)
    const pairKey = categoryTrackPairKey(track)
    if ((videoKey && seenVideo.has(videoKey)) || (pairKey && seenPair.has(pairKey))) return
    const artistKey = categoryArtistKey(track)
    if (artistKey && (perArtist.get(artistKey) ?? 0) >= CATEGORY_MAX_PER_ARTIST) return
    if (videoKey) seenVideo.add(videoKey)
    if (pairKey) seenPair.add(pairKey)
    if (artistKey) perArtist.set(artistKey, (perArtist.get(artistKey) ?? 0) + 1)
    tracks.push(track)
  }

  for (const candidate of strong) push(candidate)
  // Isi hingga dua halaman penuh bila hasil relevan belum cukup.
  const target = Math.min(CATEGORY_MAX_TRACKS, Math.max(CATEGORY_PAGE_SIZE * 2, tracks.length))
  for (const candidate of soft) {
    if (tracks.length >= target) break
    push(candidate)
  }
  return tracks
}

async function searchCategorySource(source: CategorySource): Promise<CategoryCandidate[]> {
  // `search()` sudah memakai withUpstreamLimit. Membungkusnya lagi di sini
  // membuat semafor yang sama saling menunggu (nested acquire) hingga seluruh
  // gelombang timeout dan kategori jatuh ke fallback.
  const result = await withTimeout(search(source.query, 'songs'), CATEGORY_QUERY_TIMEOUT_MS)
  if (!result) return []
  return result.songs.map((track) => ({ track, weight: source.weight }))
}

/**
 * Bangun snapshot satu kategori secara lazy: sumber dijalankan per gelombang
 * dengan batas konkurensi dan anggaran waktu, lalu hasilnya di-cache penuh.
 */
async function buildCategoryTracks(def: BrowseCategoryDefinition): Promise<CategorySnapshot> {
  const sources = categorySourcesFor(def)
  const collected = new Map<string, CategoryCandidate>()
  const add = (candidate: CategoryCandidate) => {
    const key = categoryTrackKey(candidate.track)
    const existing = collected.get(key)
    if (!existing || existing.weight < candidate.weight) collected.set(key, candidate)
  }

  const startedAt = Date.now()
  for (let index = 0; index < sources.length; index += UPSTREAM_CONCURRENCY) {
    if (Date.now() - startedAt > CATEGORY_BUILD_BUDGET_MS) break
    const wave = sources.slice(index, index + UPSTREAM_CONCURRENCY)
    const results = await Promise.allSettled(wave.map((source) => searchCategorySource(source)))
    for (const result of results) {
      if (result.status === 'fulfilled') result.value.forEach(add)
    }
    if (collected.size >= CATEGORY_MAX_TRACKS * 2) break
  }

  let tracks = finalizeCategoryTracks([...collected.values()], def)
  if (!tracks.length) tracks = dedupeCategoryTracks(FALLBACK_TRACKS)

  const expiresAt = Date.now() + CATEGORY_TTL
  const value: CategorySnapshot = { id: def.id, title: def.title, color: def.color, tracks, expiresAt }
  categoryCache.set(categorySnapshotCacheKey(def), { expiresAt, value })
  return value
}

function categoryTracks(def: BrowseCategoryDefinition): Promise<CategorySnapshot> {
  const key = categorySnapshotCacheKey(def)
  const cached = categoryCache.get(key)
  if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.value)
  const pending = categoryPending.get(key)
  if (pending) return pending
  const task = buildCategoryTracks(def).finally(() => categoryPending.delete(key))
  categoryPending.set(key, task)
  return task
}

function clampCategoryPageSize(limit: number): number {
  if (!Number.isFinite(limit) || limit <= 0) return CATEGORY_PAGE_SIZE
  return Math.min(CATEGORY_MAX_PAGE_SIZE, Math.max(1, Math.floor(limit)))
}

/** Hanya memotong snapshot yang sudah jadi agar cursor antarhalaman stabil. */
export function paginateCategorySnapshot(
  snapshot: CategorySnapshot,
  page: number,
  limit: number,
): CategoryTracksResponse {
  const size = clampCategoryPageSize(limit)
  const safePage = Number.isFinite(page) ? Math.max(1, Math.floor(page)) : 1
  const start = (safePage - 1) * size
  const tracks = snapshot.tracks.slice(start, start + size)
  const totalLoaded = Math.min(snapshot.tracks.length, start + tracks.length)
  const hasMore = totalLoaded < snapshot.tracks.length
  return {
    id: snapshot.id,
    title: snapshot.title,
    color: snapshot.color,
    tracks,
    expiresAt: snapshot.expiresAt,
    totalTracks: snapshot.tracks.length,
    totalLoaded,
    hasMore,
    nextCursor: hasMore ? String(safePage + 1) : null,
    page: safePage,
    limit: size,
  }
}

const HOME_PRESETS: Array<Omit<HomeSection, 'tracks'> & { query: string }> = [
  {
    id: 'rekomendasi',
    title: 'Rekomendasi Hari Ini',
    subtitle: 'Pilihan yang pas untuk menemani harimu',
    query: 'rekomendasi lagu indonesia populer',
  },
  {
    id: 'pop-indonesia',
    title: 'Pop Indonesia',
    subtitle: 'Lagu yang paling sering diputar',
    query: 'pop indonesia hits',
  },
  {
    id: 'indie-santai',
    title: 'Indie & Santai',
    subtitle: 'Nuansa ringan untuk jeda panjang',
    query: 'indie indonesia santai',
  },
  {
    id: 'radio-populer',
    title: 'Radio Populer',
    subtitle: 'Siaran dengan lagu paling dikenal',
    query: 'radio populer indonesia',
  },
]

const FALLBACK_TRACKS: ApiTrack[] = [
  {
    id: 'lB8ASupNtlw',
    title: 'everything u are',
    artist: 'Hindia',
    artists: ['Hindia'],
    duration: 237,
    thumbnail: coverFor('lB8ASupNtlw'),
  },
  {
    id: 'Zq1Jg0H5fzc',
    title: 'everything u are',
    artist: 'Hindia',
    artists: ['Hindia'],
    duration: 233,
    thumbnail: coverFor('Zq1Jg0H5fzc'),
  },
  {
    id: 'pNNnrE_RSdE',
    title: 'Hindia - everything u are',
    artist: 'Hindia',
    artists: ['Hindia'],
    duration: 247,
    thumbnail: coverFor('pNNnrE_RSdE'),
  },
]

async function findArtistId(name: string): Promise<string> {
  const result = await search(name, 'artists')
  return result.artists[0]?.id ?? ''
}

function belongsToArtist(track: ApiTrack, name: string, id: string): boolean {
  if (id && track.channelId === id) return true
  const wanted = normalizeText(name)
  if (!wanted) return false
  return [track.artist, ...track.artists]
    .map((value) => normalizeText(value))
    .some((value) => value === wanted || value.includes(wanted) || wanted.includes(value))
}

async function albumBelongsToArtist(client: Innertube, albumId: string, name: string, artistId: string): Promise<boolean> {
  try {
    const album = await client.music.getAlbum(albumId) as unknown as LooseItem
    const rows = [
      ...((album.contents ?? []) as LooseItem[]),
      ...((album.sections ?? []) as LooseItem[]).flatMap((section) => (section.contents ?? []) as LooseItem[]),
    ]
    for (const row of rows) {
      const track = trackFromItem(row)
      if (track && belongsToArtist(track, name, artistId)) return true
    }
    const header = album.header as LooseItem
    for (const artist of (header?.artists ?? []) as LooseItem[]) {
      const entry: ApiTrack = {
        id: '',
        title: '',
        artist: asText(artist.name),
        artists: [asText(artist.name)],
        duration: 0,
        thumbnail: '',
        channelId: asText(artist.channel_id),
      }
      if (belongsToArtist(entry, name, artistId)) return true
    }
  } catch {
    // Album yang tidak dapat dibaca tidak ditampilkan di diskografi artis.
  }
  return false
}

async function buildArtist(id: string, fallbackName = ''): Promise<ApiArtistDetail> {
  const client = await getClient()
  let artistId = id
  if (!/^UC[A-Za-z0-9_-]{20,}$/.test(artistId) && fallbackName) {
    artistId = await findArtistId(fallbackName)
  }
  if (!artistId) throw new Error('Artis tidak ditemukan')

  const artist = await client.music.getArtist(artistId) as unknown as LooseItem
  const header = artist.header as LooseItem
  const microformat = artist.page?.microformat as LooseItem
  const title = asText(header?.title) || asText(microformat?.title) || fallbackName || 'Artis'
  const microDescription = asText(microformat?.description)
  const audience = splitSubtitle(microDescription).find((part) => /audience|pendengar/i.test(part))
    || splitSubtitle(microDescription)[1]
  const thumbnails = (header?.thumbnail?.contents ?? microformat?.thumbnail ?? []) as LooseItem[]
  const square = artistImage(thumbnails.find((item) => /h544|s544/.test(asText(item.url)))?.url
    ?? thumbnails.at(-1)?.url)
  const banner = asText(thumbnails[0]?.url) || square

  const sections = (artist.sections ?? []) as LooseItem[]
  const topTracks: ApiTrack[] = []
  const sectionSongItems: LooseItem[] = []
  const albumCandidates: ApiCollection[] = []
  const seenTracks = new Set<string>()
  const seenAlbums = new Set<string>()

  for (const section of sections) {
    const contents = (section.contents ?? []) as LooseItem[]
    for (const item of contents) {
      if (item.type === 'MusicResponsiveListItem') sectionSongItems.push(item)
      if (item.type === 'MusicTwoRowItem' && item.item_type === 'album') {
        const collection = collectionFromItem(item)
        if (collection && !seenAlbums.has(collection.id)) {
          seenAlbums.add(collection.id)
          albumCandidates.push({ ...collection, subtitle: asText(item.subtitle) || undefined })
        }
      }
    }
  }

  const albumChecks = await Promise.allSettled(
    albumCandidates.slice(0, 18).map(async (album) => (
      await albumBelongsToArtist(client, album.id, title, artistId) ? album : null
    )),
  )
  const albums = albumChecks
    .filter((result): result is PromiseFulfilledResult<ApiCollection | null> => result.status === 'fulfilled')
    .map((result) => result.value)
    .filter((album): album is ApiCollection => Boolean(album))
    .slice(0, 12)

  let songItems = sectionSongItems
  try {
    const allSongs = await artist.getAllSongs() as unknown as LooseItem
    if (allSongs?.contents?.length) songItems = allSongs.contents as LooseItem[]
  } catch {
    // Katalog lengkap tidak tersedia; daftar dari seksi artis tetap dipakai.
  }

  for (const item of songItems) {
    if (topTracks.length >= 10) break
    const track = trackFromItem(item)
    if (!track || seenTracks.has(track.id) || !belongsToArtist(track, title, artistId)) continue
    const album = asText(item.flex_columns?.[3]?.title)
    if (!track.album && album && !/\bplays?\b/i.test(album)) track.album = album
    seenTracks.add(track.id)
    topTracks.push(track)
  }

  if (!topTracks.length) {
    const result = await search(`${title} lagu populer`, 'songs')
    topTracks.push(...result.songs
      .filter((track) => belongsToArtist(track, title, artistId))
      .slice(0, 10))
  }

  return {
    id: artistId,
    name: title,
    thumbnail: square,
    audience,
    banner,
    bio: asText(header?.description) || undefined,
    verified: Boolean(header),
    topTracks: topTracks.slice(0, 10),
    albums: albums.slice(0, 12),
  }
}

async function artistById(id: string, name: string): Promise<ApiArtistDetail> {
  const key = id || `name:${name.toLowerCase()}`
  const cached = artistCache.get(key)
  if (cached && cached.expiresAt > Date.now()) return cached.value
  const value = await buildArtist(id, name)
  artistCache.set(key, { expiresAt: Date.now() + HOME_TTL, value })
  if (artistCache.size > 40) {
    const oldest = artistCache.keys().next().value
    if (oldest) artistCache.delete(oldest)
  }
  return value
}

async function buildHome(): Promise<HomeResponse> {
  const client = await getClient()
  const results = await Promise.allSettled(
    HOME_PRESETS.map(async (preset) => {
      const result = await client.music.search(preset.query, { type: 'song' }) as unknown as LooseItem
      return dedupeTracks(
        collectItems(result)
          .map(trackFromItem)
          .filter((track): track is ApiTrack => Boolean(track)),
      ).slice(0, 12)
    }),
  )

  return {
    sections: HOME_PRESETS.map((preset, index) => {
      const settled = results[index]
      const tracks = settled?.status === 'fulfilled' && settled.value.length
        ? settled.value
        : FALLBACK_TRACKS
      return {
        id: preset.id,
        title: preset.title,
        subtitle: preset.subtitle,
        tracks,
      }
    }),
  }
}

async function home(): Promise<HomeResponse> {
  if (homeCacheEntry && homeCacheEntry.expiresAt > Date.now()) return homeCacheEntry.value
  const value = await buildHome()
  homeCacheEntry = { expiresAt: Date.now() + HOME_TTL, value }
  return value
}

function pickFormat(formats: LooseItem[], quality: AudioQuality): LooseItem {
  const audio = formats.filter(
    (format) => format.has_audio && !format.has_video && /^audio\//.test(String(format.mime_type ?? '')),
  )
  if (!audio.length) throw new Error('Format audio tidak tersedia')

  if (quality === 'standard') {
    const exact = audio.find((format) => format.itag === 140)
    if (exact) return exact
    const mp4 = audio
      .filter((format) => /audio\/mp4/.test(String(format.mime_type)) && Number(format.bitrate || 0) <= 160_000)
      .sort((a, b) => Number(b.bitrate || 0) - Number(a.bitrate || 0))
    if (mp4.length) return mp4[0]
    const compact = audio.filter((format) => Number(format.bitrate || 0) <= 160_000)
      .sort((a, b) => Number(b.bitrate || 0) - Number(a.bitrate || 0))
    return compact[0] ?? audio[0]
  }

  const exactSaver = audio.find((format) => Number(format.itag) === 139)
  if (exactSaver) return exactSaver
  const saver = audio.filter((format) => Number(format.itag) === 249)
  if (saver.length) {
    return saver.sort((a, b) => Number(a.bitrate || 0) - Number(b.bitrate || 0))[0]
  }
  return audio
    .filter((format) => Number(format.bitrate || 0) >= 32_000)
    .sort((a, b) => Number(a.bitrate || 0) - Number(b.bitrate || 0))[0] ?? audio[0]
}

async function resolveStream(id: string, quality: AudioQuality, force = false, preferRelay = false): Promise<ResolvedStream> {
  const key = `${id}:${quality}`
  const cached = resolvedStreamCache.get(key)
  // URL yang sudah ditandai rusak di ekor tidak boleh dipakai lagi meski masih
  // tersimpan; paksa pemilihan kandidat sehat/relay.
  const cachedUsable = cached && cached.expiresAt > Date.now()
    && !(preferRelay && isTailBroken(id, quality, cached.url))
  if (!force && cachedUsable && cached) return cached

  // URL bertanda tangan cepat basi setelah dipakai beberapa rentang. Sesi baru
  // diperlukan supaya metadata benar-benar memuat URL yang segar.
  if (force) innertubeSingleton.clientPromise = null

  let fallback: ResolvedStream | null = null
  const accept = (candidate: ResolvedStream): boolean => {
    // URL yang sudah terbukti gagal di ekor tidak dipilih lagi selama TTL probe.
    if (isTailBroken(id, quality, candidate.url)) {
      fallback = candidate
      return false
    }
    resolvedStreamCache.set(key, candidate)
    scheduleTailProbe(id, quality, candidate.url, candidate.estimatedBytes, candidate.upstreamHeaders, candidate.source)
    return true
  }

  // Retry eksplisit atau URL sebelumnya rusak: coba relay sehat lebih dulu.
  if (preferRelay) {
    const relay = await resolveRelayStream(id, quality)
    if (relay && accept(relay)) return relay
  }

  // VISIONOS lolos dari batas 60 detik pada sebagian video. Dicoba lebih dulu
  // supaya tidak perlu relay bila URL direct memang sehat.
  const vision = await resolveVisionStream(id, quality)
  if (vision && accept(vision)) return vision

  let lastError: unknown
  const clients: Types.InnerTubeClient[] = ['VISIONOS', 'ANDROID_VR', 'ANDROID', 'IOS', 'YTMUSIC', 'WEB']
  for (const name of clients) {
    try {
      const client = await getClient()
      const info = await client.getBasicInfo(id, { client: name })
      const formats = (info.streaming_data?.adaptive_formats ?? []) as unknown as LooseItem[]
      const format = pickFormat(formats, quality)
      let url = asText(format.url)
      if (!url) {
        const cipher = asText(format.signature_cipher || format.cipher)
        if (!cipher) continue
        try {
          url = await format.decipher(client.session.player)
        } catch {
          // Evaluator JavaScript tidak tersedia pada runtime serverless.
          continue
        }
      }
      if (!url) continue

      const bitrate = Number(format.bitrate || 0)
      const durationMs = Number(format.approx_duration_ms || 0)
      const estimatedBytes = Number(format.content_length || 0)
        || Math.round((bitrate / 8) * (durationMs / 1000))
      const metadata: ResolvedStream = {
        url,
        quality,
        codec: /opus/i.test(String(format.mime_type)) ? 'Opus' : 'AAC',
        mimeType: String(format.mime_type).split(';')[0] || 'audio/mp4',
        bitrate,
        estimatedBytes,
        itag: Number(format.itag || 0),
        expiresAt: Date.now() + DIRECT_URL_TTL,
        source: 'googlevideo',
      }
      // Cache dulu agar first-byte cepat; probe ekor berjalan di latar dan
      // request berikutnya otomatis memilih relay bila URL ini rusak di ekor.
      if (accept(metadata)) return metadata
    } catch (error) {
      lastError = error
    }
  }
  // Sesi bisa kehilangan player setelah banyak permintaan. Coba sekali lagi
  // dengan sesi baru sebelum menyerah.
  if (innertubeSingleton.clientPromise) {
    innertubeSingleton.clientPromise = null
    for (const name of clients) {
      try {
        const client = await getClient()
        const info = await client.getBasicInfo(id, { client: name })
        const formats = (info.streaming_data?.adaptive_formats ?? []) as unknown as LooseItem[]
        const format = pickFormat(formats, quality)
        let url = asText(format.url)
        if (!url) {
          const cipher = asText(format.signature_cipher || format.cipher)
          if (!cipher) continue
          try {
            url = await format.decipher(client.session.player)
          } catch {
            continue
          }
        }
        if (!url) continue
        const bitrate = Number(format.bitrate || 0)
        const durationMs = Number(format.approx_duration_ms || 0)
        const estimatedBytes = Number(format.content_length || 0)
          || Math.round((bitrate / 8) * (durationMs / 1000))
        const metadata: ResolvedStream = {
          url,
          quality,
          codec: /opus/i.test(String(format.mime_type)) ? 'Opus' : 'AAC',
          mimeType: String(format.mime_type).split(';')[0] || 'audio/mp4',
          bitrate,
          estimatedBytes,
          itag: Number(format.itag || 0),
          expiresAt: Date.now() + DIRECT_URL_TTL,
          source: 'googlevideo',
        }
        if (accept(metadata)) return metadata
      } catch (error) {
        lastError = error
      }
    }
  }
  const relay = await resolveRelayStream(id, quality)
  if (relay && accept(relay)) return relay
  if (fallback) {
    // Semua kandidat bertanda rusak: tetap layani URL terakhir agar audio tidak
    // hilang total. Probe berikutnya akan mencoba jalur sehat lagi.
    resolvedStreamCache.set(key, fallback)
    return fallback
  }
  throw lastError instanceof Error ? lastError : new Error('Audio tidak tersedia')
}

function sendJson(res: ServerResponse, status: number, value: unknown): void {
  if (res.writableEnded || res.headersSent) return
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  if (!res.hasHeader('Cache-Control')) res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(value))
}

function errorCode(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code
    if (typeof code === 'string' && code) return code
  }
  return fallback
}

/** Balasan gagal selalu berbentuk { error, code } agar klien tidak menerima 500 mentah. */
function sendApiError(
  res: ServerResponse,
  status: number,
  error: unknown,
  fallbackMessage: string,
  fallbackCode: string,
): void {
  const message = error instanceof Error && error.message ? error.message : fallbackMessage
  sendJson(res, status, { error: message, code: errorCode(error, fallbackCode) })
}

/** Ruang sambung perangkat disimpan di memori proses, bukan di penyimpanan permanen. */
const connectSessions = new Map<string, ConnectSession>()

/**
 * Registry perangkat QR-only. Ponsel yang memindai QR hanya memegang token
 * pairing; token perangkat baru diterbitkan setelah desktop menekan Izinkan.
 */
type PendingConnectDevice = ConnectDevice & { code: string; status: 'pending' | 'denied' }
type ApprovedConnectDevice = ConnectDevice & { code: string; token: string }

const connectPendingDevices = new Map<string, PendingConnectDevice>()
const connectApprovedDevices = new Map<string, ApprovedConnectDevice>()
/** Token perangkat -> id perangkat, agar pencabutan tidak perlu memindai semua entri. */
const connectDeviceTokens = new Map<string, string>()
/** Permintaan izin yang tidak dijawab desktop tidak boleh menumpuk selamanya. */
const CONNECT_PENDING_TTL = 15 * 60 * 1000

/**
 * Batas percobaan kode sambung per IP: sepuluh kegagalan per menit.
 * Penghitung hanya di memori dan tidak menyimpan identitas pengguna.
 */
const CONNECT_RATE_WINDOW_MS = 60_000
const CONNECT_RATE_MAX_FAILURES = 10
const connectFailures = new Map<string, { count: number; resetAt: number }>()

function headerText(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0]?.trim() ?? ''
  return typeof value === 'string' ? value.trim() : ''
}

function hasForwardedClientHeaders(req: IncomingMessage): boolean {
  return Boolean(
    headerText(req.headers['cf-connecting-ip'])
    || headerText(req.headers['cf-ray'])
    || headerText(req.headers['cf-visitor'])
    || headerText(req.headers['x-forwarded-for'])
    || headerText(req.headers['x-real-ip'])
    || headerText(req.headers['forwarded'])
    || headerText(req.headers['true-client-ip']),
  )
}

function isLoopbackSocketAddress(address: string | undefined): boolean {
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1'
}

function hostHeaderHostname(req: IncomingMessage): string {
  const host = headerText(req.headers.host)
  if (!host) return ''
  try {
    return new URL(`http://${host}`).hostname.toLowerCase().replace(/^\[|\]$/g, '')
  } catch {
    return host.toLowerCase().replace(/^\[|\]$/g, '').replace(/:\d+$/, '')
  }
}

function connectClientKey(req: IncomingMessage): string {
  const socket = req.socket.remoteAddress ?? ''
  const cf = headerText(req.headers['cf-connecting-ip'])
  // Hanya percaya cf-connecting-ip bila request benar-benar datang lewat
  // reverse proxy lokal (socket loopback). Perangkat LAN tidak boleh bisa
  // memalsukan header ini untuk menghindari rate limit.
  if (isLoopbackSocketAddress(socket) && cf) return cf.replace(/^::ffff:/, '')
  return (socket || 'unknown').replace(/^::ffff:/, '')
}

function isLoopbackClient(req: IncomingMessage): boolean {
  const host = hostHeaderHostname(req)
  const loopbackHost = host === '' || host === '127.0.0.1' || host === 'localhost' || host === '::1'
  return isLoopbackSocketAddress(req.socket.remoteAddress)
    && !hasForwardedClientHeaders(req)
    && loopbackHost
}

function connectRateStatus(req: IncomingMessage): { limited: boolean; retryAfter: number } {
  const key = connectClientKey(req)
  const now = Date.now()
  const entry = connectFailures.get(key)
  if (!entry || entry.resetAt <= now) {
    if (entry) connectFailures.delete(key)
    return { limited: false, retryAfter: 0 }
  }
  if (entry.count < CONNECT_RATE_MAX_FAILURES) return { limited: false, retryAfter: 0 }
  return { limited: true, retryAfter: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) }
}

function recordConnectFailure(req: IncomingMessage): void {
  // Desktop loopback sudah tepercaya; jangan sampai polling panel menghabiskan
  // kuota percobaan yang ditujukan untuk ponsel di LAN.
  if (isLoopbackClient(req)) return
  const key = connectClientKey(req)
  const now = Date.now()
  if (connectFailures.size > 500) {
    for (const [entryKey, entry] of connectFailures) {
      if (entry.resetAt <= now) connectFailures.delete(entryKey)
    }
  }
  const entry = connectFailures.get(key)
  if (!entry || entry.resetAt <= now) {
    connectFailures.set(key, { count: 1, resetAt: now + CONNECT_RATE_WINDOW_MS })
    return
  }
  entry.count += 1
}

function cleanConnectSessions(): void {
  const now = Date.now()
  for (const [code, session] of connectSessions) {
    if (session.updatedAt + CONNECT_TTL <= now) connectSessions.delete(code)
  }
}

function cleanConnectDevices(): void {
  const now = Date.now()
  for (const [deviceId, entry] of connectPendingDevices) {
    if (now - (entry.requestedAt ?? now) > CONNECT_PENDING_TTL) connectPendingDevices.delete(deviceId)
  }
  for (const [token, deviceId] of connectDeviceTokens) {
    if (!connectApprovedDevices.has(deviceId)) connectDeviceTokens.delete(token)
  }
}

/** Token perangkat hanya sah bila desktop sudah menyetujui perangkat tersebut. */
export function isValidDeviceAccessToken(token: string): boolean {
  const clean = token.trim()
  if (!clean) return false
  const deviceId = connectDeviceTokens.get(clean)
  if (!deviceId) return false
  const device = connectApprovedDevices.get(deviceId)
  if (!device) {
    connectDeviceTokens.delete(clean)
    return false
  }
  device.lastSeenAt = Date.now()
  return true
}

function publicConnectDevice(device: ConnectDevice): ConnectDevice {
  return {
    id: device.id,
    name: device.name,
    ip: device.ip,
    requestedAt: device.requestedAt,
    approvedAt: device.approvedAt,
    lastSeenAt: device.lastSeenAt,
  }
}

function pendingReceiversFor(code: string): ConnectDevice[] {
  return [...connectPendingDevices.values()]
    .filter((device) => device.code === code && device.status === 'pending')
    .map(publicConnectDevice)
}

function approvedReceiversFor(code: string): ConnectDevice[] {
  return [...connectApprovedDevices.values()]
    .filter((device) => device.code === code)
    .map(publicConnectDevice)
}

function allocateConnectCode(): string {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const code = String(100000 + Math.floor(Math.random() * 900000))
    if (!connectSessions.has(code)) return code
  }
  return String(Date.now()).slice(-6)
}

function connectUrl(code: string): string {
  return `/connect?code=${code}`
}

function textField(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.slice(0, 300) : fallback
}

function numberField(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : fallback
}

function connectTrack(value: unknown): ConnectSessionTrack | null {
  if (!value || typeof value !== 'object') return null
  const item = value as LooseItem
  const id = textField(item.id)
  const videoId = textField(item.videoId)
  if (!id && !videoId) return null
  return {
    id,
    videoId,
    title: textField(item.title, 'Lagu tanpa judul'),
    artist: textField(item.artist, 'Artis'),
    coverUrl: textField(item.coverUrl),
    duration: numberField(item.duration),
  }
}

/** Antrean remote dibatasi agar payload sesi tetap ringan. */
const CONNECT_QUEUE_LIMIT = 100

function connectQueue(value: unknown): ConnectSessionTrack[] | undefined {
  if (!Array.isArray(value)) return undefined
  return value
    .map(connectTrack)
    .filter((item): item is ConnectSessionTrack => Boolean(item))
    .slice(0, CONNECT_QUEUE_LIMIT)
}

function connectPlaylist(value: unknown): ConnectSessionPlaylist | null {
  if (!value || typeof value !== 'object') return null
  const item = value as LooseItem
  const id = textField(item.id)
  if (!id) return null
  return {
    id,
    name: textField(item.name, 'Playlist'),
    coverUrl: textField(item.coverUrl),
    trackCount: Math.max(0, Math.round(numberField(item.trackCount))),
  }
}

function connectPlaylists(value: unknown): ConnectSessionPlaylist[] | undefined {
  if (!Array.isArray(value)) return undefined
  return value
    .map(connectPlaylist)
    .filter((item): item is ConnectSessionPlaylist => Boolean(item))
    .slice(0, 40)
}

function isConnectRepeat(value: unknown): value is ConnectRepeatMode {
  return value === 'off' || value === 'all' || value === 'one'
}

/** Impor Spotify dari ponsel dibatasi agar body sesi tetap di bawah 64 KB. */
const CONNECT_SPOTIFY_TRACK_LIMIT = 300

function connectSpotifyImport(value: unknown): ConnectSpotifyImport | null {
  if (!value || typeof value !== 'object') return null
  const item = value as LooseItem
  const rawUrl = typeof item.url === 'string' ? item.url.trim().slice(0, 500) : ''
  const id = textField(item.id)
  const name = textField(item.name)
  // Cukup tautan (desktop mengunduh detail) atau id+nama + daftar lagu kecil.
  if (!rawUrl && (!id || !name)) return null
  const tracks = Array.isArray(item.tracks) ? item.tracks : []
  const parsedTracks = tracks
    .map((track) => {
      if (!track || typeof track !== 'object') return null
      const row = track as LooseItem
      const title = textField(row.title)
      if (!title) return null
      return {
        title,
        artist: textField(row.artist, 'Artis'),
        durationMs: numberField(row.durationMs),
        coverUrl: textField(row.coverUrl),
      }
    })
    .filter((track): track is NonNullable<ConnectSpotifyImport['tracks']>[number] => Boolean(track))
    .slice(0, CONNECT_SPOTIFY_TRACK_LIMIT)
  return {
    id: id || undefined,
    name: name || undefined,
    coverUrl: textField(item.coverUrl) || undefined,
    description: typeof item.description === 'string' ? item.description.slice(0, 1000) : undefined,
    url: rawUrl || undefined,
    tracks: parsedTracks.length ? parsedTracks : undefined,
  }
}

async function readConnectBody(req: IncomingMessage): Promise<LooseItem> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.length
    if (size > 64 * 1024) throw new Error('Permintaan terlalu besar')
    chunks.push(buffer)
  }
  if (!chunks.length) return {}
  const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Format permintaan tidak dikenali')
  return parsed as LooseItem
}

function isConnectOutput(value: unknown): value is ConnectOutputTarget {
  return value === 'host' || value === 'phone'
}

function isConnectCommand(value: unknown): value is ConnectCommandType {
  return typeof value === 'string' && CONNECT_COMMANDS.has(value as ConnectCommandType)
}

function publicConnectSession(session: ConnectSession): ConnectSession {
  return {
    ...session,
    code: session.code,
    updatedAt: session.updatedAt,
    pendingReceivers: pendingReceiversFor(session.code),
    approvedReceivers: approvedReceiversFor(session.code),
  }
}

function isAllowedImageUrl(parsed: URL): boolean {
  return parsed.protocol === 'https:' && !parsed.username && !parsed.password
    && (!parsed.port || parsed.port === '443')
    && ALLOWED_IMAGE_HOSTS.has(parsed.hostname.toLowerCase())
}

function readImageCache(key: string): CachedImage | null {
  const entry = imageCache.get(key)
  if (!entry) return null
  if (entry.expiresAt <= Date.now()) {
    imageCache.delete(key)
    return null
  }
  // LRU: entri yang dipakai dipindah ke akhir Map.
  imageCache.delete(key)
  imageCache.set(key, entry)
  return entry
}

function writeImageCache(key: string, entry: CachedImage): void {
  imageCache.delete(key)
  imageCache.set(key, entry)
  while (imageCache.size > IMAGE_CACHE_MAX) {
    const oldest = imageCache.keys().next().value
    if (!oldest) break
    imageCache.delete(oldest)
  }
}

/**
 * Ambil gambar sekali per URL. Permintaan yang bersamaan memakai satu janji
 * yang sama, sehingga tidak ada unduhan ganda saat 36 kartu dimuat sekaligus.
 */
async function fetchImage(url: string): Promise<CachedImage> {
  const cached = readImageCache(url)
  if (cached) return cached
  const pending = inFlightImages.get(url)
  if (pending) return pending

  const task = (async () => {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; SonivImageProxy/1.0)',
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
      },
      referrerPolicy: 'no-referrer',
      redirect: 'follow',
      signal: AbortSignal.timeout(IMAGE_FETCH_TIMEOUT),
    })
    const finalUrl = new URL(response.url || url)
    const contentType = (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
    if (!response.ok || response.status === 429 || !isAllowedImageUrl(finalUrl)
      || !contentType.startsWith('image/')) {
      await response.body?.cancel()
      throw new Error('Gambar tidak tersedia')
    }
    const body = Buffer.from(await response.arrayBuffer())
    if (!body.length || body.length > 8 * 1024 * 1024) throw new Error('Gambar tidak tersedia')
    const entry: CachedImage = {
      body,
      contentType,
      expiresAt: Date.now() + IMAGE_CACHE_TTL,
    }
    writeImageCache(url, entry)
    return entry
  })().finally(() => inFlightImages.delete(url))

  inFlightImages.set(url, task)
  return task
}

async function imageProxy(res: ServerResponse, url: URL): Promise<void> {
  const raw = url.searchParams.get('url')?.trim() ?? ''
  if (!raw) {
    sendJson(res, 400, { error: 'Parameter url wajib diisi', code: 'INVALID_QUERY' })
    return
  }
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    sendJson(res, 400, { error: 'URL gambar tidak valid', code: 'INVALID_IMAGE_URL' })
    return
  }
  if (!isAllowedImageUrl(parsed)) {
    sendJson(res, 400, { error: 'Host gambar tidak diizinkan', code: 'IMAGE_HOST_NOT_ALLOWED' })
    return
  }
  try {
    const image = await fetchImage(parsed.toString())
    if (res.writableEnded) return
    res.statusCode = 200
    res.setHeader('Content-Type', image.contentType)
    res.setHeader('Content-Length', String(image.body.length))
    res.setHeader('Cache-Control', IMAGE_CACHE_CONTROL)
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('X-Soniv-Image', 'cache')
    res.end(image.body)
  } catch {
    sendJson(res, 502, { error: 'Gambar tidak tersedia', code: 'IMAGE_UPSTREAM_UNAVAILABLE' })
  }
}

function parseByteRange(header: string | undefined, total: number): { start: number; end: number } | null {
  if (!header) return { start: 0, end: total - 1 }
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!match) return null
  let start: number
  let end: number
  if (!match[1]) {
    const suffix = Number(match[2] || 0)
    if (!suffix) return null
    start = Math.max(0, total - suffix)
    end = total - 1
  } else {
    start = Number(match[1])
    end = match[2] ? Number(match[2]) : total - 1
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= total) return null
  return { start, end: Math.min(end, total - 1) }
}

/**
 * googlevideo menerima `bytes=<start>-<end>`, tetapi menolak bentuk open-ended
 * (`bytes=<start>-`) dan suffix (`bytes=-<n>`). Jalur lokal menormalkan header
 * browser memakai `totalSize` metadata sebelum fetch, sehingga hulu selalu
 * menerima batas eksplisit dan browser tetap menerima 206 yang sah.
 */
function normalizeExplicitRange(header: string | undefined, total: number): { header: string; start: number; end: number } {
  const last = Math.max(0, total - 1)
  const raw = typeof header === 'string' ? header.trim() : ''
  const match = /^bytes=(\d*)-(\d*)$/.exec(raw)
  if (!match) return { header: `bytes=0-${last}`, start: 0, end: last }
  if (!match[1]) {
    const suffix = Number(match[2] || 0)
    if (!Number.isFinite(suffix) || suffix <= 0) return { header: `bytes=0-${last}`, start: 0, end: last }
    const start = Math.min(last, Math.max(0, total - suffix))
    return { header: `bytes=${start}-${last}`, start, end: last }
  }
  const start = Math.min(Number(match[1]), last)
  const requestedEnd = match[2] ? Number(match[2]) : last
  const end = Math.max(start, Math.min(requestedEnd, last))
  return { header: `bytes=${start}-${end}`, start, end }
}

export function toStreamMetadata(
  id: string,
  quality: AudioQuality,
  resolved: ResolvedStream,
  force = false,
): StreamMetadata {
  const key = streamKey(id, quality, resolved.codec)
  const cached = streamCache.get(key)
  if (!force && cached && cached.expiresAt > Date.now()) return cached
  const value: StreamMetadata = {
    url: resolved.url,
    quality,
    codec: resolved.codec,
    contentType: resolved.mimeType,
    totalSize: Math.max(1, resolved.estimatedBytes),
    bitrateKbps: Math.round(resolved.bitrate / 1000),
    itag: resolved.itag,
    expiresAt: Date.now() + DIRECT_URL_TTL,
    upstreamHeaders: resolved.upstreamHeaders,
    source: resolved.source,
  }
  streamCache.set(key, value)
  if (streamCache.size > 120) {
    const oldest = streamCache.keys().next().value
    if (oldest) streamCache.delete(oldest)
  }
  return value
}

function rememberChunkHint(key: string, bytes: number): void {
  upstreamChunkHints.set(key, { bytes, expiresAt: Date.now() + DIRECT_URL_TTL })
  if (upstreamChunkHints.size > 120) {
    const oldest = upstreamChunkHints.keys().next().value
    if (oldest) upstreamChunkHints.delete(oldest)
  }
}

async function getStreamMetadata(
  id: string,
  quality: AudioQuality,
  force = false,
  preferRelay = false,
): Promise<StreamMetadata> {
  const resolved = await resolveStream(id, quality, force, preferRelay)
  return toStreamMetadata(id, quality, resolved, force)
}

async function stream(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
  const id = url.searchParams.get('id')?.trim() ?? ''
  if (!VIDEO_ID.test(id)) {
    sendJson(res, 400, { error: 'ID audio tidak valid', code: 'INVALID_STREAM_ID' })
    return
  }
  const quality: AudioQuality = url.searchParams.get('quality') === 'saver' ? 'saver' : 'standard'
  const warm = url.searchParams.get('warm') === '1'
  const retry = url.searchParams.get('retry') === '1'

  let metadata: StreamMetadata
  try {
    metadata = await streamMetadataFor(id, quality, retry)
  } catch (error) {
    sendApiError(res, 502, error, 'Gagal menyiapkan audio', 'STREAM_UNAVAILABLE')
    return
  }
  scheduleTailProbe(id, quality, metadata.url, metadata.totalSize, metadata.upstreamHeaders, metadata.source)

  if (warm) {
    sendJson(res, 200, {
      quality: metadata.quality,
      codec: metadata.codec,
      mimeType: metadata.contentType,
      bitrate: metadata.bitrateKbps * 1000,
      bitrateKbps: metadata.bitrateKbps,
      estimatedBytes: metadata.totalSize,
      totalSize: metadata.totalSize,
      itag: metadata.itag,
      expiresAt: metadata.expiresAt,
      warm: true,
    })
    return
  }

  const range = parseByteRange(req.headers.range, metadata.totalSize)
  if (!range) {
    res.statusCode = 416
    res.setHeader('Content-Range', `bytes */${metadata.totalSize}`)
    res.setHeader('Cache-Control', 'no-store')
    res.end()
    return
  }

  const chunkHintKey = `${id}:${quality}`
  const chunkHint = upstreamChunkHints.get(chunkHintKey)
  const chunkBytes = range.start === 0 ? FIRST_CHUNK_BYTES : NEXT_CHUNK_BYTES
  const preferredBytes = chunkHint && chunkHint.expiresAt > Date.now()
    ? Math.min(chunkHint.bytes, chunkBytes)
    : chunkBytes
  let total = metadata.totalSize
  let end = Math.min(range.end, range.start + chunkBytes - 1, total - 1)
  let length = end - range.start + 1
  const requestUpstream = (target: string, header: string) => fetch(target, {
    headers: { ...(metadata.upstreamHeaders ?? {}), Range: header },
    signal: AbortSignal.timeout(30_000),
  })
  const isUpstreamOk = (response: Response) => response.status === 200 || response.status === 206

  // Googlevideo menolak rentang besar pada sebagian offset. Ukuran yang sudah
  // diterima sebelumnya dicoba lebih dulu supaya tidak ada probe gagal tiap
  // potongan. Klien tetap mendapat 206 yang sah dan meminta potongan berikutnya
  // bila diperlukan.
  const remainingBytes = end - range.start + 1
  const sizes = [...new Set([
    Math.min(preferredBytes, remainingBytes),
    Math.min(chunkBytes, remainingBytes),
    FIRST_CHUNK_BYTES,
    128 * 1024,
  ])].filter((size) => size > 0 && size <= chunkBytes)
  let upstream: Response | null = null
  for (const size of sizes) {
    const candidateEnd = Math.min(end, range.start + size - 1, total - 1)
    const candidate = await requestUpstream(metadata.url, `bytes=${range.start}-${candidateEnd}`)
    if (isUpstreamOk(candidate)) {
      upstream = candidate
      end = candidateEnd
      if (range.start > 0) rememberChunkHint(chunkHintKey, size)
      break
    }
    await candidate.body?.cancel()
  }

  // Semua ukuran ditolak: URL mungkin sudah basi. Tandai rusak, perbarui
  // metadata sekali dengan preferensi relay, lalu ulangi potongan terkecil.
  if (!upstream) {
    try {
      markTailBroken(id, quality, metadata.url)
      resolvedStreamCache.delete(`${id}:${quality}`)
      streamCache.delete(streamKey(id, quality, metadata.codec))
      metadata = await getStreamMetadata(id, quality, true, true)
      scheduleTailProbe(id, quality, metadata.url, metadata.totalSize, metadata.upstreamHeaders, metadata.source)
      total = metadata.totalSize
      end = Math.min(range.end, range.start + FIRST_CHUNK_BYTES - 1, total - 1)
      upstream = await requestUpstream(metadata.url, `bytes=${range.start}-${end}`)
    } catch (error) {
      console.error(`[soniv-api] stream 502 id=${id} error=${error instanceof Error ? error.message : String(error)}`)
      sendApiError(res, 502, error, 'Audio tidak tersedia', 'STREAM_UPSTREAM_FAILED')
      return
    }
  }

  if (!isUpstreamOk(upstream)) {
    const status = upstream.status
    await upstream.body?.cancel()
    console.error(`[soniv-api] stream 502 id=${id} range=${range.start}- status=${status}`)
    sendJson(res, 502, { error: `Sumber audio merespons ${status}`, code: 'STREAM_UPSTREAM_STATUS' })
    return
  }
  if (range.start > 0) rememberChunkHint(chunkHintKey, end - range.start + 1)

  length = end - range.start + 1
  const upstreamTotal = Number((upstream.headers.get('content-range') ?? '').split('/').pop() ?? 0)
  if (Number.isFinite(upstreamTotal) && upstreamTotal > 0) {
    total = upstreamTotal
    end = Math.min(end, total - 1)
    length = end - range.start + 1
    streamCache.set(streamKey(id, quality, metadata.codec), { ...metadata, totalSize: total })
  }
  const upstreamLength = Number(upstream.headers.get('content-length') ?? 0)
  if (upstream.status === 206 && Number.isFinite(upstreamLength) && upstreamLength > 0 && upstreamLength < length) {
    length = upstreamLength
    end = range.start + length - 1
  }
  if (length <= 0) {
    await upstream.body?.cancel()
    res.statusCode = 416
    res.setHeader('Content-Range', `bytes */${total}`)
    res.setHeader('Cache-Control', 'no-store')
    res.end()
    return
  }

  res.statusCode = 206
  res.setHeader('Content-Type', upstream.headers.get('content-type')?.split(';')[0] || metadata.contentType)
  res.setHeader('Accept-Ranges', 'bytes')
  res.setHeader('Content-Range', `bytes ${range.start}-${end}/${total}`)
  res.setHeader('Content-Length', String(length))
  res.setHeader('Cache-Control', 'private, max-age=300')
  const etag = upstream.headers.get('etag')
  if (etag) res.setHeader('ETag', etag)
  res.setHeader('X-Soniv-Audio', `${metadata.codec.toLowerCase()}-${metadata.bitrateKbps}`)
  if (metadata.source) res.setHeader('X-Soniv-Source', metadata.source)

  if (req.method === 'HEAD') {
    await upstream.body?.cancel()
    res.end()
    return
  }
  if (!upstream.body) {
    res.end()
    return
  }

  const body = sliceUpstreamBody(
    upstream.body as unknown as WebReadableStream<Uint8Array>,
    0,
    length,
  )
  let sent = 0
  let settled = false
  body.on('data', (chunk: Buffer | string) => {
    sent += typeof chunk === 'string' ? Buffer.byteLength(chunk) : chunk.length
  })
  body.once('end', () => {
    if (settled) return
    settled = true
    if (sent < length) {
      // Hulu berhenti sebelum Content-Length: putuskan koneksi agar browser
      // menerima error jaringan yang jelas, bukan menggantung di ekor lagu.
      markTailBroken(id, quality, metadata.url)
      invalidateResolvedStream(id, quality)
      console.error(`[soniv-api] stream terpotong id=${id} sent=${sent}/${length}`)
      if (!res.destroyed) res.destroy()
      return
    }
    if (!res.writableEnded) res.end()
  })
  res.on('close', () => body.destroy())
  body.on('error', () => {
    settled = true
    if (!res.writableEnded) res.destroy()
  })
  body.pipe(res, { end: false })
}

/**
 * Jalur desktop murni. Range browser dinormalkan ke batas eksplisit
 * (`bytes=<start>-<end>`) lalu dipotong menjadi chunk cepat (256 KB pertama,
 * 512 KB lanjutan) seperti `stream()`. Semua byte tetap dialirkan zero-copy;
 * tidak ada audio yang ditampung di memori. Bila hulu memutus aliran sebelum
 * `Content-Length` terpenuhi, respons dihancurkan agar browser menerima error
 * jaringan yang jelas, bukan menggantung di ekor lagu.
 */
async function streamLocal(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
  const id = url.searchParams.get('id')?.trim() ?? ''
  if (!VIDEO_ID.test(id)) {
    sendJson(res, 400, { error: 'ID audio tidak valid', code: 'INVALID_STREAM_ID' })
    return
  }
  const quality: AudioQuality = url.searchParams.get('quality') === 'saver' ? 'saver' : 'standard'
  const warm = url.searchParams.get('warm') === '1'
  const retry = url.searchParams.get('retry') === '1'

  let metadata: StreamMetadata
  try {
    metadata = await streamMetadataFor(id, quality, retry)
  } catch (error) {
    sendApiError(res, 502, error, 'Gagal menyiapkan audio', 'STREAM_UNAVAILABLE')
    return
  }
  scheduleTailProbe(id, quality, metadata.url, metadata.totalSize, metadata.upstreamHeaders, metadata.source)

  if (warm) {
    sendJson(res, 200, {
      quality: metadata.quality,
      codec: metadata.codec,
      mimeType: metadata.contentType,
      bitrate: metadata.bitrateKbps * 1000,
      bitrateKbps: metadata.bitrateKbps,
      estimatedBytes: metadata.totalSize,
      totalSize: metadata.totalSize,
      itag: metadata.itag,
      expiresAt: metadata.expiresAt,
      warm: true,
    })
    return
  }

  // Normalisasi header browser lalu batasi ke satu chunk cepat. Open-ended,
  // suffix, dan tanpa Range tidak pernah menjadi satu request raksasa.
  const rawRange = typeof req.headers.range === 'string' ? req.headers.range.trim() : ''
  if (rawRange && !parseByteRange(rawRange, metadata.totalSize)) {
    res.statusCode = 416
    res.setHeader('Content-Range', `bytes */${metadata.totalSize}`)
    res.setHeader('Cache-Control', 'no-store')
    res.end()
    return
  }
  const browserRange = normalizeExplicitRange(req.headers.range, metadata.totalSize)
  const requestedStart = browserRange.start
  const requestedEnd = browserRange.end
  const chunkBytes = requestedStart === 0 ? FIRST_CHUNK_BYTES : NEXT_CHUNK_BYTES
  let total = metadata.totalSize
  let start = requestedStart
  let end = Math.min(requestedEnd, requestedStart + chunkBytes - 1, Math.max(0, total - 1))

  if (end < start) {
    res.statusCode = 416
    res.setHeader('Content-Range', `bytes */${total}`)
    res.setHeader('Cache-Control', 'no-store')
    res.end()
    return
  }

  const activeControllers = new Set<AbortController>()
  let upstreamController: AbortController | null = null
  const closeAll = () => {
    for (const controller of activeControllers) controller.abort()
    upstreamController?.abort()
  }
  const onEarlyClose = () => closeAll()
  res.once('close', onEarlyClose)

  const isUpstreamOk = (response: Response) => response.status === 200 || response.status === 206
  const requestUpstream = (target: string, header: string): Promise<Response> => {
    const controller = new AbortController()
    activeControllers.add(controller)
    const connectTimer = setTimeout(() => controller.abort(), 15_000)
    return streamFetch(target, {
      headers: { ...(metadata.upstreamHeaders ?? {}), Range: header },
      signal: controller.signal,
    }).then((response) => {
      upstreamController = controller
      return response
    }).finally(() => {
      clearTimeout(connectTimer)
      activeControllers.delete(controller)
    })
  }

  const chunkKey = `${id}:${quality}`
  const chunkHint = upstreamChunkHints.get(chunkKey)
  const preferredBytes = chunkHint && chunkHint.expiresAt > Date.now()
    ? Math.min(chunkHint.bytes, chunkBytes)
    : chunkBytes
  const span = Math.max(0, end - start + 1)
  const sizes = [...new Set([
    Math.min(preferredBytes, span),
    Math.min(chunkBytes, span),
    Math.min(FIRST_CHUNK_BYTES, span),
    Math.min(128 * 1024, span),
  ])].filter((size) => size > 0)

  let upstream: Response | null = null
  let chosenHeader = browserRange.header
  for (const size of sizes) {
    if (res.destroyed) return
    const candidateEnd = Math.min(end, start + size - 1)
    const header = `bytes=${start}-${candidateEnd}`
    try {
      const candidate = await requestUpstream(metadata.url, header)
      if (isUpstreamOk(candidate)) {
        upstream = candidate
        end = candidateEnd
        chosenHeader = header
        if (start > 0) rememberChunkHint(chunkKey, size)
        break
      }
      try {
        await candidate.body?.cancel()
      } catch {
        // Body sudah ditutup hulu.
      }
    } catch {
      // Ukuran ini ditolak; coba ukuran adaptif berikutnya.
    }
  }

  // Semua ukuran ditolak: URL kemungkinan basi atau dipotong hulu. Tandai
  // rusak, ambil metadata segar dengan preferensi relay, lalu coba sekali lagi.
  if (!upstream) {
    if (res.destroyed) return
    try {
      markTailBroken(id, quality, metadata.url)
      invalidateResolvedStream(id, quality)
      metadata = await getStreamMetadata(id, quality, true, true)
      scheduleTailProbe(id, quality, metadata.url, metadata.totalSize, metadata.upstreamHeaders, metadata.source)
      total = metadata.totalSize
      end = Math.min(requestedEnd, start + FIRST_CHUNK_BYTES - 1, Math.max(0, total - 1))
      chosenHeader = `bytes=${start}-${end}`
      upstream = await requestUpstream(metadata.url, chosenHeader)
    } catch (error) {
      res.off('close', onEarlyClose)
      if (!res.destroyed) {
        console.error(`[soniv-api] streamLocal 502 id=${id} range=${chosenHeader} error=${error instanceof Error ? error.message : String(error)}`)
        sendApiError(res, 502, error, 'Sumber audio tidak dapat dijangkau', 'STREAM_UPSTREAM_FAILED')
      }
      return
    }
  }

  if (!upstream || !isUpstreamOk(upstream)) {
    const status = upstream?.status ?? 0
    try {
      await upstream?.body?.cancel()
    } catch {
      // Body sudah ditutup hulu.
    }
    res.off('close', onEarlyClose)
    console.error(`[soniv-api] streamLocal 502 id=${id} range=${chosenHeader} status=${status}`)
    sendJson(res, 502, { error: `Sumber audio merespons ${status}`, code: 'STREAM_UPSTREAM_STATUS' })
    return
  }

  const contentRange = upstream.headers.get('content-range')
  const match = upstream.status === 206 && contentRange
    ? /^bytes\s+(\d+)-(\d+)\/(\d+|\*)$/i.exec(contentRange.trim())
    : null
  let outStart = start
  let outEnd = end
  if (match) {
    outStart = Number(match[1])
    outEnd = Number(match[2])
    if (match[3] !== '*') {
      total = Number(match[3])
      streamCache.set(streamKey(id, quality, metadata.codec), { ...metadata, totalSize: total })
    }
  } else {
    // Hulu mengabaikan Range (200): total sebenarnya dari Content-Length, lalu
    // potong tepat ke jendela yang diminta tanpa mengumpulkan byte ke Buffer.
    const upstreamLength = Number(upstream.headers.get('content-length') ?? 0)
    if (Number.isFinite(upstreamLength) && upstreamLength > 0) total = upstreamLength
    outStart = start
    outEnd = Math.min(end, Math.max(outStart, total - 1))
  }

  let length = Math.max(0, outEnd - outStart + 1)
  const upstreamLength = Number(upstream.headers.get('content-length') ?? 0)
  if (match && Number.isFinite(upstreamLength) && upstreamLength > 0) {
    length = Math.min(upstreamLength, length)
    outEnd = outStart + length - 1
  }
  if (length <= 0 || !upstream.body) {
    try {
      await upstream.body?.cancel()
    } catch {
      // Body sudah ditutup hulu.
    }
    res.off('close', onEarlyClose)
    res.statusCode = 416
    res.setHeader('Content-Range', `bytes */${total}`)
    res.setHeader('Cache-Control', 'no-store')
    res.end()
    return
  }

  res.statusCode = 206
  res.setHeader('Content-Type', upstream.headers.get('content-type')?.split(';')[0] || metadata.contentType)
  res.setHeader('Accept-Ranges', 'bytes')
  res.setHeader('Content-Range', `bytes ${outStart}-${outEnd}/${total}`)
  res.setHeader('Content-Length', String(length))
  res.setHeader('Cache-Control', 'private, max-age=300')
  const etag = upstream.headers.get('etag')
  if (etag) res.setHeader('ETag', etag)
  res.setHeader('X-Soniv-Audio', `${metadata.codec.toLowerCase()}-${metadata.bitrateKbps}`)
  if (metadata.source) res.setHeader('X-Soniv-Source', metadata.source)

  // HEAD harus membatalkan body hulu mentah sebelum `Readable.fromWeb` sempat
  // menguncinya; kalau tidak, cancel() gagal dan koneksi hulu bocor.
  if (req.method === 'HEAD') {
    try {
      await upstream.body.cancel()
    } catch {
      // Body sudah ditutup hulu.
    }
    res.off('close', onEarlyClose)
    res.end()
    return
  }

  const webBody = upstream.body as unknown as WebReadableStream<Uint8Array>
  const needsSlice = !match && (outStart > 0 || length < total)
  const body = needsSlice
    ? sliceUpstreamBody(webBody, outStart, length)
    : Readable.fromWeb(webBody)

  let sent = 0
  let settled = false
  const markTruncated = () => {
    if (settled) return
    settled = true
    markTailBroken(id, quality, metadata.url)
    invalidateResolvedStream(id, quality)
    console.error(`[soniv-api] streamLocal terpotong id=${id} range=${chosenHeader} sent=${sent}/${length}`)
    if (!res.destroyed) res.destroy()
  }
  res.once('close', () => {
    closeAll()
    body.destroy()
  })
  body.once('end', () => {
    if (settled) return
    if (sent < length) {
      markTruncated()
      return
    }
    settled = true
    if (!res.writableEnded) res.end()
  })
  body.once('error', () => {
    settled = true
    if (!res.writableEnded) res.destroy()
  })
  body.on('data', (chunk: Buffer | string) => {
    sent += typeof chunk === 'string' ? Buffer.byteLength(chunk) : chunk.length
  })
  body.pipe(res, { end: false })
}

/** Middleware lokal: hanya `/api/stream` yang memakai jalur pipe murni. */
export function createLocalApiMiddleware() {
  return (req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    const base = 'http://127.0.0.1:3001'
    const url = new URL(req.url ?? '/', base)
    if (url.pathname !== '/api/stream') {
      next()
      return
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.setHeader('Allow', 'GET, HEAD')
      sendJson(res, 405, { error: 'Metode tidak didukung', code: 'METHOD_NOT_ALLOWED' })
      return
    }
    void streamLocal(req, res, url).catch((error: unknown) => {
      console.error('[soniv-api] local stream', error)
      if (!res.writableEnded && !res.headersSent) {
        sendJson(res, 500, { error: 'Layanan audio lokal terganggu', code: 'LOCAL_STREAM_FAILED' })
      } else if (!res.writableEnded) {
        res.end()
      }
    })
  }
}

/**
 * Lirik diambil dan dicocokkan di server agar klien tidak perlu tahu detail
 * penyedia. Hasil ditemukan di-cache 6 jam; hasil kosong hanya 5 menit agar
 * tidak mengunci lagu yang baru saja mendapat lirik.
 */
interface LyricsPayload {
  syncedLyrics: string
  plainLyrics: string
  trackName: string
  artistName: string
  duration?: number
  instrumental: boolean
}

const LYRICS_CACHE_TTL = 6 * 60 * 60 * 1000
const LYRICS_MISS_CACHE_TTL = 5 * 60 * 1000
const LYRICA_FETCH_TIMEOUT = 3200
const lyricsCache = new TtlCache<{ expiresAt: number; value: LyricsPayload | null }>(400, LYRICS_CACHE_TTL)
const lyricsPending = new Map<string, Promise<LyricsPayload | null>>()

function asLyricsCandidate(
  value: unknown,
  options: { trustDuration?: boolean } = {},
): LyricsCandidate | null {
  if (!value || typeof value !== 'object') return null
  const node = value as LooseItem
  const trackName = asText(node.trackName) || asText(node.name)
  const artistName = asText(node.artistName)
  if (!trackName || !artistName) return null
  return {
    id: typeof node.id === 'number' ? node.id : undefined,
    trackName,
    artistName,
    albumName: asText(node.albumName) || undefined,
    // Override dan fallback memakai judul+artis sebagai kunci; selisih durasi
    // tidak boleh menggugurkan lagu yang memang sudah dipastikan.
    duration: options.trustDuration ? undefined : (Number(node.duration) > 0 ? Number(node.duration) : undefined),
    syncedLyrics: typeof node.syncedLyrics === 'string' ? node.syncedLyrics : null,
    plainLyrics: typeof node.plainLyrics === 'string' ? node.plainLyrics : null,
    instrumental: node.instrumental === true,
  }
}

async function fetchLyricsJson(url: string, timeoutMs: number): Promise<unknown> {
  try {
    const response = await withTimeout(
      fetch(url, {
        headers: {
          'User-Agent': 'soniv/1.0 (music player)',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(timeoutMs),
      }),
      timeoutMs,
    )
    if (!response || !response.ok) return null
    return await response.json()
  } catch {
    return null
  }
}

async function fetchLrclib(path: string): Promise<unknown> {
  return fetchLyricsJson(`https://lrclib.net${path}`, 4500)
}

async function fetchLyrica(query: { title: string; artist: string }): Promise<unknown> {
  const url = lyricaRequestUrl(process.env.LYRICA_URL ?? '', query)
  if (!url) return null
  // Hanya endpoint lirik biasa. Tidak ada translate/word/syllabus.
  return fetchLyricsJson(url, LYRICA_FETCH_TIMEOUT)
}

function toLyricsPayload(candidate: LyricsCandidate): LyricsPayload {
  return {
    syncedLyrics: candidate.syncedLyrics?.trim() ?? '',
    plainLyrics: candidate.plainLyrics?.trim() ?? '',
    trackName: candidate.trackName,
    artistName: candidate.artistName,
    duration: candidate.duration,
    instrumental: candidate.instrumental === true,
  }
}

async function lookupLyrics(
  query: { title: string; artist: string; duration?: number },
  forceRefresh = false,
): Promise<LyricsPayload | null> {
  const key = `${normalizeText(query.artist)}|${normalizeText(query.title)}|${Math.round(query.duration ?? 0)}`
  if (!forceRefresh) {
    const cached = lyricsCache.get(key)
    if (cached) return cached.value
  }
  const pending = lyricsPending.get(key)
  if (pending) return pending

  const task = (async () => {
    const candidates: LyricsCandidate[] = []
    const seen = new Set<string>()
    const add = (candidate: LyricsCandidate | null) => {
      if (!candidate) return
      const identity = `${candidate.id ?? ''}|${candidate.trackName}|${candidate.artistName}|${candidate.duration ?? ''}`
      if (seen.has(identity)) return
      seen.add(identity)
      candidates.push(candidate)
    }

    // Jalur khusus: judul kanonik + artis utama, tanpa gate durasi.
    const override = lyricsOverrideStage(query)
    if (override) {
      const params = new URLSearchParams({ track_name: override.title, artist_name: override.artist })
      if (override.duration) params.set('duration', String(override.duration))
      add(asLyricsCandidate(await fetchLrclib(`/api/get?${params.toString()}`), { trustDuration: true }))
    }

    // Tahap 1: pencarian exact memakai judul bersih + artis penuh + durasi.
    const stages = lyricsSearchQueries(query)
    const exact = stages[0]
    if (exact) {
      const params = new URLSearchParams({ track_name: exact.title, artist_name: exact.artist })
      if (query.duration) params.set('duration', String(Math.round(query.duration)))
      add(asLyricsCandidate(await fetchLrclib(`/api/get?${params.toString()}`)))
    }

    // Tahap 2 & 3: pencarian bertahap sampai ada synced yang valid.
    for (const stage of stages) {
      const best = pickBestLyrics(candidates, query)
      if (best?.syncedLyrics?.trim()) break
      const params = new URLSearchParams({ track_name: stage.title })
      if (stage.artist) params.set('artist_name', stage.artist)
      const list = await fetchLrclib(`/api/search?${params.toString()}`)
      if (Array.isArray(list)) {
        for (const item of list.slice(0, 20)) add(asLyricsCandidate(item))
      }
    }

    // Fallback terakhir: Lyrica hanya dipanggil bila belum ada lirik synced.
    // Env kosong = tidak ada request tambahan sama sekali.
    if (!pickBestLyrics(candidates, query)?.syncedLyrics?.trim()) {
      const lyrica = await fetchLyrica(query)
      for (const candidate of parseLyricaPayload(lyrica, query)) {
        add(asLyricsCandidate(candidate, { trustDuration: true }))
      }
    }

    const best = pickBestLyrics(candidates, query)
    if (!best) {
      lyricsCache.set(key, { expiresAt: Date.now() + LYRICS_MISS_CACHE_TTL, value: null })
      return null
    }
    const payload = toLyricsPayload(best)
    lyricsCache.set(key, { expiresAt: Date.now() + LYRICS_CACHE_TTL, value: payload })
    return payload
  })().finally(() => lyricsPending.delete(key))

  lyricsPending.set(key, task)
  return task
}

export async function handleApiRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const pathname = new URL(req.url ?? '/', 'http://localhost').pathname
  const url = new URL(req.url ?? '/', 'http://localhost')

  try {
    if (pathname === '/api/img') {
      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET')
        sendJson(res, 405, { error: 'Metode tidak didukung', code: 'METHOD_NOT_ALLOWED' })
        return
      }
      await imageProxy(res, url)
      return
    }

    if (pathname === '/api/connect-session') {
      cleanConnectSessions()

      const rate = connectRateStatus(req)
      if (rate.limited) {
        res.setHeader('Retry-After', String(rate.retryAfter))
        sendJson(res, 429, {
          error: 'Terlalu banyak percobaan kode. Coba lagi 1 menit.',
          code: 'CONNECT_RATE_LIMITED',
        })
        return
      }

      if (req.method === 'GET') {
        const code = url.searchParams.get('code')?.trim() ?? ''
        if (!CONNECT_CODE.test(code)) {
          recordConnectFailure(req)
          sendJson(res, 400, { error: 'Kode sambung harus enam angka', code: 'INVALID_CONNECT_CODE' })
          return
        }
        const session = connectSessions.get(code)
        if (!session) {
          recordConnectFailure(req)
          sendJson(res, 404, { session: null, url: connectUrl(code), error: 'Ruang sambung tidak ditemukan', code: 'CONNECT_SESSION_NOT_FOUND' })
          return
        }
        sendJson(res, 200, { session: publicConnectSession(session), url: connectUrl(code) })
        return
      }

      if (req.method === 'POST') {
        const body = await readConnectBody(req)
        const requested = textField(body.code, url.searchParams.get('code')?.trim() ?? '')
        const hasRequestedCode = CONNECT_CODE.test(requested)

        // Ponsel di LAN hanya boleh memperbarui ruang yang sudah dibuat desktop;
        // tanpa kode sah, klien LAN tidak boleh membuat ruang baru (dan token).
        if (!isLoopbackClient(req) && (!hasRequestedCode || !connectSessions.get(requested))) {
          recordConnectFailure(req)
          sendJson(res, 404, { session: null, url: connectUrl(requested), error: 'Ruang sambung tidak ditemukan', code: 'CONNECT_SESSION_NOT_FOUND' })
          return
        }

        const code = hasRequestedCode ? requested : allocateConnectCode()
        const existing = connectSessions.get(code)
        const now = Date.now()
        const session: ConnectSession = existing && existing.updatedAt + CONNECT_TTL > now
          ? { ...existing }
          : {
              code,
              hostName: 'soniv Desktop',
              receiverName: null,
              outputTarget: 'host',
              receiverOutput: 'host',
              track: null,
              isPlaying: false,
              positionSec: 0,
              updatedAt: now,
              queue: [],
              playlists: [],
              shuffle: false,
              repeat: 'off',
              volume: 0.72,
              command: null,
            }

        if (typeof body.hostName === 'string' && body.hostName.trim()) session.hostName = textField(body.hostName, session.hostName)
        if ('receiverName' in body) {
          session.receiverName = typeof body.receiverName === 'string' && body.receiverName.trim()
            ? textField(body.receiverName, 'Ponsel ini')
            : null
        }
        if (isConnectOutput(body.outputTarget)) session.outputTarget = body.outputTarget
        // Hanya ponsel yang melaporkan output yang benar-benar aktif di sana.
        if (isConnectOutput(body.receiverOutput)) session.receiverOutput = body.receiverOutput
        if ('track' in body) session.track = connectTrack(body.track)
        if (typeof body.isPlaying === 'boolean') session.isPlaying = body.isPlaying
        if ('positionSec' in body) session.positionSec = numberField(body.positionSec)
        if ('queue' in body) {
          const queue = connectQueue(body.queue)
          if (queue) session.queue = queue
        }
        if ('playlists' in body) {
          const playlists = connectPlaylists(body.playlists)
          if (playlists) session.playlists = playlists
        }
        if (typeof body.shuffle === 'boolean') session.shuffle = body.shuffle
        if (isConnectRepeat(body.repeat)) session.repeat = body.repeat
        if ('volume' in body) session.volume = Math.max(0, Math.min(1, numberField(body.volume, session.volume ?? 0.72)))
        if ('command' in body) {
          if (body.command && typeof body.command === 'object') {
            const command = body.command as LooseItem
            if (isConnectCommand(command.type)) {
              session.command = {
                id: textField(command.id, String(now)),
                type: command.type as ConnectCommandType,
                value: typeof command.value === 'number' && Number.isFinite(command.value)
                  ? Math.max(0, command.value)
                  : undefined,
                track: 'track' in command ? connectTrack(command.track) : undefined,
                playlistId: typeof command.playlistId === 'string' ? textField(command.playlistId) : undefined,
                shuffle: typeof command.shuffle === 'boolean' ? command.shuffle : undefined,
                repeat: isConnectRepeat(command.repeat) ? command.repeat : undefined,
                output: isConnectOutput(command.output) ? command.output : undefined,
                spotify: connectSpotifyImport(command.spotify) ?? undefined,
              }
            }
          } else {
            session.command = null
          }
        }
        if (body.clearCommand === true) session.command = null

        session.updatedAt = now
        connectSessions.set(code, session)
        sendJson(res, 200, { session: publicConnectSession(session), url: connectUrl(code) })
        return
      }

      res.setHeader('Allow', 'GET, POST')
      sendJson(res, 405, { error: 'Metode tidak didukung', code: 'METHOD_NOT_ALLOWED' })
      return
    }

    if (pathname === '/api/connect-pair') {
      cleanConnectSessions()
      cleanConnectDevices()

      if (req.method === 'GET' || req.method === 'POST') {
        let body: LooseItem = {}
        if (req.method === 'POST') {
          try {
            body = await readConnectBody(req)
          } catch (error) {
            sendJson(res, 400, {
              error: error instanceof Error ? error.message : 'Body pairing tidak sah',
              code: 'BAD_CONNECT_BODY',
            })
            return
          }
        }
        const deviceId = textField(body.deviceId, url.searchParams.get('deviceId') ?? '').trim()
        const deviceName = (textField(body.deviceName, 'Ponsel').trim() || 'Ponsel').slice(0, 60)
        const code = textField(body.code, url.searchParams.get('code') ?? '').trim()
        if (!/^[a-zA-Z0-9_-]{8,80}$/.test(deviceId)) {
          sendJson(res, 400, { error: 'ID perangkat tidak sah', code: 'INVALID_DEVICE_ID' })
          return
        }
        if (!CONNECT_CODE.test(code)) {
          sendJson(res, 400, { error: 'Kode sambung harus enam angka', code: 'INVALID_CONNECT_CODE' })
          return
        }
        const session = connectSessions.get(code)
        if (!session) {
          sendJson(res, 404, {
            status: 'pending',
            session: null,
            error: 'Ruang sambung tidak ditemukan. Pastikan panel Sambung Perangkat terbuka di komputer.',
            code: 'CONNECT_SESSION_NOT_FOUND',
          })
          return
        }

        const approved = connectApprovedDevices.get(deviceId)
        if (approved && approved.code === code) {
          approved.lastSeenAt = Date.now()
          const response: ConnectPairResponse = {
            status: 'approved',
            token: approved.token,
            session: publicConnectSession(session),
          }
          sendJson(res, 200, response)
          return
        }

        // "Coba lagi" setelah ditolak harus bisa membuat permintaan baru.
        if (body.retry === true) connectPendingDevices.delete(deviceId)
        const existing = connectPendingDevices.get(deviceId)
        if (existing?.status === 'denied' && existing.code === code) {
          const response: ConnectPairResponse = { status: 'denied' }
          sendJson(res, 200, response)
          return
        }

        const now = Date.now()
        connectPendingDevices.set(deviceId, {
          id: deviceId,
          name: deviceName,
          ip: connectClientKey(req),
          code,
          status: 'pending',
          requestedAt: existing?.code === code ? existing.requestedAt ?? now : now,
          lastSeenAt: now,
        })
        const response: ConnectPairResponse = { status: 'pending' }
        sendJson(res, 200, response)
        return
      }

      res.setHeader('Allow', 'GET, POST')
      sendJson(res, 405, { error: 'Metode tidak didukung', code: 'METHOD_NOT_ALLOWED' })
      return
    }

    if (pathname === '/api/connect-approve') {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST')
        sendJson(res, 405, { error: 'Metode tidak didukung', code: 'METHOD_NOT_ALLOWED' })
        return
      }
      const body = await readConnectBody(req).catch(() => null)
      const deviceId = body ? textField(body.deviceId).trim() : ''
      const pending = connectPendingDevices.get(deviceId)
      if (!pending) {
        sendJson(res, 404, { error: 'Permintaan perangkat tidak ditemukan', code: 'CONNECT_DEVICE_NOT_FOUND' })
        return
      }
      const now = Date.now()
      if (body?.approve === false) {
        pending.status = 'denied'
        pending.lastSeenAt = now
        sendJson(res, 200, { ok: true, approved: false })
        return
      }
      const token = randomBytes(24).toString('hex')
      connectApprovedDevices.set(deviceId, {
        id: pending.id,
        name: pending.name,
        ip: pending.ip,
        code: pending.code,
        token,
        requestedAt: pending.requestedAt,
        approvedAt: now,
        lastSeenAt: now,
      })
      connectDeviceTokens.set(token, deviceId)
      connectPendingDevices.delete(deviceId)
      const session = connectSessions.get(pending.code)
      if (session) {
        session.receiverName = pending.name
        session.updatedAt = now
      }
      sendJson(res, 200, { ok: true, approved: true })
      return
    }

    if (pathname === '/api/connect-revoke') {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST')
        sendJson(res, 405, { error: 'Metode tidak didukung', code: 'METHOD_NOT_ALLOWED' })
        return
      }
      const body = await readConnectBody(req).catch(() => null)
      const removeDevice = (deviceId: string): boolean => {
        const device = connectApprovedDevices.get(deviceId)
        if (!device) return false
        connectDeviceTokens.delete(device.token)
        connectApprovedDevices.delete(deviceId)
        const session = connectSessions.get(device.code)
        if (session && session.receiverName === device.name) {
          session.receiverName = null
          session.updatedAt = Date.now()
        }
        return true
      }
      let revoked = 0
      if (body?.all === true) {
        const code = typeof body.code === 'string' ? body.code.trim() : ''
        for (const [deviceId, device] of [...connectApprovedDevices]) {
          if (!code || device.code === code) {
            if (removeDevice(deviceId)) revoked += 1
          }
        }
        for (const [deviceId, device] of [...connectPendingDevices]) {
          if (!code || device.code === code) connectPendingDevices.delete(deviceId)
        }
      } else {
        const deviceId = body ? textField(body.deviceId).trim() : ''
        if (deviceId && removeDevice(deviceId)) revoked += 1
      }
      sendJson(res, 200, { ok: true, revoked })
      return
    }

    if (pathname === '/api/lyrics') {
      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET')
        sendJson(res, 405, { error: 'Metode tidak didukung', code: 'METHOD_NOT_ALLOWED' })
        return
      }
      const title = url.searchParams.get('title')?.trim() ?? ''
      const artist = url.searchParams.get('artist')?.trim() ?? ''
      const duration = Number(url.searchParams.get('duration') ?? 0)
      const forceRefresh = ['1', 'true'].includes((url.searchParams.get('force') ?? '').toLowerCase())
        || ['1', 'true'].includes((url.searchParams.get('refresh') ?? '').toLowerCase())
      if (!title) {
        sendJson(res, 400, { error: 'Parameter title wajib diisi', code: 'INVALID_QUERY' })
        return
      }
      try {
        const value = await lookupLyrics({
          title,
          artist,
          duration: Number.isFinite(duration) && duration > 0 ? duration : undefined,
        }, forceRefresh)
        if (!value) {
          res.setHeader('Cache-Control', 'no-store')
          sendJson(res, 404, { error: 'Lirik tidak ditemukan untuk lagu ini', code: 'LYRICS_NOT_FOUND' })
          return
        }
        res.setHeader('Cache-Control', 'public, max-age=21600')
        sendJson(res, 200, value)
      } catch (error) {
        sendApiError(res, 502, error, 'Lirik gagal dimuat', 'LYRICS_FAILED')
      }
      return
    }

    if (pathname === '/api/search') {
      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET')
        sendJson(res, 405, { error: 'Metode tidak didukung', code: 'METHOD_NOT_ALLOWED' })
        return
      }
      const query = url.searchParams.get('q')?.trim() ?? ''
      if (!query) {
        sendJson(res, 400, { error: 'Parameter q wajib diisi', code: 'INVALID_QUERY' })
        return
      }
      const rawType = url.searchParams.get('type') ?? 'all'
      const type = rawType === 'songs' || rawType === 'artists' || rawType === 'playlists' ? rawType : 'all'
      try {
        sendJson(res, 200, await search(query, type))
      } catch (error) {
        console.error('[soniv-api] search fallback', error)
        sendJson(res, 200, { ...fallbackSearch(query), code: 'UPSTREAM_FALLBACK' })
      }
      return
    }

    if (pathname === '/api/ytm-playlist') {
      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET')
        sendJson(res, 405, { error: 'Metode tidak didukung', code: 'METHOD_NOT_ALLOWED' })
        return
      }
      const id = url.searchParams.get('id')?.trim() ?? ''
      if (!id) {
        sendJson(res, 400, { error: 'Parameter id wajib diisi', code: 'INVALID_QUERY' })
        return
      }
      try {
        const value = await getYtmPlaylist(id)
        res.setHeader('Cache-Control', 'public, max-age=1800')
        sendJson(res, 200, value)
      } catch (error) {
        sendApiError(res, 404, error, 'Playlist tidak ditemukan', 'PLAYLIST_NOT_FOUND')
      }
      return
    }

    if (pathname === '/api/import-spotify') {
      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET')
        sendJson(res, 405, { error: 'Metode tidak didukung', code: 'METHOD_NOT_ALLOWED' })
        return
      }
      const rawUrl = url.searchParams.get('url')?.trim() ?? ''
      if (!rawUrl) {
        sendJson(res, 400, { error: 'Tautan playlist wajib diisi', code: 'INVALID_PLAYLIST_URL' })
        return
      }
      try {
        sendJson(res, 200, await importSpotify(rawUrl))
      } catch (error) {
        sendApiError(res, 400, error, 'Playlist tidak dapat diimpor', 'PLAYLIST_IMPORT_FAILED')
      }
      return
    }

    if (pathname === '/api/resolve-track') {
      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET')
        sendJson(res, 405, { error: 'Metode tidak didukung', code: 'METHOD_NOT_ALLOWED' })
        return
      }
      const title = url.searchParams.get('title')?.trim() ?? ''
      const artist = url.searchParams.get('artist')?.trim() ?? ''
      const durationMs = Number(url.searchParams.get('durationMs') ?? 0)
      const exclude = (url.searchParams.get('exclude') ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter((id) => VIDEO_ID.test(id))
      const force = url.searchParams.get('force') === '1'
      if (!title || !artist) {
        sendJson(res, 400, { error: 'Judul dan nama artis wajib diisi', code: 'INVALID_QUERY' })
        return
      }
      try {
        sendJson(res, 200, await resolveSpotifyTrack(
          title,
          artist,
          Number.isFinite(durationMs) ? durationMs : 0,
          exclude,
          force,
        ))
      } catch (error) {
        sendApiError(res, 404, error, 'Lagu tidak ditemukan', 'TRACK_NOT_FOUND')
      }
      return
    }

    if (pathname === '/api/browse-categories') {
      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET')
        sendJson(res, 405, { error: 'Metode tidak didukung', code: 'METHOD_NOT_ALLOWED' })
        return
      }
      const rawIds = url.searchParams.get('ids')
      let ids: string[]
      if (rawIds !== null) {
        ids = rawIds.split(',').map((id) => id.trim()).filter((id) => Boolean(findBrowseCategory(id)))
        if (!ids.length) {
          sendJson(res, 400, { error: 'Parameter ids tidak memiliki kategori yang dikenal', code: 'INVALID_QUERY' })
          return
        }
      } else {
        const rawOffset = Number(url.searchParams.get('offset') ?? 0)
        const rawLimit = Number(url.searchParams.get('limit') ?? BROWSE_CATEGORIES.length)
        const offset = Number.isFinite(rawOffset) ? Math.max(0, Math.floor(rawOffset)) : 0
        const limit = Number.isFinite(rawLimit)
          ? Math.min(BROWSE_CATEGORIES.length, Math.max(1, Math.floor(rawLimit)))
          : BROWSE_CATEGORIES.length
        ids = BROWSE_CATEGORIES.slice(offset, offset + limit).map((category) => category.id)
      }
      const refreshIds = new Set(url.searchParams.get('refresh') === '1' ? ids : [])
      try {
        const value = await browseCategories(ids, refreshIds)
        res.setHeader('Cache-Control', 'public, max-age=86400')
        sendJson(res, 200, value)
      } catch (error) {
        console.error('[soniv-api] browse-categories fallback', error)
        res.setHeader('Cache-Control', 'public, max-age=300')
        sendJson(res, 200, { ...fallbackBrowseCategories(ids), code: 'UPSTREAM_FALLBACK' })
      }
      return
    }

    if (pathname === '/api/category') {
      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET')
        sendJson(res, 405, { error: 'Metode tidak didukung', code: 'METHOD_NOT_ALLOWED' })
        return
      }
      const id = url.searchParams.get('id')?.trim() ?? ''
      const def = findBrowseCategory(id)
      if (!def) {
        sendJson(res, 404, { error: 'Kategori tidak ditemukan', code: 'CATEGORY_NOT_FOUND' })
        return
      }
      try {
        const snapshot = await categoryTracks(def)
        const rawPage = Number(url.searchParams.get('page') ?? url.searchParams.get('cursor') ?? '1')
        const rawLimit = Number(url.searchParams.get('limit') ?? '')
        const value = paginateCategorySnapshot(
          snapshot,
          Number.isFinite(rawPage) ? rawPage : 1,
          Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : CATEGORY_PAGE_SIZE,
        )
        res.setHeader('Cache-Control', 'public, max-age=3600')
        sendJson(res, 200, value)
      } catch (error) {
        console.error('[soniv-api] category fallback', error)
        res.setHeader('Cache-Control', 'public, max-age=300')
        sendJson(res, 200, {
          ...paginateCategorySnapshot(fallbackCategorySnapshot(def), 1, CATEGORY_PAGE_SIZE),
          code: 'UPSTREAM_FALLBACK',
        })
      }
      return
    }

    if (pathname === '/api/home') {
      try {
        sendJson(res, 200, await home())
      } catch (error) {
        console.error('[soniv-api] home fallback', error)
        res.setHeader('Cache-Control', 'public, max-age=300')
        sendJson(res, 200, { ...fallbackHome(), code: 'UPSTREAM_FALLBACK' })
      }
      return
    }

    if (pathname === '/api/artist') {
      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET')
        sendJson(res, 405, { error: 'Metode tidak didukung', code: 'METHOD_NOT_ALLOWED' })
        return
      }
      const id = url.searchParams.get('id')?.trim() ?? ''
      const name = url.searchParams.get('name')?.trim() ?? ''
      if (!id && !name) {
        sendJson(res, 400, { error: 'Parameter id atau name wajib diisi', code: 'INVALID_QUERY' })
        return
      }
      try {
        sendJson(res, 200, await artistById(id, name))
      } catch (error) {
        console.error('[soniv-api] artist fallback', error)
        res.setHeader('Cache-Control', 'public, max-age=300')
        sendJson(res, 200, { ...fallbackArtist(id, name), code: 'UPSTREAM_FALLBACK' })
      }
      return
    }

    if (pathname === '/api/stream') {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.setHeader('Allow', 'GET, HEAD')
        sendJson(res, 405, { error: 'Metode tidak didukung', code: 'METHOD_NOT_ALLOWED' })
        return
      }
      await stream(req, res, url)
      return
    }

    sendJson(res, 404, { error: 'Rute API tidak ditemukan', code: 'ROUTE_NOT_FOUND' })
  } catch (error) {
    console.error('[soniv-api]', error)
    if (res.headersSent) {
      if (!res.writableEnded) res.end()
      return
    }
    sendJson(res, 500, { error: 'Layanan musik sedang terganggu', code: 'FUNCTION_INVOCATION_FAILED' })
  }
}

export function createApiMiddleware() {
  return (req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    if (!req.url?.startsWith('/api/')) {
      next()
      return
    }
    void handleApiRequest(req, res)
  }
}

/** Angka ukuran cache saja; tidak pernah memuat token, kode sesi, atau payload. */
export interface ApiRuntimeStats {
  caches: {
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
  connectSessions: number
  connectFailures: number
}

export function apiRuntimeStats(): ApiRuntimeStats {
  return {
    caches: {
      resolvedStreams: resolvedStreamCache.size,
      resolve: resolveCache.size,
      spotify: spotifyCache.size,
      ytmPlaylists: ytmPlaylistCache.size,
      categories: categoryCache.size,
      covers: coverCache.size,
      searches: searchCache.size,
      artists: artistCache.size,
      streams: streamCache.size,
      images: imageCache.size,
      chunkHints: upstreamChunkHints.size,
    },
    connectSessions: connectSessions.size,
    connectFailures: connectFailures.size,
  }
}

/** Sapu entri kedaluwarsa; dipanggil berkala oleh backend desktop. */
export function sweepApiCaches(): void {
  const now = Date.now()
  resolvedStreamCache.sweep(now)
  resolveCache.sweep(now)
  spotifyCache.sweep(now)
  ytmPlaylistCache.sweep(now)
  categoryCache.sweep(now)
  coverCache.sweep(now)
  for (const [key, entry] of searchCache) if (entry.expiresAt <= now) searchCache.delete(key)
  for (const [key, entry] of artistCache) if (entry.expiresAt <= now) artistCache.delete(key)
  for (const [key, entry] of streamCache) if (entry.expiresAt <= now) streamCache.delete(key)
  for (const [key, entry] of imageCache) if (entry.expiresAt <= now) imageCache.delete(key)
  for (const [key, entry] of upstreamChunkHints) if (entry.expiresAt <= now) upstreamChunkHints.delete(key)
  if (homeCacheEntry && homeCacheEntry.expiresAt <= now) homeCacheEntry = null
  cleanConnectSessions()
  cleanConnectDevices()
  for (const [key, entry] of connectFailures) {
    if (entry.resetAt <= now) connectFailures.delete(key)
  }
}

/** Metadata sumber audio online untuk pengunduh cache offline desktop. */
export interface OnlineAudioSource {
  url: string
  contentType: string
  totalSize: number
  bitrateKbps: number
  codec: 'AAC' | 'Opus'
  upstreamHeaders?: Record<string, string>
  source?: 'googlevideo' | 'relay'
}

/**
 * Hanya dipakai backend desktop (cache offline). Byte audio tetap dialirkan
 * lewat HTTP Range dan tidak pernah ditampung seluruhnya di memori proses.
 */
export async function resolveOnlineAudio(id: string, quality: AudioQuality): Promise<OnlineAudioSource> {
  if (!VIDEO_ID.test(id)) throw new Error('ID audio tidak valid')
  const effective: AudioQuality = quality === 'saver' ? 'saver' : 'standard'
  const metadata = await getStreamMetadata(id, effective)
  return {
    url: metadata.url,
    contentType: metadata.contentType,
    totalSize: metadata.totalSize,
    bitrateKbps: metadata.bitrateKbps,
    codec: metadata.codec,
    upstreamHeaders: metadata.upstreamHeaders,
    source: metadata.source,
  }
}
