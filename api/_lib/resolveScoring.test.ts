import { describe, expect, it } from 'vitest'
import {
  durationScore,
  isMusicVideo,
  isRejectedCandidate,
  isStudioAudio,
  negativeMarkers,
  normalizeArtist,
  normalizeTitle,
  primaryArtist,
  rankCandidates,
  scoreResolveCandidate,
  type ScorableTrack,
} from './resolveScoring'

const query = {
  title: 'Terbelah Jadi Dua',
  artist: 'Gloria Jessica, Ade Govinda',
  durationMs: 231_000,
}

function track(overrides: Partial<ScorableTrack>): ScorableTrack {
  return { title: 'Terbelah Jadi Dua', artist: 'Gloria Jessica', duration: 231, ...overrides }
}

describe('normalisasi judul dan artis', () => {
  it('membuang penanda kanal dan video dari judul', () => {
    expect(normalizeTitle('Gloria Jessica - Terbelah Jadi Dua (Official Music Video)')).toBe(
      'gloria jessica terbelah jadi dua',
    )
    expect(normalizeTitle('Terbelah Jadi Dua [Lyrics]')).toBe('terbelah jadi dua')
    expect(normalizeTitle('Terbelah Jadi Dua - Topic')).toBe('terbelah jadi dua')
  })

  it('membuang VEVO dan - Topic dari nama artis', () => {
    expect(normalizeArtist('Gloria Jessica - Topic')).toBe('gloria jessica')
    expect(normalizeArtist('Ade Govinda VEVO')).toBe('ade govinda')
  })

  it('mengambil artis utama sebelum pemisah kolaborasi', () => {
    expect(primaryArtist('Gloria Jessica, Ade Govinda')).toBe('gloria jessica')
    expect(primaryArtist('Ade Govinda feat. Gloria Jessica')).toBe('ade govinda')
    expect(primaryArtist('A & B x C')).toBe('a')
  })
})

describe('deteksi jenis audio', () => {
  it('mengenali audio studio dan kanal Topic', () => {
    expect(isStudioAudio(track({ title: 'Terbelah Jadi Dua (Official Audio)' }))).toBe(true)
    expect(isStudioAudio(track({ artist: 'Gloria Jessica - Topic' }))).toBe(true)
  })

  it('mengenali video musik resmi', () => {
    expect(isMusicVideo(track({ title: 'Terbelah Jadi Dua (Official Music Video)' }))).toBe(true)
  })
})

describe('penanda versi yang tidak diminta', () => {
  it('menandai cover, remix, sped up, dan versi live', () => {
    expect(negativeMarkers(track({ title: 'Terbelah Jadi Dua (Cover)' }), query)).toContain('cover')
    expect(negativeMarkers(track({ title: 'Terbelah Jadi Dua Remix' }), query)).toContain('remix')
    expect(negativeMarkers(track({ title: 'Terbelah Jadi Dua Sped Up' }), query)).toContain('sped up')
    expect(negativeMarkers(track({ title: 'Terbelah Jadi Dua Live' }), query)).toContain('live')
  })

  it('tidak menghukum versi yang memang diminta', () => {
    const coverQuery = { ...query, title: 'Terbelah Jadi Dua (Cover)' }
    expect(negativeMarkers(track({ title: 'Terbelah Jadi Dua (Cover)' }), coverQuery)).not.toContain('cover')
    const liveQuery = { ...query, title: 'Terbelah Jadi Dua Live' }
    expect(negativeMarkers(track({ title: 'Terbelah Jadi Dua Live' }), liveQuery)).not.toContain('live')
  })
})

describe('skor durasi', () => {
  it('memberi skor tinggi untuk selisih <= 6 detik', () => {
    expect(durationScore(231, 231_000).score).toBeGreaterThan(0)
    expect(durationScore(236, 231_000).reject).toBe(false)
  })

  it('memberi penalti sedang untuk selisih 7-15 detik', () => {
    expect(durationScore(240, 231_000).score).toBeLessThan(0)
    expect(durationScore(240, 231_000).reject).toBe(false)
  })

  it('menolak selisih lebih dari 20 detik', () => {
    const result = durationScore(275, 231_000)
    expect(result.reject).toBe(true)
    expect(result.score).toBeLessThan(-40)
  })
})

describe('skor kandidat resolve', () => {
  it('mengutamakan audio studio di atas video musik resmi', () => {
    const studio = track({ title: 'Terbelah Jadi Dua (Official Audio)', artist: 'Gloria Jessica - Topic' })
    const video = track({ title: 'Terbelah Jadi Dua (Official Music Video)', artist: 'Gloria Jessica' })
    expect(scoreResolveCandidate(studio, query)).toBeGreaterThan(scoreResolveCandidate(video, query))
  })

  it('menghukum cover dan sped up yang tidak diminta', () => {
    const original = track({})
    const cover = track({ title: 'Terbelah Jadi Dua (Cover)' })
    const sped = track({ title: 'Terbelah Jadi Dua Sped Up' })
    expect(scoreResolveCandidate(original, query)).toBeGreaterThan(scoreResolveCandidate(cover, query))
    expect(scoreResolveCandidate(original, query)).toBeGreaterThan(scoreResolveCandidate(sped, query))
  })

  it('menghukum durasi yang terlalu jauh', () => {
    const close = track({ duration: 232 })
    const far = track({ duration: 280 })
    expect(scoreResolveCandidate(close, query)).toBeGreaterThan(scoreResolveCandidate(far, query))
    expect(isRejectedCandidate(far, query)).toBe(true)
  })

  it('mengurutkan kandidat dengan audio studio terbaik di depan', () => {
    const video = track({ title: 'Terbelah Jadi Dua (Official Music Video)', duration: 232 })
    const cover = track({ title: 'Terbelah Jadi Dua (Cover)', duration: 231 })
    const studio = track({ title: 'Terbelah Jadi Dua (Official Audio)', artist: 'Gloria Jessica - Topic', duration: 231 })
    const ranked = rankCandidates([video, cover, studio], query)
    expect(ranked[0]).toBe(studio)
    expect(ranked.indexOf(cover)).toBeGreaterThan(ranked.indexOf(video))
  })
})
