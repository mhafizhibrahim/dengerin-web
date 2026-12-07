import { create } from 'zustand'
import {
  createJSONStorage,
  persist,
  type PersistStorage,
  type StorageValue,
} from 'zustand/middleware'
import type {
  ApiTrack as Track,
  AudioQuality,
  ConnectLinkState,
  ConnectOutputTarget,
  EqBands,
  EqPreset,
  LyricMotion,
  SleepTimerMode,
  YtmPlaylistResponse,
} from '../../../shared/types'
import {
  EQ_PRESETS,
  MAX_PLAYLIST_TRACKS,
  SLEEP_TIMER_MINUTES,
} from '../../../shared/types'
import { coverCacheKey, dedupeByIdentity, spotifyTrackKey, trackIdentity } from '../lib/trackKey'
import { describePersistenceError, markPersistenceDegraded } from '../lib/persistenceHealth'

/** Batas cache sesi; ketiganya tidak lagi ikut dipersist ke localStorage. */
const MAX_SPOTIFY_CACHE = 500
const MAX_COVER_CACHE = 600
const MAX_PLAYLIST_COVERS = 200

export type PanelMode = 'info' | 'queue' | 'connect'
export type RepeatMode = 'off' | 'all' | 'one'
export type ThemeMode = 'dark' | 'light' | 'frosted'

export interface LocalPlaylist {
  id: string
  name: string
  tracks: Track[]
  createdAt: number
  source?: 'local' | 'spotify_import' | 'ytm'
  spotifyId?: string
  ytmPlaylistId?: string
  description?: string
  coverUrl?: string
  pinned?: boolean
}

export interface CollectionBackup {
  liked: Track[]
  playlists: LocalPlaylist[]
  history: Track[]
  following: string[]
  spotifyCache: Record<string, string>
  coverCache?: Record<string, string>
  playlistCovers?: Record<string, string>
}

export interface PlaybackContext {
  name: string
  path: string
}

interface PlayerState {
  queue: Track[]
  index: number
  isPlaying: boolean
  isLoading: boolean
  /** Fase status loading: resolving = mencari sumber, loading = menunggu byte audio. */
  loadingPhase: 'idle' | 'resolving' | 'loading'
  /** true bila pemuatan melewati ambang aman; hanya status UI, stream tetap jalan. */
  loadingStalled: boolean
  /** Pesan ramah saat sumber gagal disiapkan; bukan kesalahan teknis mentah. */
  playbackError: string | null
  currentTime: number
  resumeTime: number
  duration: number
  bufferedRatio: number
  seekToken: number
  volume: number
  muted: boolean
  shuffle: boolean
  /** Permutasi indeks antrean yang dipakai bersama oleh next/prev/crossfade. */
  shuffleOrder: number[]
  repeat: RepeatMode
  quality: AudioQuality
  preResolve: boolean
  discordRpcEnabled: boolean
  crossfadeEnabled: boolean
  crossfadeSeconds: number
  /** Smart Automix: transisi equal-power berbasis BPM dan energi outro. */
  automixEnabled: boolean
  /** Canvas visualizer real-time di panel kanan. */
  visualizerEnabled: boolean
  /** Koreografi baris lirik; 'calm' dipaksakan saat reduced-motion. */
  lyricMotion: LyricMotion
  eqEnabled: boolean
  eqPreset: EqPreset
  eqBands: EqBands
  sleepTimerMode: SleepTimerMode
  sleepTimerEndAt: number | null
  connectCode: string
  connectHostName: string
  connectReceiverName: string | null
  connectOutputTarget: ConnectOutputTarget
  /** Menahan suara desktop sesaat saat output beralih dari ponsel agar tidak tumpang tindih. */
  connectOutputHold: boolean
  connectSinkId: string
  connectSinkLabel: string
  /** Status audio langsung dari desktop ke ponsel. */
  connectLinkState: ConnectLinkState
  connectRttMs: number | null
  connectHasTurn: boolean
  /** Pesan singkat (mis. ponsel terputus) yang ditampilkan di panel Connect. */
  connectNotice: string
  panelMode: PanelMode
  panelOpen: boolean
  sidebarCollapsed: boolean
  theme: ThemeMode
  liked: Track[]
  following: string[]
  playlists: LocalPlaylist[]
  history: Track[]
  spotifyCache: Record<string, string>
  coverCache: Record<string, string>
  playlistCovers: Record<string, string>
  contextName: string
  contextPath: string
  resumePending: boolean
  /** ID lagu yang baru mencapai akhir dan belum diganti; dipakai lirik. */
  endedTrackId: string | null

