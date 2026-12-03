import { create } from 'zustand'
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  Timestamp,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
} from 'firebase/firestore'
import {
  createClientEventId,
  mergeListeningEvents,
  normalizeListeningEvent,
  summarizeUnsynced,
  toFirestoreListeningEvent,
} from '../lib/activityEvents'
import {
  clearActivityLocal,
  loadActivityLocal,
  loadActivityRemote,
  mergeGuestActivityInto,
  saveActivityLocal,
  saveActivityRemote,
} from '../lib/activityStore'
import { isOffline } from '../lib/api'
import { getFirestoreDb } from '../lib/firebase'
import type { ListeningEvent } from '../lib/activityTypes'
import { useAuthStore } from './authStore'
import { useDevStore } from './devStore'
import { usePlayerStore, type LocalPlaylist } from './playerStore'

interface RecordInput {
  trackId: string
  title: string
  artist: string
  artwork: string
  videoId: string
  durationSec: number
  listenedSec: number
  audioSource: ListeningEvent['audioSource']
  playedAt: string
  deviceType: ListeningEvent['deviceType']
  deviceName: string
}

interface ActivityState {
  events: ListeningEvent[]
  ready: boolean
  migrated: boolean
  syncing: boolean
  lastSyncedAt: string | null
  lastError: string | null
  initialize: () => Promise<void>
  switchAccount: (uid: string | null) => Promise<void>
  recordListening: (input: RecordInput) => void
  migrateFromHistoryOnce: () => void
  seedMockEvents: (count: number, pcRatio: number, saveToCloud: boolean) => Promise<{ added: number; cloud: 'skipped' | 'saved' | 'failed' }>
  removeMockEvents: (removeCloud: boolean) => Promise<{ removed: number; cloud: 'skipped' | 'removed' | 'failed' }>
  syncNow: (reason?: 'manual' | 'auto' | 'full') => Promise<void>
  resetLocalActivity: () => void
  clearForSignOut: () => void
}

const MIGRATION_KEY = 'soniv-activity-migrated-v1'
const GUEST_MERGED_KEY = 'soniv-guest-merged-v1'
const SYNC_META_PREFIX = 'soniv-activity-sync-v2'
const LEGACY_SYNC_META_KEY = 'soniv-activity-sync-v1'

/** uid yang sedang dilihat; null = tamu/lokal. */
let activeUid: string | null = null
let authSubscriptionStarted = false

function metaKey(uid: string | null): string {
  return `${SYNC_META_PREFIX}:${uid?.trim() || 'guest'}`
}

function saveMeta(uid: string | null, lastSyncedAt: string | null) {
  try { localStorage.setItem(metaKey(uid), JSON.stringify({ lastSyncedAt })) } catch { /* abaikan */ }
}

