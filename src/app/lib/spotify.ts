import type { ApiTrack, SpotifyPlaylist } from '../../../shared/types'
import { usePlayerStore } from '../store/playerStore'
import { isYtimgArtwork, youtubeArtwork } from './artwork'
import { spotifyTrackKey } from './trackKey'

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/

/** Kembali berisi tautan/URI bila teks benar-benar playlist Spotify. */
export function spotifyPlaylistLink(value: string): string {
  const text = value.trim()
  if (!text) return ''
  if (/^spotify:playlist:[A-Za-z0-9]{22}$/.test(text)) return text
  try {
    const url = new URL(text)
    if (!/(^|\.)spotify\.com$/.test(url.hostname)) return ''
    return /^\/(?:embed\/)?playlist\/[A-Za-z0-9]{22}/.test(url.pathname) ? text : ''
  } catch {
    return ''
  }
}

export function isPlayableId(value: string | undefined): boolean {
  return typeof value === 'string' && VIDEO_ID.test(value)
}

export function trackNeedsResolve(track: ApiTrack): boolean {
  // Lagu perpustakaan lokal dan cache offline tidak punya pasangan online;
  // memaksa resolve hanya menambah permintaan jaringan yang tidak terpakai.
  if (track.localId || track.offlineReady) return false
  if (isPlayableId(track.videoId) || isPlayableId(track.id)) return false
  return Boolean(track.title && track.artist)
}

/**
 * Sampul individual diambil dari item lagu. Bila belum ada, cache sampul hasil
 * resolve dipakai sementara; resolver akan menyimpan thumbnail asli begitu
 * lagu dicocokkan ke audio YouTube Music / YouTube.
 */
export function importedTracks(playlist: SpotifyPlaylist): ApiTrack[] {
  const state = usePlayerStore.getState()
  const cache = state.coverCache ?? {}
  const resolved = state.spotifyCache ?? {}
  return playlist.tracks.map((track, index) => {
    const id = `spotify:${playlist.id}:${index}`
    const key = spotifyTrackKey({ title: track.title, artist: track.artist, duration: Math.round(track.durationMs / 1000) })
    const individual = track.coverUrl && track.coverUrl !== playlist.coverUrl
      ? track.coverUrl
      : cache[key] || cache[`id:${id}`] || ''
    const videoId = isPlayableId(resolved[key]) ? resolved[key] : undefined
    const artwork = youtubeArtwork(videoId) || individual || ''
    return {
      id,
      title: track.title,
      artist: track.artist,
      artists: track.artist.split(/\s*,\s*/).filter(Boolean),
      duration: Math.round(track.durationMs / 1000),
      thumbnail: artwork || playlist.coverUrl,
      coverUrl: artwork || undefined,
      videoId,
      source: 'spotify_import',
    }
  })
}

/** Sampul YouTube dari cache resolver dipakai ulang untuk lagu impor tersimpan. */
export function hydratedTracks(tracks: ApiTrack[]): ApiTrack[] {
  const state = usePlayerStore.getState()
  const cache = state.coverCache ?? {}
  const resolved = state.spotifyCache ?? {}
  let changed = false
  const next = tracks.map((track) => {
    if (track.source !== 'spotify_import') return track
    const key = spotifyTrackKey(track)
    const cachedId = isPlayableId(resolved[key]) ? resolved[key] : ''
    const cover = cache[key] || cache[`id:${track.id}`] || ''
    const videoId = isPlayableId(track.videoId) ? track.videoId : cachedId
    // Sampul 1:1 hasil hidrasi iTunes dipertahankan; thumbnail YouTube 4:3
    // hanya dipakai bila tidak ada sampul persegi yang tersimpan.
    const squareCover = cover && !isYtimgArtwork(cover) ? cover : ''
    const artwork = squareCover || youtubeArtwork(videoId) || cover
    if (!artwork) return track
    if (track.coverUrl === artwork && track.videoId === videoId) return track
    changed = true
    return { ...track, videoId, coverUrl: artwork, thumbnail: artwork }
  })
  return changed ? next : tracks
}

export { spotifyTrackKey }
