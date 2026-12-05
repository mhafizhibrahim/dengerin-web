import { describe, expect, it } from 'vitest'
import { parseLyrics, timestampToSeconds } from './lyrics'

describe('timestampToSeconds', () => {
  it('membaca tanpa pecahan sebagai 0 ms', () => {
    expect(timestampToSeconds('01', '02')).toBeCloseTo(62, 6)
  })

  it('membaca satu digit sebagai ratusan milidetik', () => {
    expect(timestampToSeconds('00', '01', '5')).toBeCloseTo(1.5, 6)
  })

  it('membaca dua digit sebagai puluhan milidetik', () => {
    expect(timestampToSeconds('00', '01', '25')).toBeCloseTo(1.25, 6)
  })

  it('membaca tiga digit sebagai milidetik', () => {
    expect(timestampToSeconds('00', '01', '125')).toBeCloseTo(1.125, 6)
  })
})

describe('parseLyrics', () => {
  it('mengurai semua format timestamp', () => {
    const result = parseLyrics([
      '[00:01]satu',
      '[00:02.5]dua',
      '[00:03.25]tiga',
      '[00:04.125]empat',
    ].join('\n'))
    expect(result.hasTiming).toBe(true)
    expect(result.lines.map((line) => line.time)).toEqual([1, 2.5, 3.25, 4.125])
  })

  it('memecah banyak timestamp pada satu baris secara kronologis', () => {
    const result = parseLyrics('[00:10.00][00:05.00]ulang')
    expect(result.lines.map((line) => line.time)).toEqual([5, 10])
    expect(result.lines.every((line) => line.text === 'ulang')).toBe(true)
  })

  it('menerapkan offset positif dan negatif', () => {
    expect(parseLyrics('[offset:+500]\n[00:01.00]baris').lines[0].time).toBeCloseTo(1.5, 6)
    expect(parseLyrics('[offset:-250]\n[00:01.00]baris').lines[0].time).toBeCloseTo(0.75, 6)
  })

  it('mengabaikan tag metadata', () => {
    const result = parseLyrics([
      '[ti:Judul]',
      '[ar:Artis]',
      '[al:Album]',
      '[by:Pembuat]',
      '[length:03:21]',
      '[00:01.00]baris asli',
    ].join('\n'))
    expect(result.lines).toHaveLength(1)
    expect(result.lines[0].text).toBe('baris asli')
  })

  it('jatuh ke lirik polos tanpa penanda waktu', () => {
    const result = parseLyrics('', '[ti:Judul]\nbaris satu\nbaris dua')
    expect(result.hasTiming).toBe(false)
    expect(result.lines.map((line) => line.text)).toEqual(['baris satu', 'baris dua'])
    expect(result.lines.every((line) => line.timed === false)).toBe(true)
  })

  it('mengembalikan kosong bila tidak ada lirik', () => {
    expect(parseLyrics(undefined, undefined).lines).toEqual([])
  })

  it('tidak membiarkan waktu negatif setelah offset', () => {
    expect(parseLyrics('[offset:-5000]\n[00:01.00]baris').lines[0].time).toBe(0)
  })
})