  playTrack: (track: Track, context?: Track[], playbackContext?: PlaybackContext) => void
  playQueue: (tracks: Track[], index?: number, playbackContext?: PlaybackContext) => void
  togglePlay: () => void
  setPlaying: (value: boolean) => void
  markTrackEnded: () => void
  next: (auto?: boolean) => void
  previous: () => void
  seek: (seconds: number) => void
  setCurrentTime: (seconds: number) => void
  setResumeTime: (seconds: number) => void
  clearResumePending: () => void
  setDuration: (seconds: number) => void
  setBufferedRatio: (ratio: number) => void
  setLoading: (value: boolean) => void
  setLoadingPhase: (phase: 'idle' | 'resolving' | 'loading') => void
  setLoadingStalled: (value: boolean) => void
  /** Pesan ramah saat sumber gagal disiapkan; ditampilkan bersama tombol Coba Lagi. */
  setPlaybackError: (message: string | null) => void
  setVolume: (value: number) => void
  toggleMute: () => void
  cycleRepeat: () => void
  setRepeat: (mode: RepeatMode) => void
  toggleShuffle: () => void
  setShuffle: (value: boolean) => void
  setPanel: (mode: PanelMode, open?: boolean) => void
  closePanel: () => void
  togglePanel: () => void
  setSidebarCollapsed: (value: boolean) => void
  setTheme: (value: ThemeMode) => void
  toggleLike: (track: Track) => void
  toggleFollow: (id: string) => void
  createPlaylist: (name?: string) => string
  addImportedPlaylist: (playlist: LocalPlaylist) => void
  /** Simpan playlist YTM ke koleksi; mengembalikan false bila sudah tersimpan. */
  saveYtmPlaylist: (playlist: YtmPlaylistResponse) => boolean
  renamePlaylist: (id: string, name: string) => void
  togglePinPlaylist: (id: string) => void
  deletePlaylist: (id: string) => void
  addToPlaylist: (id: string, track: Track) => void
  removeFromPlaylist: (id: string, trackId: string) => void
  addToQueue: (track: Track) => void
  removeFromQueue: (index: number) => void
  reorderQueue: (from: number, to: number) => void
  /** Ganti lagu aktif setelah crossfade tanpa membatalkan posisi audio baru. */
  advanceForCrossfade: (seconds: number, index?: number) => void
  recordHistory: (track: Track) => void
  clearHistory: () => void
  setResolvedVideoId: (key: string, videoId: string) => void
  applyResolvedVideo: (trackId: string, videoId: string, thumbnail?: string) => void
  /** Buang videoId gagal dari cache dan entri lagu supaya tidak dipakai ulang. */
  clearResolvedVideo: (trackId: string, videoId: string) => void
  setCoverCache: (key: string, coverUrl: string) => void
  /** Simpan artwork 1:1 hasil lookup ringan ke playlist, antrean, dan cache. */
  setTrackArtwork: (trackId: string, coverUrl: string) => void
  importBackup: (backup: CollectionBackup) => void
  setQuality: (value: AudioQuality) => void
  setPreResolve: (value: boolean) => void
  setDiscordRpcEnabled: (value: boolean) => void
  setCrossfadeEnabled: (value: boolean) => void
  setCrossfade: (seconds: number) => void
  setAutomixEnabled: (value: boolean) => void
  setVisualizerEnabled: (value: boolean) => void
  setLyricMotion: (value: LyricMotion) => void
  /** Tandai lagu yang tersedia offline di seluruh koleksi. */
  markOfflineTracks: (ids: string[]) => void
  setEqEnabled: (value: boolean) => void
  setEqPreset: (preset: EqPreset) => void
  setEqBand: (index: number, db: number) => void
  setSleepTimer: (mode: SleepTimerMode) => void
  clearSleepTimer: () => void
  setConnectReceiverName: (name: string | null) => void
  setConnectOutputTarget: (target: ConnectOutputTarget) => void
  setConnectOutputHold: (value: boolean) => void
  setConnectSink: (deviceId: string, label: string) => void
  setConnectLinkState: (value: ConnectLinkState) => void
  setConnectRtt: (value: number | null) => void
  setConnectHasTurn: (value: boolean) => void
  setConnectNotice: (message: string) => void
  /** Buat kode baru dan putuskan penerima lama. */
  regenerateConnectCode: () => void
}

function pushHistory(history: Track[], track: Track): Track[] {
  const key = trackIdentity(track)
  const existing = history.find((item) => trackIdentity(item) === key)
  const merged: Track = existing
    ? {
        ...existing,
        ...track,
        thumbnail: track.thumbnail || existing.thumbnail,
        coverUrl: track.coverUrl || existing.coverUrl,
        videoId: track.videoId || existing.videoId,
      }
    : track
  return [merged, ...history.filter((item) => trackIdentity(item) !== key)].slice(0, 50)
}

function dedupePlaylists(playlists: LocalPlaylist[]): LocalPlaylist[] {
  const seenIds = new Set<string>()
  const seenSpotify = new Set<string>()
  const seenYtm = new Set<string>()
  return playlists.filter((playlist) => {
    if (seenIds.has(playlist.id)) return false
    seenIds.add(playlist.id)
    if (playlist.spotifyId) {
      if (seenSpotify.has(playlist.spotifyId)) return false
      seenSpotify.add(playlist.spotifyId)
    }
    if (playlist.ytmPlaylistId) {
      if (seenYtm.has(playlist.ytmPlaylistId)) return false
      seenYtm.add(playlist.ytmPlaylistId)
    }
    return true
  })
}

function normalizeRecord(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object') return {}
  const result: Record<string, string> = {}
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === 'string' && item) result[key] = item
  }
  return result
}

/** Pertahankan entri terbaru; kunci yang sudah ada dipindah ke urutan akhir (LRU). */
function rememberRecord(
  record: Record<string, string>,
  updates: Record<string, string>,
  max: number,
): Record<string, string> {
  const next = { ...record }
  for (const [key, value] of Object.entries(updates)) {
    delete next[key]
    next[key] = value
  }
  const keys = Object.keys(next)
  if (keys.length > max) {
    for (const key of keys.slice(0, keys.length - max)) delete next[key]
  }
  return next
}

