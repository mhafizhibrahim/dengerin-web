import type { ListeningEvent } from './activityTypes'
import { mergeListeningEvents, normalizeListeningEvent, pruneListeningEvents } from './activityEvents'
import { apiPath, isDesktopApp } from './api'

const KEY = 'soniv-activity-events-v1'

type StoredActivity = { events: ListeningEvent[]; updatedAt?: string }

function readLocal(): StoredActivity {
  try {
    const raw = localStorage.getItem(KEY)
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

function writeLocal(payload: StoredActivity): StoredActivity {
  const events = pruneListeningEvents(mergeListeningEvents(payload.events))
  const next: StoredActivity = { events, updatedAt: payload.updatedAt || new Date().toISOString() }
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    const pruned = pruneListeningEvents(events, 1_500_000)
    next.events = pruned
    try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* memory-only fallback */ }
  }
  return next
}

export function loadActivityLocal(): StoredActivity {
  return readLocal()
}

export function saveActivityLocal(events: ListeningEvent[]): StoredActivity {
  return writeLocal({ events, updatedAt: new Date().toISOString() })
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
