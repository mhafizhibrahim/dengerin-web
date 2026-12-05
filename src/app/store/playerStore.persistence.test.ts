import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiTrack } from '../../../shared/types'
import { getPersistenceHealth, resetPersistenceHealth } from '../lib/persistenceHealth'
import { flushPlayerPersistence, usePlayerStore } from './playerStore'

const STORAGE_KEY = 'dengerin-web-player-v1'

function track(index: number): ApiTrack {
  return {
    id: `track-${index}`,
    title: `Lagu ${index}`,
    artist: `Artis ${index}`,
    artists: [`Artis ${index}`],
    duration: 180,
    thumbnail: '',
    videoId: `video${index}`,
  }
}

function queue(count: number): ApiTrack[] {
  return Array.from({ length: count }, (_, index) => track(index))
}

describe('persistensi pemutar anti-spam', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
    resetPersistenceHealth()
    flushPlayerPersistence()
  })

  afterEach(() => {
    flushPlayerPersistence()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('menggabungkan 20 tick waktu dan antrean 1.000 lagu menjadi satu tulisan', () => {
    const setItem = vi.spyOn(localStorage, 'setItem')

    for (let index = 0; index < 20; index += 1) {
      usePlayerStore.getState().setCurrentTime(index)
    }
    usePlayerStore.setState({ queue: queue(1000) })

    expect(setItem).not.toHaveBeenCalled()

    vi.advanceTimersByTime(3999)
    expect(setItem).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)
    expect(setItem).toHaveBeenCalledTimes(1)

    const stored = localStorage.getItem(STORAGE_KEY)
    expect(stored).not.toBeNull()
    const parsed = JSON.parse(stored ?? '{}') as { state?: { queue?: unknown[] } }
    expect(parsed.state?.queue).toHaveLength(1000)
  })

  it('flush menulis segera dan tidak menggandakan tulisan setelah timer habis', () => {
    const setItem = vi.spyOn(localStorage, 'setItem')

    usePlayerStore.getState().setCurrentTime(42)
    flushPlayerPersistence()
    expect(setItem).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(5000)
    expect(setItem).toHaveBeenCalledTimes(1)
  })

  it('QuotaExceededError ditandai sebagai penyimpanan menurun, bukan crash', () => {
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      const error = new Error('Kapasitas penyimpanan penuh')
      error.name = 'QuotaExceededError'
      throw error
    })

    usePlayerStore.getState().setVolume(0.42)
    flushPlayerPersistence()

    const health = getPersistenceHealth()
    expect(health.persistenceDegraded).toBe(true)
    expect(health.reason).toBe('quota')
  })
})