function capRecord(record: Record<string, string>, max: number): Record<string, string> {
  const keys = Object.keys(record)
  if (keys.length <= max) return record
  const next: Record<string, string> = {}
  for (const key of keys.slice(keys.length - max)) next[key] = record[key]
  return next
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

function makeConnectCode(): string {
  return String(100000 + Math.floor(Math.random() * 900000))
}

function clampTime(seconds: unknown): number {
  return typeof seconds === 'number' && Number.isFinite(seconds) ? Math.max(0, seconds) : 0
}

function clampIndex(index: unknown, length: number): number {
  if (length <= 0) return 0
  const value = typeof index === 'number' && Number.isFinite(index) ? Math.round(index) : 0
  return Math.max(0, Math.min(value, length - 1))
}

function normalizeQueueTracks(value: unknown): Track[] {
  const tracks = Array.isArray(value) ? value.filter((item): item is Track => Boolean(item && typeof item === 'object' && 'id' in item)) : []
  return tracks.slice(0, MAX_PLAYLIST_TRACKS)
}

function capTracks(tracks: Track[]): Track[] {
  return tracks.length > MAX_PLAYLIST_TRACKS ? tracks.slice(0, MAX_PLAYLIST_TRACKS) : tracks
}

function clampDb(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(-12, Math.min(12, Math.round(value)))
    : 0
}

function normalizeEqBands(value: unknown): EqBands {
  const source = Array.isArray(value) ? value : EQ_PRESETS.flat
  return [clampDb(source[0]), clampDb(source[1]), clampDb(source[2]), clampDb(source[3]), clampDb(source[4])]
}

function isEqPreset(value: unknown): value is EqPreset {
  return value === 'flat' || value === 'bass_boost' || value === 'vocal'
    || value === 'pop' || value === 'rock' || value === 'lofi' || value === 'custom'
}

function isSleepMode(value: unknown): value is SleepTimerMode {
  return value === 'off' || value === '15m' || value === '30m'
    || value === '45m' || value === '60m' || value === 'end_of_track'
}

function normalizeSleep(modeValue: unknown, endValue: unknown): { mode: SleepTimerMode; endAt: number | null } {
  const mode = isSleepMode(modeValue) ? modeValue : 'off'
  if (mode === 'off' || mode === 'end_of_track') return { mode, endAt: null }
  const endAt = typeof endValue === 'number' && Number.isFinite(endValue) && endValue > Date.now()
    ? endValue
    : null
  return endAt ? { mode, endAt } : { mode: 'off', endAt: null }
}

function isAudioQuality(value: unknown): value is AudioQuality {
  return value === 'standard' || value === 'saver' || value === 'lossless'
}

function normalizeLyricMotion(value: unknown): LyricMotion {
  return value === 'calm' ? 'calm' : 'focus'
}

function normalizeAudioSettings(state: Partial<PlayerState>): Partial<PlayerState> {
  const sleep = normalizeSleep(state.sleepTimerMode, state.sleepTimerEndAt)
  return {
    quality: isAudioQuality(state.quality) ? state.quality : 'standard',
    discordRpcEnabled: typeof state.discordRpcEnabled === 'boolean' ? state.discordRpcEnabled : true,
    crossfadeEnabled: typeof state.crossfadeEnabled === 'boolean' ? state.crossfadeEnabled : false,
    crossfadeSeconds: Number.isFinite(state.crossfadeSeconds)
      ? Math.max(0, Math.min(12, Math.round(state.crossfadeSeconds as number)))
      : 0,
    automixEnabled: typeof state.automixEnabled === 'boolean' ? state.automixEnabled : false,
    visualizerEnabled: typeof state.visualizerEnabled === 'boolean' ? state.visualizerEnabled : true,
    lyricMotion: normalizeLyricMotion(state.lyricMotion),
    eqEnabled: typeof state.eqEnabled === 'boolean' ? state.eqEnabled : false,
    eqPreset: isEqPreset(state.eqPreset) ? state.eqPreset : 'flat',
    eqBands: normalizeEqBands(state.eqBands),
    sleepTimerMode: sleep.mode,
    sleepTimerEndAt: sleep.endAt,
  }
}

function normalizeConnectSettings(state: Partial<PlayerState>): Partial<PlayerState> {
  const code = typeof state.connectCode === 'string' && /^\d{6}$/.test(state.connectCode)
    ? state.connectCode
    : makeConnectCode()
  return {
    connectCode: code,
    connectHostName: 'soniv Desktop',
    connectReceiverName: null,
    connectOutputTarget: state.connectOutputTarget === 'phone' ? 'phone' : 'host',
    connectSinkId: typeof state.connectSinkId === 'string' ? state.connectSinkId : '',
    connectSinkLabel: typeof state.connectSinkLabel === 'string' ? state.connectSinkLabel : '',
    connectLinkState: 'idle',
    connectRttMs: null,
    connectHasTurn: false,
    connectNotice: '',
  }
}

/** Penulisan localStorage digabung agar `timeupdate` tidak memicu ribuan tulis. */
const PERSIST_DEBOUNCE_MS = 4000
const PERSIST_KEY = 'dengerin-web-player-v1'

let pendingWriter: (() => void) | null = null

/**
 * Tulis perubahan pemutar yang tertunda sekarang juga. Dipakai saat pause,
 * pindah lagu, sembunyikan tab, dan sebelum jendela ditutup.
 */
export function flushPlayerPersistence(): void {
  pendingWriter?.()
}

/**
 * Koleksi sangat besar tetap bisa dipakai walau penyimpanan browser penuh.
 * Tulis dibatasi satu kali per ±4 detik; event siklus hidup memaksa flush.
 */
function createSafeStorage<T>(): PersistStorage<T> {
  const storage = createJSONStorage<T>(() => localStorage)
  let timer: number | null = null
  let pending: { name: string; value: StorageValue<T> } | null = null

  const write = (name: string, value: StorageValue<T>) => {
    try {
      storage?.setItem(name, value)
    } catch (error) {
      // Jangan telan diam-diam: UI/Developer Panel perlu tahu penyimpanan menurun.
      const failure = describePersistenceError(error)
      markPersistenceDegraded(failure.reason, failure.detail)
    }
  }

  const flush = () => {
    if (timer !== null) {
      window.clearTimeout(timer)
      timer = null
    }
    const next = pending
    pending = null
    if (next) write(next.name, next.value)
  }

  const schedule = (name: string, value: StorageValue<T>) => {
    pending = { name, value }
    if (timer !== null) return
    timer = window.setTimeout(() => {
      timer = null
      const next = pending
      pending = null
      if (next) write(next.name, next.value)
    }, PERSIST_DEBOUNCE_MS)
  }

  pendingWriter = flush
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', flush)
    window.addEventListener('beforeunload', flush)
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flush()
    })
  }

  return {
    getItem: (name) => {
      try {
        return storage?.getItem(name) ?? null
      } catch {
        return null
      }
    },
    setItem: schedule,
    removeItem: (name) => {
      if (pending?.name === name) pending = null
      try {
        storage?.removeItem(name)
      } catch {
        // Penyimpanan tidak tersedia; tidak ada yang perlu dibersihkan.
      }
    },
  }
}

/** Indeks natural 0..n-1; dipakai saat shuffle mati atau order belum tersedia. */
function naturalOrder(length: number): number[] {
  return Array.from({ length }, (_, index) => index)
}

function isShuffleOrderValid(value: unknown, length: number): value is number[] {
  if (!Array.isArray(value) || value.length !== length) return false
  const seen = new Set<number>()
  for (const item of value) {
    if (typeof item !== 'number' || !Number.isInteger(item) || item < 0 || item >= length) return false
    if (seen.has(item)) return false
    seen.add(item)
  }
  return true
}

/**
 * Fisher-Yates dengan lagu aktif sebagai elemen pertama. Urutan disimpan di
 * store, bukan diacak ulang setiap navigasi, sehingga next/prev/crossfade/resolve
 * selalu melihat lagu berikutnya yang sama.
 */
