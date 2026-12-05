import { describe, expect, it } from 'vitest'
import {
  isLyricsCandidateCompatible,
  lyricsSearchQueries,
  pickBestLyrics,
  type LyricsCandidate,
} from './lyricsMatch'

const query = {
  title: 'Terbelah Jadi Dua (Official Audio)',
  artist: 'Gloria Jessica, Ade Govinda',
  duration: 231,
}

function candidate(overrides: Partial<LyricsCandidate>): LyricsCandidate {
  return {
    trackName: 'Terbelah Jadi Dua',
    artistName: 'Gloria Jessica, Ade Govinda',
    duration: 231,
    syncedLyrics: '[00:01.00]baris',
    plainLyrics: 'baris',
    ...overrides,
  }
}

describe('kompatibilitas kandidat lirik', () => {
  it('menerima judul dan artis utama yang cocok', () => {
    expect(isLyricsCandidateCompatible(candidate({}), query)).toBe(true)
  })

  it('menolak lagu lain meskipun durasinya sama', () => {
    expect(isLyricsCandidateCompatible(candidate({ trackName: 'Lagu Lain' }), query)).toBe(false)
  })

  it('menolak artis yang sama sekali berbeda', () => {
    expect(isLyricsCandidateCompatible(candidate({ artistName: 'Penyanyi Lain' }), query)).toBe(false)
  })

  it('menolak durasi yang melenceng lebih dari 20 detik', () => {
    expect(isLyricsCandidateCompatible(candidate({ duration: 260 }), query)).toBe(false)
  })

  it('tetap menerima artis utama saja tanpa kolaborator', () => {
    expect(isLyricsCandidateCompatible(candidate({ artistName: 'Gloria Jessica' }), query)).toBe(true)
  })
})

describe('pemilihan kandidat lirik', () => {
  it('mengutamakan syncedLyrics di atas plainLyrics', () => {
    const plain = candidate({ id: 1, syncedLyrics: '', plainLyrics: 'polos' })
    const synced = candidate({ id: 2, syncedLyrics: '[00:01.00]sinkron' })
    expect(pickBestLyrics([plain, synced], query)?.id).toBe(2)
  })

  it('memilih synced terdekat dengan durasi audio, bukan hasil pertama', () => {
    const first = candidate({ id: 1, duration: 246, syncedLyrics: '[00:01.00] jauh' })
    const nearest = candidate({ id: 2, duration: 230, syncedLyrics: '[00:01.00] dekat' })
    expect(pickBestLyrics([first, nearest], query)?.id).toBe(2)
  })

  it('mengembalikan null bila tidak ada kandidat yang aman', () => {
    expect(pickBestLyrics([candidate({ trackName: 'Lagu Lain' })], query)).toBeNull()
  })

  it('mengabaikan instrumental', () => {
    expect(pickBestLyrics([candidate({ instrumental: true })], query)).toBeNull()
  })
})

describe('kueri pencarian bertahap', () => {
  it('mencoba exact penuh, lalu artis utama, lalu judul murni', () => {
    const queries = lyricsSearchQueries(query)
    expect(queries[0]).toEqual({ title: 'terbelah jadi dua', artist: 'gloria jessica ade govinda', exact: true })
    expect(queries.some((item) => item.artist === 'gloria jessica')).toBe(true)
    expect(queries[queries.length - 1]).toEqual({ title: 'terbelah jadi dua', artist: '', exact: false })
  })
})
