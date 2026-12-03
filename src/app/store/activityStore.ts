import { create } from 'zustand'
import { createClientEventId, mergeListeningEvents, normalizeListeningEvent, summarizeUnsynced, toSupabaseListeningEventRow } from '../lib/activityEvents'
import { loadActivityLocal, loadActivityRemote, saveActivityLocal, saveActivityRemote } from '../lib/activityStore'
import { isOffline } from '../lib/api'
import { getSupabase } from '../lib/supabase'
import type { ListeningEvent } from '../lib/activityTypes'
import { useAuthStore } from './authStore'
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
  recordListening: (input: RecordInput) => void
  migrateFromHistoryOnce: () => void
  seedMockEvents: (count: number, pcRatio: number, saveToCloud: boolean) => Promise<{ added: number; cloud: 'skipped' | 'saved' | 'failed' }>
  removeMockEvents: (removeCloud: boolean) => Promise<{ removed: number; cloud: 'skipped' | 'removed' | 'failed' }>
  syncNow: (reason?: 'manual' | 'auto' | 'full') => Promise<void>
  clearForSignOut: () => void
}

const MIGRATION_KEY = 'soniv-activity-migrated-v1'
const SYNC_META_KEY = 'soniv-activity-sync-v1'

function saveMeta(lastSyncedAt: string | null) {
  try { localStorage.setItem(SYNC_META_KEY, JSON.stringify({ lastSyncedAt })) } catch {}
}
function loadMeta(): string | null {
  try {
    const raw = localStorage.getItem(SYNC_META_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { lastSyncedAt?: unknown }
    return typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null
  } catch { return null }
}

function persist(events: ListeningEvent[]) {
  const saved = saveActivityLocal(events)
  void saveActivityRemote(saved.events)
  useAuthStore.getState().setSyncState({ unsyncedCount: summarizeUnsynced(saved.events) })
  return saved.events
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
  lastSyncedAt: loadMeta(),
  lastError: null,

  initialize: async () => {
    const local = loadActivityLocal()
    let events = local.events
    const remote = await loadActivityRemote()
    if (remote?.events?.length) events = mergeListeningEvents(events, remote.events)
    events = persist(events)
    const migrated = localStorage.getItem(MIGRATION_KEY) === '1'
    set({ events, ready: true, migrated, lastSyncedAt: loadMeta() })
    if (!migrated) get().migrateFromHistoryOnce()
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
    if (saveToCloud) {
      const auth = useAuthStore.getState()
      const supabase = getSupabase()
      if (auth.status === 'authenticated' && auth.profile?.role === 'developer' && supabase && auth.userId) {
        const rows = added.map((event) => toSupabaseListeningEventRow(auth.userId as string, event))
        const { error } = await supabase.from('listening_events').upsert(rows, { onConflict: 'user_id,client_event_id' })
        if (!error) {
          const ids = new Set(added.map((event) => event.clientEventId))
          events = persist(events.map((event) => ids.has(event.clientEventId) ? { ...event, synced: true } : event))
          set({ events })
          cloud = 'saved'
        } else cloud = 'failed'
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
      const supabase = getSupabase()
      if (auth.status === 'authenticated' && auth.profile?.role === 'developer' && supabase && auth.userId) {
        const ids = mocks.map((event) => event.clientEventId)
        if (ids.length) {
          const { error } = await supabase.from('listening_events').delete().eq('user_id', auth.userId).in('client_event_id', ids)
          cloud = error ? 'failed' : 'removed'
        } else cloud = 'removed'
      } else cloud = 'failed'
    }
    return { removed: mocks.length, cloud }
  },

  syncNow: async (reason = 'manual') => {
    const auth = useAuthStore.getState()
    const supabase = getSupabase()
    if (!supabase) {
      auth.setSyncState({ syncStatus: 'auth-missing', syncError: 'Supabase belum dikonfigurasi.' })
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
    auth.setSyncState({ syncStatus: 'syncing', syncError: null, unsyncedCount: summarizeUnsynced(get().events) })
    try {
      const userId = auth.userId
      const canUploadMock = auth.profile?.role === 'developer'
      const unsynced = get().events.filter((event) => !event.synced && (!event.isMock || canUploadMock))
      if (unsynced.length) {
        const rows = unsynced.map((event) => toSupabaseListeningEventRow(userId, event))
        for (let i = 0; i < rows.length; i += 200) {
          const chunk = rows.slice(i, i + 200)
          const { error } = await supabase.from('listening_events').upsert(chunk, { onConflict: 'user_id,client_event_id' })
          if (error) throw error
        }
        const ids = new Set(unsynced.map((event) => event.clientEventId))
        set({ events: persist(get().events.map((event) => ids.has(event.clientEventId) ? { ...event, synced: true } : event)) })
      }

      const incremental = reason !== 'full' && Boolean(get().lastSyncedAt)
      let query = supabase.from('listening_events').select('*').eq('user_id', userId)
      if (incremental && get().lastSyncedAt) query = query.gt('updated_at', get().lastSyncedAt)
      const { data, error } = await query.order('updated_at', { ascending: true }).limit(5000)
      if (error) throw error
      const incoming = Array.isArray(data)
        ? data.map((item) => normalizeListeningEvent(item, true)).filter((item): item is ListeningEvent => Boolean(item))
        : []
      let merged = get().events
      if (incoming.length || reason === 'full') merged = mergeListeningEvents(merged, incoming)
      merged = persist(merged)
      const nextSync = new Date().toISOString()
      saveMeta(nextSync)
      set({ events: merged, lastSyncedAt: nextSync, lastError: null })
      auth.setSyncState({ syncStatus: 'success', lastSyncedAt: nextSync, syncError: null, unsyncedCount: summarizeUnsynced(merged) })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Sinkronisasi gagal.'
      set({ lastError: message })
      useAuthStore.getState().setSyncState({ syncStatus: 'error', syncError: message, unsyncedCount: summarizeUnsynced(get().events) })
    } finally {
      set({ syncing: false })
    }
  },

  clearForSignOut: () => {
    saveMeta(null)
    try { localStorage.removeItem(MIGRATION_KEY) } catch {}
    set({ events: [], lastSyncedAt: null, lastError: null, migrated: false, ready: true })
    saveActivityLocal([])
    void saveActivityRemote([])
    useAuthStore.getState().setSyncState({ syncStatus: 'idle', lastSyncedAt: null, syncError: null, unsyncedCount: 0 })
  },
}))

export function recordListeningEvent(input: RecordInput) {
  useActivityStore.getState().recordListening(input)
}

export type _ActivityPlaylist = LocalPlaylist
