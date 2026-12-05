import { describe, expect, it } from 'vitest'
import {
  categorySnapshotCacheKey,
  dedupeCategoryTracks,
  durationFromSearchItem,
  finalizeCategoryTracks,
  isGenericArtworkUrl,
  paginateCategorySnapshot,
  upgradeHdArtwork,
  type CategorySnapshot,
} from './musicApi.js'
import { BROWSE_CATEGORIES, categorySourcesFor, findBrowseCategory } from './browseCategories.js'
import type { ApiTrack } from '../../shared/types.js'

function makeSnapshot(total: number): CategorySnapshot {
  return {
    id: 'rock',
    title: 'Rock',
    color: '#8B1E3F',
    expiresAt: 1_700_000_000_000,
    tracks: Array.from({ length: total }, (_, index) => ({
      id: `video${index}`,
      videoId: `video${index}`,
      title: `Song ${index}`,
      artist: 'Fixture Band',
      artists: ['Fixture Band'],
      duration: 200,
      thumbnail: '',
    })),
  }
}

describe('paginateCategorySnapshot', () => {
  it('memotong snapshot penuh menjadi halaman dengan cursor stabil', () => {
    const snapshot = makeSnapshot(80)
    const first = paginateCategorySnapshot(snapshot, 1, 24)
    expect(first.tracks).toHaveLength(24)
    expect(first.tracks[0].id).toBe('video0')
    expect(first.totalTracks).toBe(80)
    expect(first.totalLoaded).toBe(24)
    expect(first.hasMore).toBe(true)
    expect(first.nextCursor).toBe('2')
    expect(first.page).toBe(1)

    const second = paginateCategorySnapshot(snapshot, Number(first.nextCursor), 24)
    expect(second.tracks[0].id).toBe('video24')
    expect(second.totalLoaded).toBe(48)

    const last = paginateCategorySnapshot(snapshot, 4, 24)
    expect(last.tracks).toHaveLength(8)
    expect(last.totalLoaded).toBe(80)
    expect(last.hasMore).toBe(false)
    expect(last.nextCursor).toBeNull()
  })

  it('halaman di luar rentang aman dan tidak mengulang lagu', () => {
    const snapshot = makeSnapshot(10)
    const beyond = paginateCategorySnapshot(snapshot, 9, 24)
    expect(beyond.tracks).toEqual([])
    expect(beyond.totalLoaded).toBe(10)
    expect(beyond.hasMore).toBe(false)

    const invalid = paginateCategorySnapshot(snapshot, Number.NaN, Number.NaN)
    expect(invalid.page).toBe(1)
    expect(invalid.limit).toBe(24)
  })

  it('membatasi limit ke rentang 1..50', () => {
    const snapshot = makeSnapshot(80)
    expect(paginateCategorySnapshot(snapshot, 1, 0).limit).toBe(24)
    expect(paginateCategorySnapshot(snapshot, 1, 999).limit).toBe(50)
    expect(paginateCategorySnapshot(snapshot, 1, 12).tracks).toHaveLength(12)
  })
})

describe('upgradeHdArtwork', () => {
  it('menaikkan sampul Google ke 544 px persegi', () => {
    const url = 'https://lh3.googleusercontent.com/abc=w60-h60-l90-rj'
    expect(upgradeHdArtwork(url)).toBe('https://lh3.googleusercontent.com/abc=w544-h544-l90-rj')
  })

  it('menaikkan thumbnail YouTube statis tanpa mengubah videoId', () => {
    expect(upgradeHdArtwork('https://i.ytimg.com/vi/abcdefghijk/default.jpg'))
      .toBe('https://i.ytimg.com/vi/abcdefghijk/sddefault.jpg')
    expect(upgradeHdArtwork('https://i.ytimg.com/vi/abcdefghijk/mqdefault.jpg'))
      .toBe('https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg')
    expect(upgradeHdArtwork('https://i.ytimg.com/vi/abcdefghijk/sddefault.jpg'))
      .toBe('https://i.ytimg.com/vi/abcdefghijk/sddefault.jpg')
  })

  it('membiarkan URL non-Google apa adanya', () => {
    expect(upgradeHdArtwork('https://cdn.example.com/art.jpg')).toBe('https://cdn.example.com/art.jpg')
  })
})

describe('isGenericArtworkUrl', () => {
  it('menolak avatar kanal dan gambar monogram', () => {
    expect(isGenericArtworkUrl('https://yt3.ggpht.com/avatar=s120')).toBe(true)
    expect(isGenericArtworkUrl('https://lh3.googleusercontent.com/a/default_avatar')).toBe(true)
    expect(isGenericArtworkUrl('https://example.com/letter_avatar.png')).toBe(true)
    expect(isGenericArtworkUrl('https://gstatic.com/youtube/media/ytm/images/x.jpg')).toBe(true)
    expect(isGenericArtworkUrl('')).toBe(true)
  })

  it('menerima sampul lagu Google dan YouTube Music', () => {
    expect(isGenericArtworkUrl('https://lh3.googleusercontent.com/album=w544-h544-l90-rj')).toBe(false)
    expect(isGenericArtworkUrl('https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg')).toBe(false)
  })
})

