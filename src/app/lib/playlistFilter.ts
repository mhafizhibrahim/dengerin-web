import type { ApiTrack as Track } from '../../../shared/types'

export type PlaylistSort = 'original' | 'title' | 'artist' | 'duration-asc' | 'duration-desc'

export const PLAYLIST_SORT_LABELS: Record<PlaylistSort, string> = {
  original: 'Urutan Asli',
  title: 'Judul (A–Z)',
  artist: 'Artis (A–Z)',
  'duration-asc': 'Durasi (Terpendek)',
  'duration-desc': 'Durasi (Terlama)',
}

const collator = new Intl.Collator('id', { numeric: true, sensitivity: 'base' })

/** Filter instan + sortir; urutan asli selalu menjadi penentu akhir yang stabil. */
export function filterAndSortTracks(tracks: Track[], query: string, sort: PlaylistSort): Track[] {
  const needle = query.trim().toLocaleLowerCase('id')
  const rows = tracks
    .map((track, index) => ({ track, index }))
    .filter(({ track }) => {
      if (!needle) return true
      const haystack = `${track.title} ${track.artist} ${(track.artists ?? []).join(' ')}`.toLocaleLowerCase('id')
      return haystack.includes(needle)
    })

  if (sort !== 'original') {
    rows.sort((left, right) => {
      let result = 0
      if (sort === 'title') result = collator.compare(left.track.title, right.track.title)
      else if (sort === 'artist') result = collator.compare(left.track.artist, right.track.artist)
      else if (sort === 'duration-asc') result = left.track.duration - right.track.duration
      else if (sort === 'duration-desc') result = right.track.duration - left.track.duration
      return result || left.index - right.index
    })
  }

  return rows.map(({ track }) => track)
}