export function buildShuffleOrder(length: number, firstIndex = 0): number[] {
  if (length <= 0) return []
  const order = naturalOrder(length)
  const first = clampIndex(firstIndex, length)
  const position = order.indexOf(first)
  if (position > 0) {
    order[position] = order[0]
    order[0] = first
  }
  for (let index = length - 1; index > 1; index -= 1) {
    const swap = 1 + Math.floor(Math.random() * index)
    const value = order[index]
    order[index] = order[swap]
    order[swap] = value
  }
  return order
}

/** Order tersimpan hanya dipakai bila benar-benar permutasi antrean yang sah. */
export function normalizeShuffleOrder(
  value: unknown,
  length: number,
  firstIndex = 0,
  shuffle = true,
): number[] {
  if (!shuffle || length <= 0) return []
  if (isShuffleOrderValid(value, length)) return [...value]
  return buildShuffleOrder(length, firstIndex)
}

function playbackOrder(state: PlayerState): number[] {
  if (!state.shuffle) return naturalOrder(state.queue.length)
  if (isShuffleOrderValid(state.shuffleOrder, state.queue.length)) return state.shuffleOrder
  return naturalOrder(state.queue.length)
}

/**
 * Selektor tunggal untuk lagu berikutnya. `auto` membedakan akhir lagu dari
 * tombol next: repeat-one hanya mengulang saat dipicu otomatis.
 */
export function selectNextIndex(
  state: PlayerState,
  options: { auto?: boolean } = {},
): number | null {
  const length = state.queue.length
  if (!length) return null
  if (options.auto && state.repeat === 'one') return state.index
  const order = playbackOrder(state)
  const position = order.indexOf(state.index)
  if (position >= 0 && position + 1 < order.length) return order[position + 1]
  if (state.repeat === 'all') return order[0] ?? null
  return null
}

/** Selektor tunggal untuk previous; repeat-all membungkus ke elemen terakhir order. */
export function selectPreviousIndex(state: PlayerState): number | null {
  const length = state.queue.length
  if (!length) return null
  const order = playbackOrder(state)
  const position = order.indexOf(state.index)
  if (position > 0) return order[position - 1]
  if (state.repeat === 'all') return order[order.length - 1] ?? null
  return null
}

/** Patch perpindahan lagu tanpa membangun ulang shuffleOrder. */
function commitQueueIndex(state: PlayerState, index: number): Partial<PlayerState> {
  const target = clampIndex(index, state.queue.length)
  return {
    index: target,
    currentTime: 0,
    resumeTime: 0,
    resumePending: false,
    bufferedRatio: 0,
    seekToken: state.seekToken + 1,
    isPlaying: true,
    isLoading: true,
    loadingPhase: 'loading',
    loadingStalled: false,
    playbackError: null,
    duration: state.queue[target]?.duration ?? 0,
    endedTrackId: null,
  }
}

