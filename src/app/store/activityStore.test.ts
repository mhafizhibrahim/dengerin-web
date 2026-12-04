import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ListeningEvent } from '../lib/activityTypes'

const hoisted = vi.hoisted(() => ({
  eventsByUid: new Map<string, ListeningEvent[]>(),
  setSyncState: vi.fn(),
  clearActivityLocal: vi.fn(),
}))

function event(id: string, title: string): ListeningEvent {
  return {
    clientEventId: id,
    deviceType: 'pc',
    deviceName: 'soniv',
    trackId: `track-${id}`,
    title,
    artist: 'Artis',
    artwork: '',
    videoId: `video-${id}`,
    durationSec: 180,
    listenedSec: 60,
    audioSource: 'online',
    playedAt: '2026-01-01T00:00:00.000Z',
    isMock: false,
    synced: false,
    updatedAt: '2026-01-01T00:00:00.000Z',
  }
}

const keyOf = (uid: string | null) => uid ?? 'guest'

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(() => ({})),
  doc: vi.fn(() => ({})),
  getDocs: vi.fn(),
  limit: vi.fn(() => ({})),
  orderBy: vi.fn(() => ({})),
  query: vi.fn(() => ({})),
  Timestamp: { fromDate: vi.fn((date: Date) => date) },
  where: vi.fn(() => ({})),
  writeBatch: vi.fn(() => ({ set: vi.fn(), commit: vi.fn(async () => undefined) })),
}))

vi.mock('../lib/firebase', () => ({
  getFirestoreDb: vi.fn(() => null),
}))

vi.mock('../lib/api', () => ({
  isOffline: vi.fn(() => false),
}))

vi.mock('../lib/activityStore', () => ({
  loadActivityLocal: vi.fn((uid: string | null) => ({
    events: hoisted.eventsByUid.get(keyOf(uid)) ?? [],
  })),
  saveActivityLocal: vi.fn((events: ListeningEvent[], uid: string | null) => {
    hoisted.eventsByUid.set(keyOf(uid), events)
    return { events }
  }),
  loadActivityRemote: vi.fn(async () => null),
  mergeGuestActivityInto: vi.fn((uid: string) => ({
    events: hoisted.eventsByUid.get(uid) ?? [],
  })),
  saveActivityRemote: vi.fn(async () => undefined),
  clearActivityLocal: hoisted.clearActivityLocal,
}))

vi.mock('./authStore', () => ({
  useAuthStore: {
    getState: () => ({
      status: 'guest',
      userId: null,
      profile: null,
      setSyncState: hoisted.setSyncState,
    }),
    subscribe: () => () => {},
  },
}))

vi.mock('./devStore', () => ({
  useDevStore: { getState: () => ({ allowCloudMocks: false }) },
}))

vi.mock('./playerStore', () => ({
  usePlayerStore: { getState: () => ({ history: [] }) },
}))

async function loadStore() {
  vi.resetModules()
  const module = await import('./activityStore')
  return module.useActivityStore
}

describe('activityStore account isolation', () => {
  beforeEach(() => {
    hoisted.eventsByUid.clear()
    hoisted.setSyncState.mockClear()
    hoisted.clearActivityLocal.mockClear()
    localStorage.clear()
    // Lewati penggabungan aktivitas tamu agar namespace akun tidak tertimpa.
    localStorage.setItem('soniv-guest-merged-v1', '1')
  })

  it('memuat namespace akun yang berbeda tanpa saling menimpa', async () => {
    hoisted.eventsByUid.set('uid-a', [event('a1', 'Lagu A')])
    hoisted.eventsByUid.set('uid-b', [event('b1', 'Lagu B')])

    const store = await loadStore()

    await store.getState().switchAccount('uid-a')
    expect(store.getState().events.map((item) => item.title)).toEqual(['Lagu A'])

    await store.getState().switchAccount('uid-b')
    expect(store.getState().events.map((item) => item.title)).toEqual(['Lagu B'])
    expect(store.getState().events.some((item) => item.title === 'Lagu A')).toBe(false)
  })

  it('menulis event baru hanya ke namespace akun aktif', async () => {
    hoisted.eventsByUid.set('uid-a', [event('a1', 'Lagu A')])
    hoisted.eventsByUid.set('uid-b', [event('b1', 'Lagu B')])

    const store = await loadStore()
    await store.getState().switchAccount('uid-a')
    await store.getState().switchAccount('uid-b')

    store.getState().recordListening({
      trackId: 'track-baru',
      title: 'Lagu Baru',
      artist: 'Artis Baru',
      artwork: '',
      videoId: 'video-baru',
      durationSec: 200,
      listenedSec: 90,
      audioSource: 'online',
      playedAt: '2026-02-01T00:00:00.000Z',
      deviceType: 'pc',
      deviceName: 'soniv',
    })

    const accountB = hoisted.eventsByUid.get('uid-b') ?? []
    const accountA = hoisted.eventsByUid.get('uid-a') ?? []
    expect(accountB.some((item) => item.title === 'Lagu Baru')).toBe(true)
    expect(accountA.some((item) => item.title === 'Lagu Baru')).toBe(false)
    expect(accountA.map((item) => item.title)).toEqual(['Lagu A'])
  })

  it('clearForSignOut kembali ke namespace tamu dan mereset status sinkronisasi', async () => {
    hoisted.eventsByUid.set('uid-a', [event('a1', 'Lagu Akun')])
    hoisted.eventsByUid.set('guest', [event('g1', 'Lagu Tamu')])

    const store = await loadStore()
    await store.getState().switchAccount('uid-a')
    expect(store.getState().events.map((item) => item.title)).toEqual(['Lagu Akun'])

    hoisted.setSyncState.mockClear()
    store.getState().clearForSignOut()

    expect(store.getState().events.map((item) => item.title)).toEqual(['Lagu Tamu'])
    expect(hoisted.setSyncState).toHaveBeenCalledWith(expect.objectContaining({
      syncStatus: 'idle',
      lastSyncedAt: null,
      syncError: null,
    }))

    store.getState().recordListening({
      trackId: 'track-tamu',
      title: 'Aktivitas Tamu Baru',
      artist: 'Artis',
      artwork: '',
      videoId: '',
      durationSec: 120,
      listenedSec: 30,
      audioSource: 'online',
      playedAt: '2026-03-01T00:00:00.000Z',
      deviceType: 'pc',
      deviceName: 'soniv',
    })

    const guest = hoisted.eventsByUid.get('guest') ?? []
    const accountA = hoisted.eventsByUid.get('uid-a') ?? []
    expect(guest.some((item) => item.title === 'Aktivitas Tamu Baru')).toBe(true)
    expect(accountA.some((item) => item.title === 'Aktivitas Tamu Baru')).toBe(false)
  })
})
