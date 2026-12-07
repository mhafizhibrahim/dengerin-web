import { describe, expect, it } from 'vitest'
import { createConnectCommand, toSessionTrack } from './connectCommands'
import type { ApiTrack } from '../../../shared/types'

function track(overrides: Partial<ApiTrack> = {}): ApiTrack {
  return {
    id: 'yt-abc',
    title: 'Lagu Uji',
    artist: 'Artis Uji',
    duration: 180,
    thumbnail: 'https://example.test/cover.jpg',
    coverUrl: '',
    ...overrides,
  } as ApiTrack
}

describe('perintah Connect', () => {
  it('membuat id unik dan meneruskan nilai tambahan', () => {
    const first = createConnectCommand('seek', 42)
    const second = createConnectCommand('seek', 42)
    expect(first.id).not.toBe(second.id)
    expect(first.type).toBe('seek')
    expect(first.value).toBe(42)
    expect(createConnectCommand('play').value).toBeUndefined()
    expect(createConnectCommand('shuffle', undefined, { shuffle: true }).shuffle).toBe(true)
  })
})

describe('track sesi Connect', () => {
  it('menandai lagu lokal dan memakai id lokal', () => {
    const mapped = toSessionTrack(track({ localId: 'local-1', videoId: 'vid-1' }))
    expect(mapped.source).toBe('local')
    expect(mapped.id).toBe('local-1')
    expect(mapped.videoId).toBe('vid-1')
  })

  it('menandai lagu offline dan online', () => {
    expect(toSessionTrack(track({ offlineReady: true })).source).toBe('offline')
    expect(toSessionTrack(track()).source).toBe('online')
    expect(toSessionTrack(track()).coverUrl).toBe('https://example.test/cover.jpg')
  })

  it('memotong field agar payload tetap kecil', () => {
    const mapped = toSessionTrack(track({ title: 'x'.repeat(400), artist: 'y'.repeat(400) }))
    expect(mapped.title.length).toBe(140)
    expect(mapped.artist.length).toBe(100)
  })
})
