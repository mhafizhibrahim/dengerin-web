import { describe, expect, it } from 'vitest'
import {
  timedLyricsToLrc,
  lyricsOverrideFor,
  lyricsOverrideStage,
  lyricaRequestUrl,
  parseLyricaPayload,
} from './lyricsSources'

describe('override lirik', () => {
  it('mengenali lagu Bleachers meski judul memakai apostrophe berbeda', () => {
    const override = lyricsOverrideFor({
      title: 'Merry Christmas, Please Don’t Call (Official Audio)',
      artist: 'Bleachers',
      duration: 217,
    })
    expect(override?.artist).toBe('Bleachers')
    expect(override?.duration).toBe(202)
  })

  it('tidak mengaktifkan override untuk lagu lain', () => {
    expect(lyricsOverrideFor({ title: 'Merry Christmas', artist: 'Bleachers' })).toBeNull()
    expect(lyricsOverrideFor({ title: "Merry Christmas, Please Don't Call", artist: 'Other' })).toBeNull()
  })

  it('memakai metadata kanonik dan info durasi tanpa menjadikannya syarat', () => {
    expect(lyricsOverrideStage({ title: "Merry Christmas, Please Don't Call", artist: 'Bleachers' })).toEqual({
      title: "Merry Christmas, Please Don't Call",
      artist: 'Bleachers',
      duration: 202,
    })
  })
})

describe('respons Lyrica', () => {
  it('mengubah timed_lyrics menjadi LRC ringan', () => {
    expect(timedLyricsToLrc([
      { text: 'baris satu', start_time: 5270 },
      { text: 'baris dua', start: 7230 },
    ])).toBe('[00:05.27]baris satu\n[00:07.23]baris dua')
  })

  it('menerima lirik polos dan synced tanpa menyentuh field AI', () => {
    const candidates = parseLyricaPayload({
      status: 'success',
      data: {
        title: 'Yellow',
        artist: 'Coldplay',
        lyrics: 'baris polos',
        translation: 'terjemahan',
        romanization: 'romanisasi',
      },
    }, { title: 'Yellow', artist: 'Coldplay' })

    expect(candidates).toEqual([{
      trackName: 'Yellow',
      artistName: 'Coldplay',
      duration: undefined,
      syncedLyrics: null,
      plainLyrics: 'baris polos',
    }])
  })

  it('menolak status gagal dan respons tanpa lirik', () => {
    expect(parseLyricaPayload({ status: 'error' }, { title: 'A', artist: 'B' })).toEqual([])
    expect(parseLyricaPayload({ status: 'success', data: { title: 'A', artist: 'B' } }, { title: 'A', artist: 'B' })).toEqual([])
  })
})

describe('URL Lyrica', () => {
  it('menambahkan endpoint hanya bila base URL kosong', () => {
    expect(lyricaRequestUrl('', { title: 'Yellow', artist: 'Coldplay' })).toBeNull()
    expect(lyricaRequestUrl('https://lyrica.example', { title: 'Yellow', artist: 'Coldplay' }))
      .toBe('https://lyrica.example/lyrics/?artist=Coldplay&song=Yellow&timestamps=true')
  })

  it('tidak pernah mengirim opsi translate, word, atau syllabus', () => {
    const url = lyricaRequestUrl('https://lyrica.example/lyrics/', {
      title: 'Merry Christmas, Please Don’t Call',
      artist: 'Bleachers',
    }) ?? ''
    expect(url).not.toMatch(/translate|romanize|word|syllab/i)
  })
})