export const usePlayerStore = create<PlayerState>()(
  persist(
    (set, get) => ({
      queue: [],
      index: 0,
      isPlaying: false,
      isLoading: false,
      loadingPhase: 'idle',
      loadingStalled: false,
      playbackError: null,
      currentTime: 0,
      resumeTime: 0,
      duration: 0,
      bufferedRatio: 0,
      seekToken: 0,
      volume: 0.72,
      muted: false,
      shuffle: false,
      shuffleOrder: [],
      repeat: 'off',
      quality: 'standard',
      preResolve: true,
      discordRpcEnabled: true,
      crossfadeEnabled: false,
      crossfadeSeconds: 0,
      automixEnabled: false,
      visualizerEnabled: true,
      lyricMotion: 'focus',
      eqEnabled: false,
      eqPreset: 'flat',
      eqBands: [...EQ_PRESETS.flat],
      sleepTimerMode: 'off',
      sleepTimerEndAt: null,
      connectCode: makeConnectCode(),
      connectHostName: 'soniv Desktop',
      connectReceiverName: null,
      connectOutputTarget: 'host',
      connectOutputHold: false,
      connectSinkId: '',
      connectSinkLabel: '',
      connectLinkState: 'idle',
      connectRttMs: null,
      connectHasTurn: false,
      connectNotice: '',
      panelMode: 'info',
      panelOpen: true,
      sidebarCollapsed: false,
      theme: 'dark',
      liked: [],
      following: [],
      playlists: [],
      history: [],
      spotifyCache: {},
      coverCache: {},
      playlistCovers: {},
      contextName: '',
      contextPath: '',
      resumePending: false,
      endedTrackId: null,

      playTrack: (track, context, playbackContext) => {
        const source = capTracks(context?.length ? context : [track])
        const found = source.findIndex((item) => item.id === track.id)
        const index = found >= 0 ? found : 0
        const queue = found >= 0 ? source : [track, ...source]
        const current = get()
        const alreadyPlaying = current.isPlaying && current.queue[current.index]?.id === queue[index]?.id
        set((state) => ({
          queue,
          index,
          currentTime: 0,
          resumeTime: 0,
          resumePending: false,
          bufferedRatio: 0,
          seekToken: state.seekToken + 1,
          isPlaying: true,
          isLoading: alreadyPlaying ? state.isLoading : true,
          loadingPhase: alreadyPlaying ? state.loadingPhase : 'loading',
          loadingStalled: alreadyPlaying ? state.loadingStalled : false,
          playbackError: null,
          duration: queue[index]?.duration ?? track.duration ?? 0,
          shuffleOrder: state.shuffle ? buildShuffleOrder(queue.length, index) : [],
          contextName: playbackContext?.name ?? state.contextName,
          contextPath: playbackContext?.path ?? state.contextPath,
          endedTrackId: null,
        }))
      },

      playQueue: (tracks, index = 0, playbackContext) => {
        if (!tracks.length) return
        const capped = capTracks(tracks)
        const safeIndex = Math.max(0, Math.min(index, capped.length - 1))
        const current = get()
        const alreadyPlaying = current.isPlaying && current.queue[current.index]?.id === capped[safeIndex]?.id
        set((state) => ({
          queue: capped,
          index: safeIndex,
          currentTime: 0,
          resumeTime: 0,
          resumePending: false,
          bufferedRatio: 0,
          seekToken: state.seekToken + 1,
          isPlaying: true,
          isLoading: alreadyPlaying ? state.isLoading : true,
          loadingPhase: alreadyPlaying ? state.loadingPhase : 'loading',
          loadingStalled: alreadyPlaying ? state.loadingStalled : false,
          playbackError: null,
          duration: capped[safeIndex]?.duration ?? 0,
          shuffleOrder: state.shuffle ? buildShuffleOrder(capped.length, safeIndex) : [],
          contextName: playbackContext?.name ?? state.contextName,
          contextPath: playbackContext?.path ?? state.contextPath,
          endedTrackId: null,
        }))
      },

      togglePlay: () => set((state) => ({
        isPlaying: !state.isPlaying,
        endedTrackId: !state.isPlaying ? null : state.endedTrackId,
      })),
      setPlaying: (value) => set((state) => ({
        isPlaying: value,
        endedTrackId: value ? null : state.endedTrackId,
      })),
      markTrackEnded: () => set((state) => ({
        endedTrackId: state.queue[state.index]?.id ?? null,
      })),

      next: (auto = false) => {
        const state = get()
        if (!state.queue.length) return
        if (auto && state.repeat === 'one') {
          set((current) => commitQueueIndex(current, current.index))
          return
        }
        const nextIndex = selectNextIndex(state)
        if (nextIndex === null) {
          set((current) => ({
            isPlaying: false,
            currentTime: 0,
            resumeTime: 0,
            resumePending: false,
            bufferedRatio: 0,
            endedTrackId: current.queue[current.index]?.id ?? null,
          }))
          return
        }
        set((current) => commitQueueIndex(current, nextIndex))
      },

      previous: () => {
        const state = get()
        if (!state.queue.length) return
        if (state.currentTime > 3) {
          state.seek(0)
          return
        }
        const previousIndex = selectPreviousIndex(state)
        if (previousIndex === null || previousIndex === state.index) {
          state.seek(0)
          return
        }
        set((current) => commitQueueIndex(current, previousIndex))
      },

      seek: (seconds) => set((state) => {
        const currentTime = clampTime(seconds)
        return {
          currentTime,
          resumeTime: currentTime,
          seekToken: state.seekToken + 1,
          endedTrackId: null,
        }
      }),
      setCurrentTime: (seconds) => set({ currentTime: clampTime(seconds) }),
      setResumeTime: (seconds) => set({ resumeTime: clampTime(seconds) }),
      clearResumePending: () => set({ resumePending: false }),
      setDuration: (seconds) => set({ duration: clampTime(seconds) }),
      setBufferedRatio: (ratio) => set({
        bufferedRatio: Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0,
      }),
      setLoading: (value) => set(value
        ? { isLoading: true, loadingPhase: 'loading' }
        : { isLoading: false, loadingPhase: 'idle', loadingStalled: false }),
      setLoadingPhase: (phase) => set(phase === 'idle'
        ? { isLoading: false, loadingPhase: 'idle', loadingStalled: false }
        : { isLoading: true, loadingPhase: phase }),
      setLoadingStalled: (value) => set({ loadingStalled: Boolean(value) }),
      setPlaybackError: (message) => set({
        playbackError: message?.trim() ? message.trim().slice(0, 160) : null,
      }),

      setVolume: (value) => {
        const volume = Math.max(0, Math.min(1, value))
        set({ volume, muted: volume === 0 ? true : false })
      },
      toggleMute: () => set((state) => ({ muted: !state.muted })),
      cycleRepeat: () => set((state) => ({
        repeat: state.repeat === 'off' ? 'all' : state.repeat === 'all' ? 'one' : 'off',
      })),
      setRepeat: (mode) => set({
        repeat: mode === 'all' || mode === 'one' ? mode : 'off',
        endedTrackId: null,
      }),
      toggleShuffle: () => set((state) => {
        const shuffle = !state.shuffle
        return {
          shuffle,
          shuffleOrder: shuffle ? buildShuffleOrder(state.queue.length, state.index) : [],
        }
      }),
      setShuffle: (value) => set((state) => {
        const shuffle = Boolean(value)
        if (shuffle === state.shuffle) return state
        return {
          shuffle,
          shuffleOrder: shuffle ? buildShuffleOrder(state.queue.length, state.index) : [],
        }
      }),

      setPanel: (mode, open = true) => set({ panelMode: mode, panelOpen: open }),
      closePanel: () => set({ panelOpen: false }),
      togglePanel: () => set((state) => ({ panelOpen: !state.panelOpen })),
      setSidebarCollapsed: (value) => set({ sidebarCollapsed: value }),
      setTheme: (value) => set({ theme: value }),

      toggleLike: (track) => set((state) => {
        const exists = state.liked.some((item) => item.id === track.id)
        return {
          liked: exists ? state.liked.filter((item) => item.id !== track.id) : [track, ...state.liked],
        }
      }),

      toggleFollow: (id) => set((state) => ({
        following: state.following.includes(id)
          ? state.following.filter((item) => item !== id)
          : [id, ...state.following],
      })),

      createPlaylist: (name) => {
        const id = makeId('pl')
        set((state) => ({
          playlists: [
            {
              id,
              name: name?.trim() || `Playlist Baru ${state.playlists.length + 1}`,
              tracks: [],
              createdAt: Date.now(),
            },
            ...state.playlists,
          ],
        }))
        return id
      },

      addImportedPlaylist: (playlist) => set((state) => {
        const coverKey = playlist.spotifyId || playlist.id
        const existing = state.playlists.find((item) => (
          item.id === playlist.id
          || Boolean(playlist.spotifyId && item.spotifyId === playlist.spotifyId)
        ))
        // Re-sync tidak boleh menghapus sampul playlist lama bila respons baru kosong.
        const preservedCover = playlist.coverUrl
          || existing?.coverUrl
          || state.playlistCovers?.[coverKey]
          || ''
        const next: LocalPlaylist = {
          ...playlist,
          coverUrl: preservedCover || undefined,
          tracks: capTracks(playlist.tracks),
        }
        return {
          playlists: dedupePlaylists([next, ...state.playlists]),
          playlistCovers: rememberRecord(
            state.playlistCovers ?? {},
            { [coverKey]: preservedCover },
            MAX_PLAYLIST_COVERS,
          ),
        }
      }),

      saveYtmPlaylist: (playlist) => {
        const state = get()
        const id = `ytm-${playlist.playlistId}`
        if (state.playlists.some((item) => item.ytmPlaylistId === playlist.playlistId || item.id === id)) return false
        const tracks: Track[] = capTracks(playlist.tracks.map((track) => ({
          id: track.videoId,
          videoId: track.videoId,
          title: track.title,
          artist: track.artist,
          artists: [track.artist],
          duration: track.duration,
          thumbnail: track.coverUrl,
          coverUrl: track.coverUrl,
          source: 'ytm',
        })))
        set({
          playlists: dedupePlaylists([{
            id,
            name: playlist.title,
            tracks,
            createdAt: Date.now(),
            source: 'ytm',
            ytmPlaylistId: playlist.playlistId,
            coverUrl: playlist.coverUrl,
            description: playlist.author,
          }, ...state.playlists]),
          playlistCovers: rememberRecord(
            state.playlistCovers ?? {},
            { [id]: playlist.coverUrl },
            MAX_PLAYLIST_COVERS,
          ),
        })
        return true
      },

      renamePlaylist: (id, name) => set((state) => ({
        playlists: state.playlists.map((playlist) => playlist.id === id
          ? { ...playlist, name: name.trim() || playlist.name }
          : playlist),
      })),

      togglePinPlaylist: (id) => set((state) => ({
        playlists: state.playlists.map((playlist) => playlist.id === id
          ? { ...playlist, pinned: !playlist.pinned }
          : playlist),
      })),

      deletePlaylist: (id) => set((state) => ({
        playlists: state.playlists.filter((playlist) => playlist.id !== id),
      })),

      addToPlaylist: (id, track) => set((state) => ({
        playlists: state.playlists.map((playlist) => {
          if (playlist.id !== id) return playlist
          if (playlist.tracks.length >= MAX_PLAYLIST_TRACKS) return playlist
          if (playlist.tracks.some((item) => item.id === track.id)) return playlist
          return { ...playlist, tracks: [...playlist.tracks, track] }
        }),
      })),

      removeFromPlaylist: (id, trackId) => set((state) => ({
        playlists: state.playlists.map((playlist) => playlist.id === id
          ? { ...playlist, tracks: playlist.tracks.filter((item) => item.id !== trackId) }
          : playlist),
      })),

      addToQueue: (track) => set((state) => {
        if (state.queue.length >= MAX_PLAYLIST_TRACKS || state.queue.some((item) => item.id === track.id)) {
          return state
        }
        const queue = [...state.queue, track]
        const nextIndex = queue.length - 1
        return {
          queue,
          shuffleOrder: state.shuffle
            ? [...normalizeShuffleOrder(state.shuffleOrder, state.queue.length, state.index), nextIndex]
            : [],
        }
      }),

      removeFromQueue: (index) => set((state) => {
        if (index === state.index || index < 0 || index >= state.queue.length) return state
        const queue = state.queue.filter((_, position) => position !== index)
        // Menghapus lagu sebelum lagu aktif menggeser posisi aktif ke kiri.
        const nextIndex = index < state.index ? state.index - 1 : state.index
        const shuffleOrder = state.shuffle
          ? normalizeShuffleOrder(state.shuffleOrder, state.queue.length, state.index)
            .filter((position) => position !== index)
            .map((position) => (position > index ? position - 1 : position))
          : []
        return { queue, index: nextIndex, shuffleOrder }
      }),

      reorderQueue: (from, to) => set((state) => {
        if (from === to || from < 0 || to < 0 || from >= state.queue.length || to >= state.queue.length) return state
        const queue = [...state.queue]
        const [moved] = queue.splice(from, 1)
        queue.splice(to, 0, moved)
        let index = state.index
        if (from === index) index = to
        else if (from < index && to >= index) index -= 1
        else if (from > index && to <= index) index += 1
        // Posisi lama dipetakan dengan aturan geser yang sama seperti queue,
        // sehingga permutasi shuffle tetap menunjuk lagu yang sama.
        const remap = (position: number): number => {
          if (position === from) return to
          if (from < position && position <= to) return position - 1
          if (to <= position && position < from) return position + 1
          return position
        }
        const shuffleOrder = state.shuffle
          ? normalizeShuffleOrder(state.shuffleOrder, state.queue.length, state.index).map(remap)
          : []
        return { queue, index, shuffleOrder }
      }),

      advanceForCrossfade: (seconds, index) => set((state) => {
        const target = typeof index === 'number' ? clampIndex(index, state.queue.length) : selectNextIndex(state)
        if (target === null || target === state.index) return state
        const time = clampTime(seconds)
        return {
          index: target,
          currentTime: time,
          resumeTime: time,
          resumePending: false,
          bufferedRatio: 0,
          isLoading: false,
          loadingPhase: 'idle',
          loadingStalled: false,
          endedTrackId: null,
        }
      }),

      recordHistory: (track) => set((state) => ({
        history: pushHistory(state.history, track),
      })),

      clearHistory: () => set({ history: [] }),

      setResolvedVideoId: (key, videoId) => set((state) => ({
        spotifyCache: rememberRecord(state.spotifyCache ?? {}, { [key]: videoId }, MAX_SPOTIFY_CACHE),
      })),

      setCoverCache: (key, coverUrl) => set((state) => ({
        coverCache: rememberRecord(state.coverCache ?? {}, { [key]: coverUrl }, MAX_COVER_CACHE),
      })),

      setTrackArtwork: (trackId, coverUrl) => set((state) => {
        if (!coverUrl) return state
        const cacheUpdates: Record<string, string> = {}
        const patch = (track: Track): Track => {
          if (track.id !== trackId) return track
          cacheUpdates[coverCacheKey(track)] = coverUrl
          cacheUpdates[`id:${trackId}`] = coverUrl
          return { ...track, coverUrl, thumbnail: coverUrl }
        }
        return {
          queue: state.queue.map(patch),
          liked: state.liked.map(patch),
          history: state.history.map(patch),
          playlists: state.playlists.map((playlist) => ({
            ...playlist,
            tracks: playlist.tracks.map(patch),
          })),
          coverCache: rememberRecord(state.coverCache ?? {}, cacheUpdates, MAX_COVER_CACHE),
        }
      }),

      applyResolvedVideo: (trackId, videoId, thumbnail) => set((state) => {
        const playlistId = /^spotify:([^:]+):/.exec(trackId)?.[1] ?? ''
        const playlistCover = playlistId ? (state.playlistCovers ?? {})[playlistId] || '' : ''
        const cacheUpdates: Record<string, string> = {}
        const patch = (track: Track): Track => {
          if (track.id !== trackId) return track
          // Jangan ganti sampul persegi hasil hidrasi (mis. iTunes/Spotify)
          // dengan thumbnail YouTube 4:3 saat lagu diputar.
          const existingIsYoutube = (track.coverUrl || '').includes('i.ytimg.com')
          const needsCover = Boolean(thumbnail) && thumbnail !== track.coverUrl
            && (!track.coverUrl || !track.thumbnail || (Boolean(playlistCover) && track.thumbnail === playlistCover)
              || (track.source === 'spotify_import' && existingIsYoutube))
          if (needsCover && thumbnail) {
            cacheUpdates[coverCacheKey(track)] = thumbnail
            cacheUpdates[`id:${trackId}`] = thumbnail
            return { ...track, videoId, coverUrl: thumbnail, thumbnail }
          }
          return { ...track, videoId }
        }
        return {
          queue: state.queue.map(patch),
          liked: state.liked.map(patch),
          history: state.history.map(patch),
          playlists: state.playlists.map((playlist) => ({
            ...playlist,
            tracks: playlist.tracks.map(patch),
          })),
          coverCache: Object.keys(cacheUpdates).length
            ? rememberRecord(state.coverCache ?? {}, cacheUpdates, MAX_COVER_CACHE)
            : state.coverCache,
        }
      }),

      clearResolvedVideo: (trackId, videoId) => set((state) => {
        const current = state.queue.find((track) => track.id === trackId)
          ?? state.playlists.flatMap((playlist) => playlist.tracks).find((track) => track.id === trackId)
        const key = current ? spotifyTrackKey(current) : ''
        const spotifyCache: Record<string, string> = {}
        for (const [cacheKey, cachedId] of Object.entries(state.spotifyCache ?? {})) {
          if (cachedId !== videoId && cacheKey !== key && cacheKey !== `id:${trackId}`) {
            spotifyCache[cacheKey] = cachedId
          }
        }
        const patch = (track: Track): Track => track.id === trackId
          ? { ...track, videoId: undefined }
          : track
        return {
          queue: state.queue.map(patch),
          liked: state.liked.map(patch),
          history: state.history.map(patch),
          playlists: state.playlists.map((playlist) => ({
            ...playlist,
            tracks: playlist.tracks.map(patch),
          })),
          spotifyCache: capRecord(spotifyCache, MAX_SPOTIFY_CACHE),
        }
      }),

      importBackup: (backup) => set(() => ({
        liked: Array.isArray(backup.liked) ? dedupeByIdentity(backup.liked) : [],
        playlists: Array.isArray(backup.playlists)
          ? dedupePlaylists(backup.playlists).map((playlist) => ({ ...playlist, tracks: capTracks(playlist.tracks) }))
          : [],
        history: Array.isArray(backup.history) ? dedupeByIdentity(backup.history).slice(0, 50) : [],
        following: Array.isArray(backup.following) ? backup.following : [],
        spotifyCache: capRecord(normalizeRecord(backup.spotifyCache), MAX_SPOTIFY_CACHE),
        coverCache: capRecord(normalizeRecord(backup.coverCache), MAX_COVER_CACHE),
        playlistCovers: capRecord(normalizeRecord(backup.playlistCovers), MAX_PLAYLIST_COVERS),
      })),

      setQuality: (value) => set({ quality: value }),
      setPreResolve: (value) => set({ preResolve: value }),
      setDiscordRpcEnabled: (value) => set({ discordRpcEnabled: Boolean(value) }),

      setCrossfadeEnabled: (value) => set({ crossfadeEnabled: Boolean(value) }),
      setCrossfade: (seconds) => set({
        crossfadeSeconds: Number.isFinite(seconds) ? Math.max(0, Math.min(12, Math.round(seconds))) : 0,
      }),
      setAutomixEnabled: (value) => set({ automixEnabled: Boolean(value) }),
      setVisualizerEnabled: (value) => set({ visualizerEnabled: Boolean(value) }),
      setLyricMotion: (value) => set({ lyricMotion: normalizeLyricMotion(value) }),

      markOfflineTracks: (ids) => set((state) => {
        const ready = new Set(ids)
        const all = [
          ...state.queue,
          ...state.liked,
          ...state.history,
          ...state.playlists.flatMap((playlist) => playlist.tracks),
        ]
        const changed = all.some((track) => Boolean(track.offlineReady) !== ready.has(track.videoId ?? track.id))
        if (!changed) return state
        const patch = (track: Track): Track => {
          const offline = ready.has(track.videoId ?? track.id)
          if (Boolean(track.offlineReady) === offline) return track
          return { ...track, offlineReady: offline }
        }
        const nextQueue = state.queue.map(patch)
        const nextLiked = state.liked.map(patch)
        const nextHistory = state.history.map(patch)
        const nextPlaylists = state.playlists.map((playlist) => ({
          ...playlist,
          tracks: playlist.tracks.map(patch),
        }))
        return {
          queue: nextQueue,
          liked: nextLiked,
          history: nextHistory,
          playlists: nextPlaylists,
        }
      }),
      setEqEnabled: (value) => set({ eqEnabled: Boolean(value) }),
      setEqPreset: (preset) => set((state) => ({
        eqPreset: preset,
        eqBands: preset === 'custom' ? state.eqBands : [...EQ_PRESETS[preset]],
      })),
      setEqBand: (index, db) => set((state) => {
        if (index < 0 || index > 4) return state
        const eqBands = [...state.eqBands] as EqBands
        eqBands[index] = clampDb(db)
        return { eqBands, eqPreset: 'custom' as EqPreset }
      }),
      setSleepTimer: (mode) => {
        const minutes = mode === 'off' || mode === 'end_of_track' ? 0 : SLEEP_TIMER_MINUTES[mode]
        set({
          sleepTimerMode: mode,
          sleepTimerEndAt: minutes > 0 ? Date.now() + minutes * 60_000 : null,
        })
      },
      clearSleepTimer: () => set({ sleepTimerMode: 'off', sleepTimerEndAt: null }),
      setConnectReceiverName: (name) => set({
        connectReceiverName: name?.trim() ? name.trim().slice(0, 60) : null,
      }),
      setConnectOutputTarget: (target) => set({ connectOutputTarget: target === 'phone' ? 'phone' : 'host' }),
      setConnectOutputHold: (value) => set({ connectOutputHold: Boolean(value) }),
      setConnectSink: (deviceId, label) => set({
        connectSinkId: deviceId,
        connectSinkLabel: label.slice(0, 80),
      }),
      setConnectLinkState: (value) => set({ connectLinkState: value }),
      setConnectRtt: (value) => set({
        connectRttMs: typeof value === 'number' && Number.isFinite(value)
          ? Math.max(0, Math.round(value))
          : null,
      }),
      setConnectHasTurn: (value) => set({ connectHasTurn: Boolean(value) }),
      setConnectNotice: (message) => set({ connectNotice: message.slice(0, 160) }),
      regenerateConnectCode: () => set({
        connectCode: makeConnectCode(),
        connectReceiverName: null,
        connectOutputTarget: 'host',
        connectOutputHold: false,
        connectLinkState: 'idle',
        connectRttMs: null,
        connectNotice: '',
      }),
    }),
    {
      name: PERSIST_KEY,
      version: 8,
      storage: createSafeStorage(),
      partialize: (state) => ({
        queue: state.queue,
        index: state.index,
        resumeTime: state.resumeTime,
        duration: state.duration,
        volume: state.volume,
        muted: state.muted,
        shuffle: state.shuffle,
        shuffleOrder: state.shuffleOrder,
        repeat: state.repeat,
        quality: state.quality,
        preResolve: state.preResolve,
        discordRpcEnabled: state.discordRpcEnabled,
        crossfadeEnabled: state.crossfadeEnabled,
        crossfadeSeconds: state.crossfadeSeconds,
        automixEnabled: state.automixEnabled,
        visualizerEnabled: state.visualizerEnabled,
        lyricMotion: state.lyricMotion,
        eqEnabled: state.eqEnabled,
        eqPreset: state.eqPreset,
        eqBands: state.eqBands,
        sleepTimerMode: state.sleepTimerMode,
        sleepTimerEndAt: state.sleepTimerEndAt,
        connectCode: state.connectCode,
        connectOutputTarget: state.connectOutputTarget,
        connectSinkId: state.connectSinkId,
        connectSinkLabel: state.connectSinkLabel,
        sidebarCollapsed: state.sidebarCollapsed,
        theme: state.theme,
        liked: state.liked,
        following: state.following,
        playlists: state.playlists,
        history: state.history,
        contextName: state.contextName,
        contextPath: state.contextPath,
      }),
      merge: (persisted, current) => {
        const state = (persisted ?? {}) as Partial<PlayerState>
        const queue = normalizeQueueTracks(state.queue)
        const index = clampIndex(state.index, queue.length)
        const track = queue[index]
        const currentTime = clampTime(state.resumeTime ?? state.currentTime)
        const duration = clampTime(state.duration) || clampTime(track?.duration)
        const shuffle = state.shuffle === true
        return {
          ...current,
          ...state,
          ...normalizeAudioSettings(state),
          ...normalizeConnectSettings(state),
          theme: state.theme === 'light' || state.theme === 'frosted' ? state.theme : 'dark',
          queue,
          index,
          shuffle,
          shuffleOrder: normalizeShuffleOrder(state.shuffleOrder, queue.length, index, shuffle),
          isPlaying: false,
          isLoading: false,
          loadingPhase: 'idle',
          loadingStalled: false,
          currentTime,
          resumeTime: currentTime,
          duration,
          bufferedRatio: 0,
          seekToken: 0,
          resumePending: Boolean(track && currentTime > 0),
          history: Array.isArray(state.history) ? dedupeByIdentity(state.history).slice(0, 50) : [],
          playlists: Array.isArray(state.playlists) ? dedupePlaylists(state.playlists) : [],
          spotifyCache: capRecord(normalizeRecord(state.spotifyCache), MAX_SPOTIFY_CACHE),
          coverCache: capRecord(normalizeRecord(state.coverCache), MAX_COVER_CACHE),
          playlistCovers: capRecord(normalizeRecord(state.playlistCovers), MAX_PLAYLIST_COVERS),
          contextName: typeof state.contextName === 'string' ? state.contextName : '',
          contextPath: typeof state.contextPath === 'string' ? state.contextPath : '',
        } as PlayerState
      },
      migrate: (persisted) => {
        const state = (persisted ?? {}) as Partial<PlayerState>
        const queue = normalizeQueueTracks(state.queue)
        const index = clampIndex(state.index, queue.length)
        const currentTime = clampTime(state.resumeTime ?? state.currentTime)
        const shuffle = state.shuffle === true
        return {
          ...state,
          ...normalizeAudioSettings(state),
          ...normalizeConnectSettings(state),
          theme: state.theme === 'light' || state.theme === 'frosted' ? state.theme : 'dark',
          queue,
          index,
          shuffle,
          shuffleOrder: normalizeShuffleOrder(state.shuffleOrder, queue.length, index, shuffle),
          isPlaying: false,
          isLoading: false,
          loadingPhase: 'idle',
          loadingStalled: false,
          currentTime,
          resumeTime: currentTime,
          duration: clampTime(state.duration),
          bufferedRatio: 0,
          seekToken: 0,
          resumePending: Boolean(queue[index] && currentTime > 0),
          history: Array.isArray(state.history) ? dedupeByIdentity(state.history).slice(0, 50) : [],
          playlists: Array.isArray(state.playlists) ? dedupePlaylists(state.playlists) : [],
          spotifyCache: capRecord(normalizeRecord(state.spotifyCache), MAX_SPOTIFY_CACHE),
          coverCache: capRecord(normalizeRecord(state.coverCache), MAX_COVER_CACHE),
          playlistCovers: capRecord(normalizeRecord(state.playlistCovers), MAX_PLAYLIST_COVERS),
          contextName: typeof state.contextName === 'string' ? state.contextName : '',
          contextPath: typeof state.contextPath === 'string' ? state.contextPath : '',
        } as PlayerState
      },
    },
  ),
)

export function selectCurrentTrack(state: PlayerState): Track | null {
  return state.queue[state.index] ?? null
}