function loadMeta(uid: string | null): string | null {
  try {
    let raw = localStorage.getItem(metaKey(uid))
    if (!raw && !uid) raw = localStorage.getItem(LEGACY_SYNC_META_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { lastSyncedAt?: unknown }
    return typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null
  } catch { return null }
}

function persist(events: ListeningEvent[]) {
  const saved = saveActivityLocal(events, activeUid)
  // Cermin disk hanya untuk tamu; akun tidak boleh saling menimpa file global.
  if (!activeUid) void saveActivityRemote(saved.events)
  useAuthStore.getState().setSyncState({ unsyncedCount: summarizeUnsynced(saved.events) })
  return saved.events
}

function toDoc(event: ListeningEvent) {
  const played = new Date(event.playedAt)
  const updated = new Date(event.updatedAt || event.playedAt)
  return {
    ...toFirestoreListeningEvent(event),
    playedAt: Timestamp.fromDate(Number.isFinite(played.getTime()) ? played : new Date()),
    updatedAt: Timestamp.fromDate(Number.isFinite(updated.getTime()) ? updated : new Date()),
  }
}

function eventCollectionPath(uid: string) {
  return ['users', uid, 'listening_events'] as const
}

function fromSnapshot(snapshot: QueryDocumentSnapshot): ListeningEvent | null {
  const data = snapshot.data() as Record<string, unknown>
  const withId = data.clientEventId || data.client_event_id ? data : { ...data, clientEventId: snapshot.id }
  return normalizeListeningEvent(withId, true)
}

function getDeviceSeed(ratioPc: number): Array<ListeningEvent['deviceType']> {
  const pc = Math.max(0, Math.min(100, Math.round(ratioPc)))
  const arr: Array<ListeningEvent['deviceType']> = []
  for (let i = 0; i < 100; i += 1) arr.push(i < pc ? 'pc' : 'android')
  return arr
}

const MOCK_TRACKS = [
  ['Tulus', 'Monokrom'], ['Hindia', 'Evaluasi'], ['Nadin Amizah', 'Bertaut'], ['Bernadya', 'Untungnya, Hidup Harus Tetap Berjalan'],
  ['Lomba Sihir', 'Semua Orang Pernah Sakit Hati'], ['Feast', 'Nina'], ['Kunto Aji', 'Rehat'], ['Sheila On 7', 'Film Favorit'],
  ['Barasuara', 'Terbuang Dalam Waktu'], ['Raisa', 'Kali Kedua'], ['NewJeans', 'Super Shy'], ['YOASOBI', 'Idol'],
  ['Kendrick Lamar', 'Not Like Us'], ['SZA', 'Saturn'], ['Daft Punk', 'Instant Crush'], ['Arctic Monkeys', '505'],
] as const

export const useActivityStore = create<ActivityState>((set, get) => ({
  events: [],
  ready: false,
  migrated: false,
  syncing: false,
  lastSyncedAt: null,
  lastError: null,

  initialize: async () => {
    // Pasang listener lebih dulu: auth bisa selesai sebelum tarikan disk/API.
    if (!authSubscriptionStarted) {
      authSubscriptionStarted = true
      useAuthStore.subscribe((state) => {
        const nextUid = state.status === 'authenticated' ? state.userId : null
        if (state.status !== 'loading' && nextUid !== activeUid) void get().switchAccount(nextUid)
      })
    }
    const auth = useAuthStore.getState()
    activeUid = auth.status === 'authenticated' ? auth.userId : null
    const local = loadActivityLocal(activeUid)
    let events = local.events
    if (!activeUid) {
      const remote = await loadActivityRemote()
      if (remote?.events?.length) events = mergeListeningEvents(events, remote.events)
    }
    // Auth mungkin berubah selama await; jangan timpa namespace yang baru.
    const latest = useAuthStore.getState()
    const latestUid = latest.status === 'authenticated' ? latest.userId : null
    if (latestUid !== activeUid) {
      await get().switchAccount(latestUid)
      return
    }
    events = persist(events)
    const migrated = localStorage.getItem(MIGRATION_KEY) === '1'
    set({ events, ready: true, migrated, lastSyncedAt: loadMeta(activeUid) })
    if (!migrated) get().migrateFromHistoryOnce()
  },

  switchAccount: async (uid) => {
    if (uid === activeUid && get().ready) return
    activeUid = uid
    if (!uid) {
      const local = loadActivityLocal(null)
      set({ events: local.events, ready: true, lastSyncedAt: null, lastError: null })
      useAuthStore.getState().setSyncState({ syncStatus: 'idle', lastSyncedAt: null, syncError: null, unsyncedCount: summarizeUnsynced(local.events) })
      return
    }
    let local = loadActivityLocal(uid)
    const alreadyMerged = localStorage.getItem(GUEST_MERGED_KEY) === '1'
    if (!alreadyMerged) {
      // Aktivitas tamu pra-login hanya masuk ke akun pertama yang login.
      local = mergeGuestActivityInto(uid)
      try { localStorage.setItem(GUEST_MERGED_KEY, '1') } catch { /* abaikan */ }
    }
    set({ events: local.events, ready: true, lastSyncedAt: loadMeta(uid), lastError: null, migrated: localStorage.getItem(MIGRATION_KEY) === '1' })
    useAuthStore.getState().setSyncState({
      syncStatus: 'idle',
      lastSyncedAt: loadMeta(uid),
      syncError: null,
      unsyncedCount: summarizeUnsynced(local.events),
    })
    await get().syncNow('auto')
  },

  recordListening: (input) => {
    if (!input.title || input.listenedSec <= 0) return
    const event: ListeningEvent = {
      clientEventId: createClientEventId(),
      deviceType: input.deviceType,
      deviceName: input.deviceName,
      trackId: input.trackId,
      title: input.title,
      artist: input.artist,
      artwork: input.artwork,
      videoId: input.videoId,
      durationSec: Math.max(0, Math.round(input.durationSec)),
      listenedSec: Math.max(0, Math.round(input.listenedSec)),
      audioSource: input.audioSource,
      playedAt: input.playedAt,
      isMock: false,
      synced: false,
      updatedAt: new Date().toISOString(),
    }
    const events = persist(mergeListeningEvents(get().events, [event]))
    set({ events })
  },

  migrateFromHistoryOnce: () => {
    if (get().migrated || localStorage.getItem(MIGRATION_KEY) === '1') {
      set({ migrated: true })
      return
    }
    const history = usePlayerStore.getState().history ?? []
    if (!history.length) {
      localStorage.setItem(MIGRATION_KEY, '1')
      set({ migrated: true })
      return
    }
    const now = Date.now()
    const migratedEvents: ListeningEvent[] = history.slice(0, 50).map((track, index) => {
      const durationSec = Math.max(30, Math.round(track.duration || 180))
      const playedAt = new Date(now - index * 3_600_000).toISOString()
      return {
        clientEventId: createClientEventId(),
        deviceType: 'pc',
        deviceName: 'soniv PC (Windows)',
        trackId: track.id,
        title: track.title,
        artist: track.artist,
        artwork: track.coverUrl || track.thumbnail || '',
        videoId: track.videoId || '',
        durationSec,
        listenedSec: Math.max(25, Math.round(durationSec * 0.6)),
        audioSource: track.localId ? 'local' : track.offlineReady ? 'offline' : 'online',
        playedAt,
        isMock: false,
        synced: false,
        updatedAt: playedAt,
      }
    })
    const events = persist(mergeListeningEvents(get().events, migratedEvents))
    localStorage.setItem(MIGRATION_KEY, '1')
    set({ events, migrated: true })
  },

  seedMockEvents: async (count, pcRatio, saveToCloud) => {
    const safeCount = Math.max(1, Math.min(2000, Math.round(count)))
    const deviceSeed = getDeviceSeed(pcRatio)
    const now = new Date()
    const year = now.getFullYear()
    const added: ListeningEvent[] = []
    for (let i = 0; i < safeCount; i += 1) {
      const track = MOCK_TRACKS[i % MOCK_TRACKS.length]
      const deviceType = deviceSeed[i % deviceSeed.length]
      const month = Math.floor(Math.random() * 12)
      const day = 1 + Math.floor(Math.random() * 28)
      const hour = Math.floor(Math.random() * 24)
      const minute = Math.floor(Math.random() * 60)
      const date = new Date(year, month, day, hour, minute, Math.floor(Math.random() * 60))
      const durationSec = 150 + Math.floor(Math.random() * 210)
      const listenedSec = 30 + Math.floor(Math.random() * (durationSec - 20))
      added.push({
        clientEventId: createClientEventId(),
        deviceType,
        deviceName: deviceType === 'android' ? 'soniv Android' : deviceType === 'pc' ? 'soniv PC (Windows)' : 'soniv Web',
        trackId: `mock:${i}:${track[1].toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        title: track[1],
        artist: track[0],
        artwork: '',
        videoId: '',
        durationSec,
        listenedSec,
        audioSource: i % 7 === 0 ? 'local' : i % 11 === 0 ? 'offline' : 'online',
        playedAt: date.toISOString(),
        isMock: true,
        synced: false,
        updatedAt: new Date().toISOString(),
      })
    }
    let events = persist(mergeListeningEvents(get().events, added))
    set({ events })
    let cloud: 'skipped' | 'saved' | 'failed' = 'skipped'
    const uidAtStart = activeUid
    if (saveToCloud) {
      const auth = useAuthStore.getState()
      const db = getFirestoreDb()
      if (auth.status === 'authenticated' && auth.profile?.role === 'developer' && db && auth.userId) {
        try {
          for (let i = 0; i < added.length; i += 200) {
            const batch = writeBatch(db)
            for (const event of added.slice(i, i + 200)) {
              batch.set(doc(db, ...eventCollectionPath(auth.userId), event.clientEventId), toDoc(event), { merge: true })
            }
            await batch.commit()
          }
          if (activeUid !== uidAtStart) return { added: added.length, cloud: 'saved' }
          const ids = new Set(added.map((event) => event.clientEventId))
          events = persist(events.map((event) => ids.has(event.clientEventId) ? { ...event, synced: true } : event))
          set({ events })
          cloud = 'saved'
        } catch {
          cloud = 'failed'
        }
      } else cloud = 'failed'
    }
    return { added: added.length, cloud }
  },

  removeMockEvents: async (removeCloud) => {
    const before = get().events
    const mocks = before.filter((event) => event.isMock)
    const events = persist(before.filter((event) => !event.isMock))
    set({ events })
    let cloud: 'skipped' | 'removed' | 'failed' = 'skipped'
    if (removeCloud) {
      const auth = useAuthStore.getState()
      const db = getFirestoreDb()
      if (auth.status === 'authenticated' && auth.profile?.role === 'developer' && db && auth.userId) {
        try {
          for (let i = 0; i < mocks.length; i += 200) {
            const batch = writeBatch(db)
            for (const event of mocks.slice(i, i + 200)) {
              batch.delete(doc(db, ...eventCollectionPath(auth.userId), event.clientEventId))
            }
            await batch.commit()
          }
          cloud = 'removed'
        } catch {
          cloud = 'failed'
        }
      } else cloud = 'failed'
    }
    return { removed: mocks.length, cloud }
  },

  syncNow: async (reason = 'manual') => {
    const auth = useAuthStore.getState()
    const db = getFirestoreDb()
    if (!db) {
      auth.setSyncState({ syncStatus: 'auth-missing', syncError: 'Firebase belum dikonfigurasi.' })
      return
    }
    if (auth.status !== 'authenticated' || !auth.userId) {
      auth.setSyncState({ syncStatus: 'idle', syncError: null })
      return
    }
    if (isOffline()) {
      auth.setSyncState({ syncStatus: 'offline', syncError: 'Tidak ada koneksi internet.' })
      return
    }
    if (get().syncing) return
    if (reason === 'auto' && typeof document !== 'undefined' && document.visibilityState === 'hidden') return

    set({ syncing: true, lastError: null })
    const userId = auth.userId
    // Penjaga akun: sinkronisasi punya beberapa await (batch Firestore).
    // Bila akun berganti di tengah jalan, hasil lama tidak boleh menulis ke
    // namespace/localStorage akun yang baru.
    const uidAtStart = activeUid
    const stillCurrent = () => activeUid === uidAtStart && useAuthStore.getState().userId === userId
    auth.setSyncState({ syncStatus: 'syncing', syncError: null, unsyncedCount: summarizeUnsynced(get().events) })
    try {
      const canUploadMock = auth.profile?.role === 'developer' && useDevStore.getState().allowCloudMocks
      const unsynced = get().events.filter((event) => !event.synced && (!event.isMock || canUploadMock))
      if (unsynced.length) {
        for (let i = 0; i < unsynced.length; i += 200) {
          const batch = writeBatch(db)
          for (const event of unsynced.slice(i, i + 200)) {
            batch.set(doc(db, ...eventCollectionPath(userId), event.clientEventId), toDoc(event), { merge: true })
          }
          await batch.commit()
        }
        const ids = new Set(unsynced.map((event) => event.clientEventId))
        if (!stillCurrent()) return
        set({ events: persist(get().events.map((event) => ids.has(event.clientEventId) ? { ...event, synced: true } : event)) })
      }

      const cursor = get().lastSyncedAt
      const incremental = reason !== 'full' && Boolean(cursor)
      const eventsRef = collection(db, ...eventCollectionPath(userId))
      let incoming: ListeningEvent[] = []
      if (incremental && cursor) {
        const cursorDate = new Date(cursor)
        if (Number.isFinite(cursorDate.getTime())) {
          const incrementalQuery = query(
            eventsRef,
            where('updatedAt', '>', Timestamp.fromDate(cursorDate)),
            orderBy('updatedAt', 'asc'),
            limit(5000),
          )
          try {
            const snapshot = await getDocs(incrementalQuery)
            incoming = snapshot.docs.map(fromSnapshot).filter((item): item is ListeningEvent => Boolean(item))
          } catch {
            // Index/field lama tidak cocok: jatuh ke tarikan penuh.
            incoming = []
          }
        }
      }
      if (!incremental || !incoming.length) {
        const fullQuery = query(eventsRef, orderBy('updatedAt', 'asc'), limit(5000))
        const snapshot = await getDocs(fullQuery)
        incoming = snapshot.docs.map(fromSnapshot).filter((item): item is ListeningEvent => Boolean(item))
      }

      let merged = get().events
      if (incoming.length || reason === 'full') merged = mergeListeningEvents(merged, incoming)
      if (!stillCurrent()) return
      merged = persist(merged)
      const nextSync = new Date().toISOString()
      saveMeta(userId, nextSync)
      set({ events: merged, lastSyncedAt: nextSync, lastError: null })
      auth.setSyncState({ syncStatus: 'success', lastSyncedAt: nextSync, syncError: null, unsyncedCount: summarizeUnsynced(merged) })
    } catch (error) {
      if (!stillCurrent()) return
      const message = error instanceof Error ? error.message : 'Sinkronisasi gagal.'
      set({ lastError: message })
      useAuthStore.getState().setSyncState({ syncStatus: 'error', syncError: message, unsyncedCount: summarizeUnsynced(get().events) })
    } finally {
      set({ syncing: false })
    }
  },

  resetLocalActivity: () => {
    clearActivityLocal(activeUid)
    saveMeta(activeUid, null)
    set({ events: [], lastSyncedAt: null, lastError: null })
    useAuthStore.getState().setSyncState({ unsyncedCount: 0, lastSyncedAt: null })
  },

  clearForSignOut: () => {
    activeUid = null
    const local = loadActivityLocal(null)
    set({ events: local.events, lastSyncedAt: null, lastError: null, ready: true })
    useAuthStore.getState().setSyncState({ syncStatus: 'idle', lastSyncedAt: null, syncError: null, unsyncedCount: summarizeUnsynced(local.events) })
  },
}))

export function recordListeningEvent(input: RecordInput) {
  useActivityStore.getState().recordListening(input)
}

export type _ActivityPlaylist = LocalPlaylist
