import { describe, expect, it } from 'vitest'
import { customLyricResult } from './customLyrics'

describe('customLyricResult', () => {
  it('membaca lirik polos dari input manual', () => {
    const result = customLyricResult('baris satu\nbaris dua')
    expect(result.hasTiming).toBe(false)
    expect(result.lines.map((line) => line.text)).toEqual(['baris satu', 'baris dua'])
  })

  it('membaca LRC dari input manual', () => {
    const result = customLyricResult('[00:05.50]baris satu\n[00:10.25]baris dua')
    expect(result.hasTiming).toBe(true)
    expect(result.lines.map((line) => line.time)).toEqual([5.5, 10.25])
  })
})
