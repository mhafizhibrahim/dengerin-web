import { describe, expect, it } from 'vitest'
import {
  isGenericArtworkUrl,
  paginateCategorySnapshot,
  upgradeHdArtwork,
  type CategorySnapshot,
} from './musicApi.js'
import { categorySourcesFor, findBrowseCategory } from './browseCategories.js'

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
