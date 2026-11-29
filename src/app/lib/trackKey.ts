import type { ApiTrack } from '../../../shared/types'

export function normalizeTrackText(value: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

/** Kunci deduplikasi lintas sumber: judul + artis, bukan id penyedia. */
export function trackIdentity(track: Pick<ApiTrack, 'title' | 'artist'>): string {
  return `${normalizeTrackText(track.title)}::${normalizeTrackText(track.artist)}`
}

export function spotifyTrackKey(track: Pick<ApiTrack, 'title' | 'artist' | 'duration'>): string {
  return `${normalizeTrackText(track.artist)}|${normalizeTrackText(track.title)}|${Math.round(track.duration)}`
}

export function coverCacheKey(track: ApiTrack): string {
  return spotifyTrackKey(track)
}

export function dedupeByIdentity<T extends Pick<ApiTrack, 'title' | 'artist'>>(tracks: T[]): T[] {
  const seen = new Set<string>()
  return tracks.filter((track) => {
    const key = trackIdentity(track)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
