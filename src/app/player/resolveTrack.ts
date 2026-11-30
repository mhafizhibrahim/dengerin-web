import type { ApiTrack } from '../../../shared/types'
import { isOffline, isOfflineLikeError, resolveTrack } from '../lib/api'
import { youtubeArtwork } from '../lib/artwork'
import { trackNeedsResolve } from '../lib/spotify'
import { coverCacheKey, spotifyTrackKey } from '../lib/trackKey'
import { usePlayerStore } from '../store/playerStore'

const RESOLVE_TIMEOUT_MS = 12_000
const inFlight = new Map<string, Promise<{ videoId: string; thumbnail: string }>>()
const failed = new Set<string>()
const coverQueue: Array<() => void> = []
let coverActive = 0
const MAX_COVER_CONCURRENCY = 3

export interface ResolveOptions {
  /** videoId yang sudah terbukti gagal distream; server harus mencari kandidat lain. */
  exclude?: string
  /** Lewati cache resolve saat kandidat tersimpan terbukti buruk. */
  force?: boolean
  timeoutMs?: number
}

export interface ResolveOutcome {
  track: ApiTrack
  ok: boolean
  /** Gagal karena jaringan sedang tidak tersedia, bukan kandidat lagu buruk. */
  offline?: boolean
}

function resolveAbortSignal(timeoutMs: number): AbortSignal {
  if (typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(timeoutMs)
  const controller = new AbortController()
  window.setTimeout(() => controller.abort(), timeoutMs)
  return controller.signal
}

function pumpCoverQueue(): void {
  while (coverActive < MAX_COVER_CONCURRENCY && coverQueue.length > 0) {
    const job = coverQueue.shift()
    job?.()
  }
}

export function trackHasResolvedCover(track: ApiTrack, playlistCover?: string): boolean {
  const store = usePlayerStore.getState()
  const key = spotifyTrackKey(track)
  const cachedCover = store.coverCache?.[key] || store.coverCache?.[coverCacheKey(track)] || store.coverCache?.[`id:${track.id}`]
  if (cachedCover) return true
  const cover = track.coverUrl || track.thumbnail || ''
  if (!cover) return false
  // Lagu impor sudah menampilkan sampul Spotify/cached YouTube. Resolve penuh
  // hanya dilakukan saat lagu diputar, bukan hanya untuk memperbarui sampul.
  if (track.source === 'spotify_import') return true
  if (playlistCover && cover === playlistCover) return false
  return Boolean(track.coverUrl)
}

/**
 * Satu resolusi selalu memiliki batas waktu. Kegagalan jaringan, timeout, dan
 * respons null tidak boleh membiarkan spinner menyala tanpa batas.
 */
export async function tryResolve(track: ApiTrack, options: ResolveOptions = {}): Promise<ResolveOutcome> {
  if (!trackNeedsResolve(track)) return { track, ok: true }
  if (isOffline()) return { track, ok: false, offline: true }

  const key = spotifyTrackKey(track)
  const excluded = new Set((options.exclude ?? '').split(',').map((id) => id.trim()).filter(Boolean))
  if (!excluded.size && !options.force) {
    const state = usePlayerStore.getState()
    const cached = state.spotifyCache?.[key]
    if (cached && !excluded.has(cached)) {
      const stored = state.coverCache?.[key] || state.coverCache?.[coverCacheKey(track)] || ''
      const cover = youtubeArtwork(cached) || stored
      state.applyResolvedVideo(track.id, cached, cover || undefined)
      return {
        track: { ...track, videoId: cached, ...(cover ? { coverUrl: cover, thumbnail: cover } : {}) },
        ok: true,
      }
    }
    if (failed.has(key)) return { track, ok: false }
  }

  const attemptKey = `${key}|${options.exclude ?? ''}|${options.force ? 'force' : 'normal'}`
  let promise = inFlight.get(attemptKey)
  if (!promise) {
    promise = resolveTrack({
      title: track.title,
      artist: track.artist,
      duration: track.duration,
      ...(options.exclude ? { exclude: options.exclude } : {}),
      ...(options.force ? { force: true } : {}),
    }, resolveAbortSignal(options.timeoutMs ?? RESOLVE_TIMEOUT_MS)).then((result) => {
      if (!result.videoId || excluded.has(result.videoId)) {
        throw new Error('Resolver mengembalikan kandidat yang tidak layak.')
      }
      const state = usePlayerStore.getState()
      const cover = youtubeArtwork(result.videoId) || result.thumbnail
      state.setResolvedVideoId(key, result.videoId)
      state.applyResolvedVideo(track.id, result.videoId, cover)
      if (cover) state.setCoverCache(coverCacheKey(track), cover)
      return { videoId: result.videoId, thumbnail: cover }
    }).finally(() => {
      inFlight.delete(attemptKey)
    })
    inFlight.set(attemptKey, promise)
  }

  try {
    const result = await promise
    if (!result.videoId || excluded.has(result.videoId)) return { track, ok: false }
    failed.delete(key)
    return {
      track: {
        ...track,
        videoId: result.videoId,
        ...(result.thumbnail ? { coverUrl: result.thumbnail, thumbnail: result.thumbnail } : {}),
      },
      ok: true,
    }
  } catch (error) {
    // Putusnya jaringan bukan kandidat buruk: jangan racuni cache dan jangan
    // mematikan spinner, karena lagu sedang ditahan sampai koneksi kembali.
    if (isOfflineLikeError(error)) return { track, ok: false, offline: true }
    failed.add(key)
    const state = usePlayerStore.getState()
    if (state.isLoading && state.queue[state.index]?.id === track.id) state.setLoading(false)
    return { track, ok: false }
  }
}

export async function ensureResolved(track: ApiTrack, options: ResolveOptions = {}): Promise<ApiTrack> {
  return (await tryResolve(track, options)).track
}

export function queueResolveTrackCover(track: ApiTrack, playlistCover?: string): void {
  if (isOffline()) return
  if (trackHasResolvedCover(track, playlistCover)) return
  if (!track.title || !track.artist) return
  const key = spotifyTrackKey(track)
  if (failed.has(key) || [...inFlight.keys()].some((entry) => entry.startsWith(`${key}|`))) return

  coverQueue.push(() => {
    coverActive += 1
    void ensureResolved(track)
      .catch(() => undefined)
      .finally(() => {
        coverActive = Math.max(0, coverActive - 1)
        pumpCoverQueue()
      })
  })
  pumpCoverQueue()
}
