import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiTrack, ResolvedTrack } from '../../../shared/types'

vi.mock('../lib/api', () => ({
  isOffline: vi.fn(() => false),
  isOfflineLikeError: vi.fn(() => false),
  resolveTrack: vi.fn(),
}))

import * as api from '../lib/api'
import { usePlayerStore } from '../store/playerStore'
import {
  ensureResolved,
  queueResolveTrackCover,
  resetResolveFailures,
  tryResolve,
} from './resolveTrack'

const resolveTrackMock = vi.mocked(api.resolveTrack)
const isOfflineMock = vi.mocked(api.isOffline)
const isOfflineLikeErrorMock = vi.mocked(api.isOfflineLikeError)

const FAILURE_TTL_MS = 2.5 * 60 * 1000

function track(overrides: Partial<ApiTrack> = {}): ApiTrack {
  return {
    id: 'spotify:playlist:0',
    title: 'Lagu Impor',
    artist: 'Artis Impor',
    artists: ['Artis Impor'],
    duration: 200,
    thumbnail: '',
    ...overrides,
  }
}

function resetStore(): void {
  usePlayerStore.setState({
    queue: [],
    index: 0,
    isPlaying: false,
    isLoading: false,
    spotifyCache: {},
    coverCache: {},
  })
}

function flush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

function resolvedCandidate(videoId = 'dQw4w9WgXcQ'): ResolvedTrack {
  return {
    videoId,
    title: 'Lagu Impor',
    artist: 'Artis Impor',
    duration: 200,
    thumbnail: 'https://img/cover',
  }
}

beforeEach(() => {
  localStorage.clear()
  resetStore()
  resetResolveFailures()
  resolveTrackMock.mockReset()
  isOfflineMock.mockReturnValue(false)
  isOfflineLikeErrorMock.mockReturnValue(false)
  // AbortSignal.timeout asli membuat timer nyata; pakai signal statis agar
  // pengujian deterministik dan tidak meninggalkan timer.
  vi.spyOn(AbortSignal, 'timeout').mockReturnValue(new AbortController().signal)
})

afterEach(() => {
  vi.restoreAllMocks()
  resetResolveFailures()
})

describe('tryResolve failure cache', () => {
  it('kegagalan play dicatat dan menahan percobaan berikutnya selama TTL', async () => {
    const items = track()
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000)
    resolveTrackMock.mockRejectedValueOnce(new Error('tidak ada kandidat'))

    const first = await tryResolve(items)
    expect(first.ok).toBe(false)
    expect(resolveTrackMock).toHaveBeenCalledTimes(1)

    // Masih dalam TTL: resolver tidak dipanggil lagi.
    const second = await tryResolve(items)
    expect(second.ok).toBe(false)
    expect(resolveTrackMock).toHaveBeenCalledTimes(1)

    // Lewat TTL: penanda kedaluwarsa dan resolver dicoba lagi.
    now.mockReturnValue(1_000_000 + FAILURE_TTL_MS + 1)
    resolveTrackMock.mockResolvedValueOnce(resolvedCandidate())

    const third = await tryResolve(items)
    expect(third.ok).toBe(true)
    expect(third.track.videoId).toBe('dQw4w9WgXcQ')
    expect(resolveTrackMock).toHaveBeenCalledTimes(2)
  })

  it('resetResolveFailures membuang cache gagal play dan sampul', async () => {
    const items = track()
    resolveTrackMock.mockRejectedValueOnce(new Error('gagal'))
    expect((await tryResolve(items)).ok).toBe(false)

    resetResolveFailures()
    resolveTrackMock.mockResolvedValueOnce(resolvedCandidate())

    const outcome = await tryResolve(items)
    expect(outcome.ok).toBe(true)
    expect(resolveTrackMock).toHaveBeenCalledTimes(2)
  })

  it('kegagalan play tidak memblokir prefetch sampul (cache terpisah)', async () => {
    const items = track()
    resolveTrackMock.mockRejectedValueOnce(new Error('gagal play'))
    expect((await tryResolve(items)).ok).toBe(false)
    expect(resolveTrackMock).toHaveBeenCalledTimes(1)

    // Prefetch sampul memakai coverFailures, bukan playbackFailures.
    resolveTrackMock.mockResolvedValueOnce(resolvedCandidate())
    queueResolveTrackCover(items)
    await flush()
    await flush()

    expect(resolveTrackMock).toHaveBeenCalledTimes(2)
  })

  it('kegagalan prefetch sampul tidak meracuni pemutaran lagu', async () => {
    const items = track()
    resolveTrackMock.mockRejectedValueOnce(new Error('gagal cover'))
    queueResolveTrackCover(items)
    await flush()
    await flush()
    expect(resolveTrackMock).toHaveBeenCalledTimes(1)

    // Playback berikutnya tetap boleh resolve dan berhasil.
    resolveTrackMock.mockResolvedValueOnce(resolvedCandidate())
    const outcome = await tryResolve(items)
    expect(outcome.ok).toBe(true)
    expect(outcome.track.videoId).toBe('dQw4w9WgXcQ')
    expect(resolveTrackMock).toHaveBeenCalledTimes(2)
  })

  it('ensureResolved mengembalikan track asli saat resolver gagal', async () => {
    const items = track()
    resolveTrackMock.mockRejectedValueOnce(new Error('gagal'))

    const resolved = await ensureResolved(items)
    expect(resolved).toBe(items)
    expect(resolved.videoId).toBeUndefined()
  })

  it('mode offline tidak memanggil resolver dan tidak meracuni cache', async () => {
    const items = track()
    isOfflineMock.mockReturnValue(true)

    const outcome = await tryResolve(items)
    expect(outcome).toEqual({ track: items, ok: false, offline: true })
    expect(resolveTrackMock).not.toHaveBeenCalled()

    // Kembali online: percobaan berikutnya berjalan normal.
    isOfflineMock.mockReturnValue(false)
    resolveTrackMock.mockResolvedValueOnce(resolvedCandidate())
    expect((await tryResolve(items)).ok).toBe(true)
    expect(resolveTrackMock).toHaveBeenCalledTimes(1)
  })
})