describe('categorySourcesFor', () => {
  it('memakai kueri sampul lebih dulu lalu seed resmi tanpa duplikat', () => {
    const def = findBrowseCategory('rock')
    expect(def).toBeTruthy()
    const sources = categorySourcesFor(def!)
    expect(sources[0].query).toBe(def!.coverQuery)
    expect(sources[0].kind).toBe('artist')
    expect(sources.some((source) => source.kind === 'curated' || source.kind === 'chart')).toBe(true)
    const unique = new Set(sources.map((source) => source.query.toLowerCase()))
    expect(unique.size).toBe(sources.length)
  })
})

function makeTrack(overrides: Partial<ApiTrack> & { id: string }): ApiTrack {
  const { id, artist, artists, ...rest } = overrides
  const resolvedArtist = artist ?? 'Fixture Artist'
  return {
    title: 'Fixture Song',
    duration: 200,
    thumbnail: '',
    ...rest,
    id,
    artist: resolvedArtist,
    artists: artists ?? [resolvedArtist],
  }
}

describe('dedupeCategoryTracks', () => {
  it('menyusutkan tiga versi lagu yang sama menjadi tepat satu', () => {
    const tracks = [
      makeTrack({ id: 'lB8ASupNtlw', title: 'everything u are', artist: 'Hindia', duration: 237 }),
      makeTrack({ id: 'Zq1Jg0H5fzc', title: 'everything u are', artist: 'Hindia', duration: 233 }),
      makeTrack({ id: 'pNNnrE_RSdE', title: 'Hindia – everything u are', artist: 'Hindia', duration: 247 }),
    ]
    const result = dedupeCategoryTracks(tracks)
    expect(result).toHaveLength(1)
    expect(result[0].title).toBe('everything u are')
  })

  it('tetap membuang videoId yang sama meski judulnya berbeda', () => {
    const tracks = [
      makeTrack({ id: 'sameVideo', title: 'Judul A', artist: 'Artis' }),
      makeTrack({ id: 'sameVideo', title: 'Judul B', artist: 'Artis' }),
    ]
    expect(dedupeCategoryTracks(tracks)).toHaveLength(1)
  })
})

describe('finalizeCategoryTracks', () => {
  it('membatasi maksimal dua lagu dari artis yang sama', () => {
    const def = findBrowseCategory('akustik')!
    const candidates = Array.from({ length: 5 }, (_, index) => ({
      track: makeTrack({ id: `solo-${index}`, title: `Lagu ${index}`, artist: 'Solo Artist' }),
      weight: 4,
    }))
    const result = finalizeCategoryTracks(candidates, def)
    expect(result.filter((track) => track.artist === 'Solo Artist')).toHaveLength(2)
  })

  it('menerima lagu dengan durasi tidak diketahui (0)', () => {
    const def = findBrowseCategory('charts')!
    const result = finalizeCategoryTracks([
      { track: makeTrack({ id: 'unknown-duration', title: 'Tanpa Durasi', artist: 'Metadata Kosong', duration: 0 }), weight: 3 },
    ], def)
    expect(result.map((track) => track.id)).toContain('unknown-duration')
  })

  it('memisahkan key cache dan daftar antar kategori', () => {
    const charts = findBrowseCategory('charts')!
    const akustik = findBrowseCategory('akustik')!
    const keys = BROWSE_CATEGORIES.map((category) => categorySnapshotCacheKey(category))
    expect(new Set(keys).size).toBe(BROWSE_CATEGORIES.length)
    expect(categorySnapshotCacheKey(charts)).toBe('charts')
    expect(categorySnapshotCacheKey(charts)).not.toBe(categorySnapshotCacheKey(akustik))

    const chartsTracks = finalizeCategoryTracks([
      { track: makeTrack({ id: 'chart-hit', title: 'Chart Hit', artist: 'Taylor Swift' }), weight: 5 },
    ], charts)
    const akustikTracks = finalizeCategoryTracks([
      { track: makeTrack({ id: 'akustik-hit', title: 'Akustik Hit', artist: 'Kunto Aji' }), weight: 5 },
    ], akustik)
    expect(chartsTracks.map((track) => track.id)).not.toEqual(akustikTracks.map((track) => track.id))
  })
})

describe('durationFromSearchItem', () => {
  it('membaca durasi lokal dari kolom "Artis • Lagu • 4.11"', () => {
    const item = {
      title: 'Sah!',
      artists: [],
      flex_columns: [
        { title: { text: 'Sah!' } },
        { title: { text: 'Bilal Indrajaya • Sah! • 4.11' } },
      ],
    }
    expect(durationFromSearchItem(item)).toBe(251)
  })

  it('membaca durasi format jam:menit dan detik langsung', () => {
    expect(durationFromSearchItem({
      duration: { text: '3:57' },
    })).toBe(237)
    expect(durationFromSearchItem({
      duration: { seconds: 246 },
    })).toBe(246)
  })
})
