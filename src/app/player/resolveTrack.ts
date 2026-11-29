import type { ApiTrack } from '../../../shared/types'
import { resolveTrack } from '../lib/api'
import { youtubeArtwork } from '../lib/artwork'
import { trackNeedsResolve } from '../lib/spotify'
import { coverCacheKey, spotifyTrackKey } from '../lib/trackKey'
import { usePlayerStore } from '../store/playerStore'

const inFlight = new Map<string, Promise<{ videoId: string; thumbnail: string }>>()
const failed = new Set<string>()
const coverQueue: Array<() => void> = []
let coverActive = 0
const MAX_COVER_CONCURRENCY = 3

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

export async function ensureResolved(track: ApiTrack): Promise<ApiTrack> {
  if (!trackNeedsResolve(track)) return track

  const store = usePlayerStore.getState()
  const key = spotifyTrackKey(track)
  const cached = store.spotifyCache?.[key]
  if (cached) {
    const stored = store.coverCache?.[key] || store.coverCache?.[coverCacheKey(track)] || ''
    const cover = youtubeArtwork(cached) || stored
    store.applyResolvedVideo(track.id, cached, cover || undefined)
    return { ...track, videoId: cached, ...(cover ? { coverUrl: cover, thumbnail: cover } : {}) }
  }
  if (failed.has(key)) return track

  let promise = inFlight.get(key)
  if (!promise) {
    promise = resolveTrack({
      title: track.title,
      artist: track.artist,
      duration: track.duration,
    }).then((result) => {
      const state = usePlayerStore.getState()
      const cover = youtubeArtwork(result.videoId) || result.thumbnail
      state.setResolvedVideoId(key, result.videoId)
      state.applyResolvedVideo(track.id, result.videoId, cover)
      if (cover) state.setCoverCache(coverCacheKey(track), cover)
      return { videoId: result.videoId, thumbnail: cover }
    }).finally(() => {
      inFlight.delete(key)
    })
    inFlight.set(key, promise)
  }

  try {
    const result = await promise
    return { ...track, videoId: result.videoId, ...(result.thumbnail ? { coverUrl: result.thumbnail, thumbnail: result.thumbnail } : {}) }
  } catch {
    failed.add(key)
    return track
  }
}

export function queueResolveTrackCover(track: ApiTrack, playlistCover?: string): void {
  if (trackHasResolvedCover(track, playlistCover)) return
  if (!track.title || !track.artist) return
  const key = spotifyTrackKey(track)
  if (failed.has(key) || inFlight.has(key)) return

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
