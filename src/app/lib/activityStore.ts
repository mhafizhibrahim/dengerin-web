import type { ListeningEvent } from './activityTypes'
import { mergeListeningEvents, normalizeListeningEvent, pruneListeningEvents } from './activityEvents'
import { apiPath, isDesktopApp } from './api'
import { describePersistenceError, markPersistenceDegraded } from './persistenceHealth'

const KEY_PREFIX = 'soniv-activity-events-v2'
const LEGACY_KEY = 'soniv-activity-events-v1'

type StoredActivity = { events: ListeningEvent[]; updatedAt?: string }

/** Cache lokal dipisah per uid agar akun tidak saling bocor. */
export function activityStorageKey(uid: string | null | undefined): string {
  return `${KEY_PREFIX}:${uid?.trim() || 'guest'}`
}

function readLocal(uid: string | null | undefined): StoredActivity {
  try {
    const key = activityStorageKey(uid)
    let raw = localStorage.getItem(key)
    if (!raw && !uid) raw = localStorage.getItem(LEGACY_KEY)
    if (!raw) return { events: [] }
    const parsed = JSON.parse(raw) as unknown
    const record = parsed && typeof parsed === 'object' ? parsed as Record<string, unknown> : null
    const source = Array.isArray(parsed) ? parsed : Array.isArray(record?.events) ? record.events : []
    const events = source.map((item) => normalizeListeningEvent(item, false)).filter((item): item is ListeningEvent => Boolean(item))
    return { events: mergeListeningEvents(events), updatedAt: typeof record?.updatedAt === 'string' ? record.updatedAt : undefined }
  } catch {
    return { events: [] }
  }
}

function writeLocal(payload: StoredActivity, uid: string | null | undefined): StoredActivity {
  const events = pruneListeningEvents(mergeListeningEvents(payload.events))
  const next: StoredActivity = { events, updatedAt: payload.updatedAt || new Date().toISOString() }
  const key = activityStorageKey(uid)
  try {
    localStorage.setItem(key, JSON.stringify(next))
  } catch {
    const pruned = pruneListeningEvents(events, 1_500_000)
    next.events = pruned
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch (error) {
      // Dua percobaan gagal: catat agar UI bisa memberi satu peringatan ringan.
      const failure = describePersistenceError(error)
      markPersistenceDegraded(failure.reason, failure.detail)
    }
  }
  return next
}

export function loadActivityLocal(uid?: string | null): StoredActivity {
  return readLocal(uid)
}

export function saveActivityLocal(events: ListeningEvent[], uid?: string | null): StoredActivity {
  return writeLocal({ events, updatedAt: new Date().toISOString() }, uid)
}

/** Reset lokal untuk satu namespace; data akun lain tidak tersentuh. */
export function clearActivityLocal(uid?: string | null): void {
  try { localStorage.removeItem(activityStorageKey(uid)) } catch { /* abaikan */ }
}

/** Salin aktivitas tamu lama ke penyimpanan v2 milik uid pertama. */
export function mergeGuestActivityInto(uid: string): StoredActivity {
  const existing = readLocal(uid)
  const guest = readLocal(null)
  if (!guest.events.length) return existing
  const merged = writeLocal({
    events: mergeListeningEvents(existing.events, guest.events),
    updatedAt: new Date().toISOString(),
  }, uid)
  try {
    localStorage.removeItem(activityStorageKey(null))
    localStorage.removeItem(LEGACY_KEY)
  } catch { /* abaikan */ }
  return merged
}

export async function loadActivityRemote(): Promise<StoredActivity | null> {
  if (!isDesktopApp) return null
  try {
    const response = await fetch(apiPath('/api/activity'), { cache: 'no-store' })
    if (!response.ok) return null
    const data = await response.json() as unknown
    const record = data && typeof data === 'object' ? data as Record<string, unknown> : null
    const source = Array.isArray(record?.events) ? record.events : []
    const events = source.map((item) => normalizeListeningEvent(item, true)).filter((item): item is ListeningEvent => Boolean(item))
    return { events: mergeListeningEvents(events), updatedAt: typeof record?.updatedAt === 'string' ? record.updatedAt : undefined }
  } catch {
    return null
  }
}

export async function saveActivityRemote(events: ListeningEvent[]): Promise<boolean> {
  if (!isDesktopApp) return false
  try {
    const payload = { events: pruneListeningEvents(mergeListeningEvents(events)), updatedAt: new Date().toISOString() }
    const response = await fetch(apiPath('/api/activity'), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    return response.ok
  } catch {
    return false
  }
}


export function mergeEvents(local: ListeningEvent[], remote: ListeningEvent[]): ListeningEvent[] {
  return mergeListeningEvents([...local, ...remote])
}
