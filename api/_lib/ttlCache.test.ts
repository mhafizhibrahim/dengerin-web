import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TtlCache } from './ttlCache'

interface Entry {
  expiresAt: number
  value: string
}

function entry(value: string, expiresAt: number): Entry {
  return { value, expiresAt }
}

describe('TtlCache', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(1_000_000)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('membatasi jumlah entri dengan urutan LRU', () => {
    const cache = new TtlCache<Entry>(2, 60_000)
    cache.set('a', entry('A', Date.now() + 60_000))
    cache.set('b', entry('B', Date.now() + 60_000))
    // Membaca `a` menjadikannya paling baru; `b` kini yang paling lama.
    expect(cache.get('a')?.value).toBe('A')
    cache.set('c', entry('C', Date.now() + 60_000))

    expect(cache.size).toBe(2)
    expect(cache.get('b')).toBeUndefined()
    expect(cache.get('a')?.value).toBe('A')
    expect(cache.get('c')?.value).toBe('C')
  })

  it('membuang entri yang melewati TTL saat dibaca', () => {
    const cache = new TtlCache<Entry>(5, 60_000)
    cache.set('short', entry('S', Date.now() + 500))
    cache.set('long', entry('L', Date.now() + 5_000))

    vi.advanceTimersByTime(600)

    expect(cache.get('short')).toBeUndefined()
    expect(cache.get('long')?.value).toBe('L')
    expect(cache.size).toBe(1)
  })

  it('memotong expiresAt ke batas TTL cache meski pemanggil lupa', () => {
    const cache = new TtlCache<Entry>(5, 1_000)
    cache.set('salah', entry('X', Date.now() + 999_999))

    vi.advanceTimersByTime(1_100)

    expect(cache.get('salah')).toBeUndefined()
    expect(cache.size).toBe(0)
  })

  it('menyapu entri kedaluwarsa dan menghapus kunci tertentu', () => {
    const cache = new TtlCache<Entry>(5, 60_000)
    cache.set('a', entry('A', Date.now() + 100))
    cache.set('b', entry('B', Date.now() + 5_000))
    cache.set('c', entry('C', Date.now() + 5_000))

    vi.advanceTimersByTime(200)
    cache.sweep()

    expect(cache.size).toBe(2)
    expect(cache.get('a')).toBeUndefined()

    cache.delete('b')
    expect(cache.size).toBe(1)
    expect(cache.get('b')).toBeUndefined()
    expect(cache.get('c')?.value).toBe('C')
  })
})
