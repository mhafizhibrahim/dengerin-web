export type AudioQuality = 'standard' | 'saver'

/** Batas satu playlist/antrean: 10.000 lagu, mengikuti kapasitas pemutar desktop. */
export const MAX_PLAYLIST_TRACKS = 10_000

/** Lima band equalizer grafis, dari bass sampai treble. */
export const EQ_BAND_FREQUENCIES = [60, 230, 910, 3600, 14000] as const
export type EqBandIndex = 0 | 1 | 2 | 3 | 4
export type EqPreset = 'flat' | 'bass_boost' | 'vocal' | 'pop' | 'rock' | 'lofi' | 'custom'
export type EqBands = [number, number, number, number, number]

export const EQ_PRESETS: Record<Exclude<EqPreset, 'custom'>, EqBands> = {
  flat: [0, 0, 0, 0, 0],
  bass_boost: [6, 4, 0, 0, 1],
  vocal: [-2, 0, 4, 3, 1],
  pop: [-1, 2, 4, 2, -1],
  rock: [4, 2, -1, 3, 4],
  lofi: [3, 2, -1, -3, -5],
}

export const EQ_PRESET_LABELS: Record<EqPreset, string> = {
  flat: 'Flat',
  bass_boost: 'Bass Boost',
  vocal: 'Vocal',
  pop: 'Pop',
  rock: 'Rock',
  lofi: 'Lo-Fi',
  custom: 'Custom',
}

export type SleepTimerMode = 'off' | '15m' | '30m' | '45m' | '60m' | 'end_of_track'

export const SLEEP_TIMER_MINUTES: Record<Exclude<SleepTimerMode, 'off' | 'end_of_track'>, number> = {
  '15m': 15,
  '30m': 30,
  '45m': 45,
  '60m': 60,
}

export interface ApiTrack {
  id: string
  title: string
  artist: string
  artists: string[]
  album?: string
  duration: number
  thumbnail: string
  /** Sampul individual lagu hasil impor/resolve, terpisah dari sampul playlist. */
  coverUrl?: string
  channelId?: string
  videoId?: string
  source?: string
}

export interface ApiArtist {
  id: string
  name: string
  thumbnail: string
  audience?: string
}

export interface ApiCollection {
  id: string
  title: string
  thumbnail: string
  kind: 'album' | 'playlist'
  subtitle?: string
}

export interface ApiArtistDetail extends ApiArtist {
  verified: boolean
  banner?: string
  bio?: string
  topTracks: ApiTrack[]
  albums: ApiCollection[]
}

export type SearchResult = ApiTrack | ApiArtist | null

/** Hasil playlist murni dari katalog YouTube Music. */
export interface YtmPlaylistSummary {
  id: string
  playlistId: string
  title: string
  author: string
  trackCount: number
  coverUrl: string
  source: 'ytm'
}

export interface SearchResponse {
  query: string
  topResult: SearchResult
  songs: ApiTrack[]
  artists: ApiArtist[]
  collections: YtmPlaylistSummary[]
}

/** Satu lagu dari playlist YouTube Music: videoId asli, siap langsung distream. */
export interface YtmPlaylistTrack {
  videoId: string
  title: string
  artist: string
  duration: number
  coverUrl: string
}

export interface YtmPlaylistResponse {
  id: string
  playlistId: string
  title: string
  author: string
  description: string
  coverUrl: string
  trackCount: number
  tracks: YtmPlaylistTrack[]
  source: 'ytm'
  expiresAt: number
}

export interface HomeSection {
  id: string
  title: string
  subtitle: string
  tracks: ApiTrack[]
}

export interface HomeResponse {
  sections: HomeSection[]
}

/** Kategori Browse All: warna solid + satu foto sampul asli per kategori. */
export interface BrowseCategory {
  id: string
  title: string
  color: string
  coverUrl: string
  /** URL YouTube alternatif bila penyedia gambar utama gagal dimuat. */
  coverFallbackUrl: string
}

export interface BrowseCategoriesResponse {
  categories: BrowseCategory[]
  expiresAt: number
  total: number
  count: number
}

/** Satu halaman lagu kategori dari snapshot yang sudah difilter sesuai genre. */
export interface CategoryTracksResponse {
  id: string
  title: string
  color: string
  tracks: ApiTrack[]
  expiresAt: number
  /** Jumlah lagu di snapshot penuh; tidak berubah selama TTL cache. */
  totalTracks: number
  /** Jumlah lagu yang sudah terkirim sampai halaman ini. */
  totalLoaded: number
  hasMore: boolean
  nextCursor: string | null
  page: number
  limit: number
}

export interface StreamInfo {
  quality: AudioQuality
  codec: 'AAC' | 'Opus'
  mimeType: string
  bitrate: number
  estimatedBytes: number
  itag: number
  expiresAt: number
}

export interface WarmStreamResponse extends StreamInfo {
  warm: true
}

export interface SpotifyTrack {
  title: string
  artist: string
  durationMs: number
  coverUrl: string
}

export interface SpotifyPlaylist {
  id: string
  name: string
  coverUrl: string
  source: 'spotify_import'
  description?: string
  tracks: SpotifyTrack[]
}

export interface ResolvedTrack {
  videoId: string
  title: string
  artist: string
  duration: number
  thumbnail: string
}

/** Output suara sesi sambung perangkat: komputer atau ponsel. */
export type ConnectOutputTarget = 'host' | 'phone'

/** Perintah ringan yang dikirim ponsel ke komputer. */
export type ConnectCommandType = 'play' | 'pause' | 'next' | 'prev' | 'seek'

export interface ConnectSessionCommand {
  id: string
  type: ConnectCommandType
  value?: number
}

export interface ConnectSessionTrack {
  id: string
  videoId: string
  title: string
  artist: string
  coverUrl: string
  duration: number
}

/** State sinkronisasi ringan untuk satu ruang sambung perangkat. */
export interface ConnectSession {
  code: string
  hostName: string
  receiverName: string | null
  outputTarget: ConnectOutputTarget
  track: ConnectSessionTrack | null
  isPlaying: boolean
  positionSec: number
  updatedAt: number
  command?: ConnectSessionCommand | null
}

export interface ConnectSessionResponse {
  session: ConnectSession | null
  url?: string
}
