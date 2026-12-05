import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MAX_PLAYLIST_TRACKS, type ApiTrack } from '../../../shared/types'
import { getPersistenceHealth, resetPersistenceHealth } from '../lib/persistenceHealth'
import { flushPlayerPersistence, usePlayerStore } from './playerStore'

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

function record(count: number, prefix: string): Record<string, string> {
  return Object.fromEntries(
    Array.from({ length: count }, (_, index) => [`${prefix}-${index}`, `nilai-${index}`]),
  )
}

interface PersistedShape {
  queue: ApiTrack[]
  index: number
  history: ApiTrack[]
  spotifyCache: Record<string, string>
  coverCache: Record<string, string>
  playlistCovers: Record<string, string>
  isPlaying: boolean
  isLoading: boolean
  loadingStalled: boolean
  resumeTime: number
}

type Migrate = (persisted: unknown, version: number) => PersistedShape
type Merge = (persisted: unknown, current: unknown) => PersistedShape

function options() {
  return usePlayerStore.persist.getOptions()
}

function migrate(legacy: Record<string, unknown>): PersistedShape {
  return (options().migrate as unknown as Migrate)(legacy, 1)
}

function merge(legacy: Record<string, unknown>): PersistedShape {
  return (options().merge as unknown as Merge)(legacy, usePlayerStore.getState())
}

describe('playerStore persistence', () => {
  beforeEach(() => {
    localStorage.clear()
    resetPersistenceHealth()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    usePlayerStore.setState({ isPlaying: false, isLoading: false, loadingStalled: false })
  })

  it('tidak mempersistenkan cache sesi yang besar', () => {
    const partialize = options().partialize as unknown as (
      state: unknown,
      version: number,
    ) => Record<string, unknown>
    const partial = partialize({
      ...usePlayerStore.getState(),
      spotifyCache: { a: 'b' },
      coverCache: { c: 'd' },
      playlistCovers: { e: 'f' },
    }, 7)

    expect(partial).not.toHaveProperty('spotifyCache')
    expect(partial).not.toHaveProperty('coverCache')
    expect(partial).not.toHaveProperty('playlistCovers')
    expect(partial).toHaveProperty('queue')
    expect(partial).toHaveProperty('liked')
  })

  it('migrasi data lama menormalkan cache dan membatasi antrean', () => {
    const legacyQueue = Array.from({ length: MAX_PLAYLIST_TRACKS + 25 }, (_, index) => track(index))
    const migrated = migrate({
      queue: legacyQueue,
      index: legacyQueue.length - 1,
      spotifyCache: record(520, 'spotify'),
      coverCache: record(620, 'cover'),
      playlistCovers: record(210, 'playlist'),
      history: Array.from({ length: 60 }, (_, index) => track(index)),
      isPlaying: true,
      isLoading: true,
      loadingStalled: true,
      resumeTime: 42,
    })

    expect(migrated.queue).toHaveLength(MAX_PLAYLIST_TRACKS)
    expect(Object.keys(migrated.spotifyCache)).toHaveLength(500)
    expect(Object.keys(migrated.coverCache)).toHaveLength(600)
    expect(Object.keys(migrated.playlistCovers)).toHaveLength(200)
    expect(migrated.history).toHaveLength(50)
    expect(migrated.isPlaying).toBe(false)
    expect(migrated.isLoading).toBe(false)
    expect(migrated.loadingStalled).toBe(false)
    expect(migrated.resumeTime).toBe(42)
  })

  it('merge juga membatasi antrean dan mematikan status loading sementara', () => {
    const legacyQueue = Array.from({ length: MAX_PLAYLIST_TRACKS + 1 }, (_, index) => track(index))
    const merged = merge({
      queue: legacyQueue,
      index: 0,
      isPlaying: true,
      isLoading: true,
      loadingStalled: true,
      spotifyCache: record(510, 'spotify'),
    })

    expect(merged.queue).toHaveLength(MAX_PLAYLIST_TRACKS)
    expect(merged.isPlaying).toBe(false)
    expect(merged.isLoading).toBe(false)
    expect(merged.loadingStalled).toBe(false)
    expect(Object.keys(merged.spotifyCache)).toHaveLength(500)
  })

  it('menandai persistenceDegraded saat penyimpanan melempar QuotaExceededError', () => {
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw Object.assign(new Error('Kapasitas penyimpanan penuh'), { name: 'QuotaExceededError' })
    })

    usePlayerStore.setState((state) => ({ ...state, volume: 0.33 }))
    flushPlayerPersistence()

    const health = getPersistenceHealth()
    expect(health.persistenceDegraded).toBe(true)
    expect(health.reason).toBe('quota')
  })
})
