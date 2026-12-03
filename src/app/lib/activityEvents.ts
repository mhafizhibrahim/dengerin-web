import type { ActivityAudioSource, ActivityDeviceType, ListeningEvent } from './activityTypes'

const DEVICE_TYPES: ActivityDeviceType[] = ['pc', 'android', 'web']
const AUDIO_SOURCES: ActivityAudioSource[] = ['online', 'local', 'offline']

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? value as Record<string, unknown> : null
}

function pick(record: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (key in record) return record[key]
  }
  return undefined
}

function toText(value: unknown, max = 500): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

const ARTWORK_MAX = 512

/** URL sampul kepanjangan atau data URI besar tidak layak masuk localStorage. */
function compactArtwork(value: unknown): string {
  const text = toText(value, ARTWORK_MAX)
  if (!text || /^data:/i.test(text)) return ''
  return text
}

function compactListeningEvent(event: ListeningEvent): ListeningEvent {
  return {
    ...event,
    title: toText(event.title, 300),
    artist: toText(event.artist, 300),
    artwork: compactArtwork(event.artwork),
    videoId: toText(event.videoId, 64),
    trackId: toText(event.trackId, 300),
    deviceName: toText(event.deviceName, 120) || 'soniv',
  }
}

function toNumber(value: unknown): number {
  const num = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
  return Number.isFinite(num) ? num : 0
}

function toBool(value: unknown): boolean {
  return value === true || value === 'true' || value === 1
}

function toIso(value: unknown): string {
  if (value && typeof value === 'object') {
    const record = value as {
      toDate?: () => Date
      toMillis?: () => number
      seconds?: number
      nanoseconds?: number
    }
    try {
      if (typeof record.toDate === 'function') {
        const date = record.toDate()
        if (date instanceof Date && Number.isFinite(date.getTime())) return date.toISOString()
      }
      if (typeof record.toMillis === 'function') {
        const ms = record.toMillis()
        if (Number.isFinite(ms)) return new Date(ms).toISOString()
      }
      if (typeof record.seconds === 'number') {
        return new Date(record.seconds * 1000).toISOString()
      }
    } catch {
      // Timestamp rusak/asing; lanjut ke fallback teks.
    }
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    // Firestore terkadang menyimpan milidetik sebagai angka.
    return new Date(value).toISOString()
  }
  const text = toText(value, 80)
  const ms = Date.parse(text)
  return Number.isFinite(ms) ? new Date(ms).toISOString() : ''
}

function normalizeDeviceType(value: unknown): ActivityDeviceType {
  const text = toText(value, 20).toLowerCase()
  return DEVICE_TYPES.includes(text as ActivityDeviceType) ? text as ActivityDeviceType : 'web'
}

function normalizeAudioSource(value: unknown): ActivityAudioSource {
  const text = toText(value, 20).toLowerCase()
  return AUDIO_SOURCES.includes(text as ActivityAudioSource) ? text as ActivityAudioSource : 'online'
}

export function createClientEventId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `evt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
}

export function normalizeListeningEvent(raw: unknown, fallbackSynced = false): ListeningEvent | null {
  const record = asRecord(raw)
  if (!record) return null
  const clientEventId = toText(pick(record, ['clientEventId', 'client_event_id', 'id']), 128)
  const playedAt = toIso(pick(record, ['playedAt', 'played_at']))
  const title = toText(pick(record, ['title']), 300)
  const artist = toText(pick(record, ['artist']), 300)
  if (!clientEventId || !playedAt || !title) return null
  const durationSec = Math.max(0, Math.round(toNumber(pick(record, ['durationSec', 'duration_sec']))))
  const listenedSec = Math.max(0, Math.min(durationSec || 86400, Math.round(toNumber(pick(record, ['listenedSec', 'listened_sec'])))))
  const updatedAt = toIso(pick(record, ['updatedAt', 'updated_at'])) || playedAt
  return {
    clientEventId,
    deviceType: normalizeDeviceType(pick(record, ['deviceType', 'device_type'])),
    deviceName: toText(pick(record, ['deviceName', 'device_name']), 120) || 'soniv',
    trackId: toText(pick(record, ['trackId', 'track_id']), 300),
    title,
    artist,
    artwork: compactArtwork(pick(record, ['artwork', 'coverUrl', 'cover_url', 'thumbnail'])),
    videoId: toText(pick(record, ['videoId', 'video_id']), 64),
    durationSec,
    listenedSec,
    audioSource: normalizeAudioSource(pick(record, ['audioSource', 'audio_source'])),
    playedAt,
    isMock: toBool(pick(record, ['isMock', 'is_mock'])),
    synced: typeof pick(record, ['synced']) === 'boolean' ? Boolean(pick(record, ['synced'])) : fallbackSynced,
    updatedAt,
  }
}

export function mergeListeningEvents(...groups: Array<readonly ListeningEvent[] | undefined>): ListeningEvent[] {
  const map = new Map<string, ListeningEvent>()
  for (const group of groups) {
    for (const item of group ?? []) {
      const existing = map.get(item.clientEventId)
      if (!existing) {
        map.set(item.clientEventId, item)
        continue
      }
      const existingUpdated = Date.parse(existing.updatedAt || existing.playedAt) || 0
      const incomingUpdated = Date.parse(item.updatedAt || item.playedAt) || 0
      const preferIncoming = incomingUpdated >= existingUpdated
      const base = preferIncoming ? item : existing
      const other = preferIncoming ? existing : item
      map.set(item.clientEventId, {
        ...base,
        synced: base.synced || other.synced,
        isMock: base.isMock || other.isMock,
        listenedSec: Math.max(base.listenedSec, other.listenedSec),
        durationSec: Math.max(base.durationSec, other.durationSec),
        artwork: base.artwork || other.artwork,
        videoId: base.videoId || other.videoId,
        trackId: base.trackId || other.trackId,
      })
    }
  }
  return [...map.values()].sort((a, b) => (Date.parse(a.playedAt) || 0) - (Date.parse(b.playedAt) || 0))
}

export function pruneListeningEvents(events: ListeningEvent[], maxBytes = 3_500_000): ListeningEvent[] {
  // Ringkas field panjang lebih dulu: data URI/base64 sampul bisa menghabiskan
  // kuota tanpa menambah nilai statistik, dan pemangkasan event jadi berlebihan.
  const sorted = events
    .map(compactListeningEvent)
    .sort((a, b) => (Date.parse(a.playedAt) || 0) - (Date.parse(b.playedAt) || 0))
  const size = () => JSON.stringify(sorted).length
  if (size() <= maxBytes) return sorted
  const removeAt = (predicate: (event: ListeningEvent) => boolean) => {
    const idx = sorted.findIndex(predicate)
    if (idx >= 0) sorted.splice(idx, 1)
  }
  while (size() > maxBytes && sorted.length > 1) {
    const before = sorted.length
    removeAt((event) => event.isMock && event.synced)
    if (sorted.length === before) removeAt((event) => event.isMock)
    if (sorted.length === before) removeAt((event) => event.synced)
    if (sorted.length === before) sorted.shift()
  }
  return sorted
}

export function summarizeUnsynced(events: ListeningEvent[]): number {
  return events.reduce((count, event) => count + (event.synced ? 0 : 1), 0)
}

/**
 * Bentuk dokumen Firestore yang sama dengan koleksi `listening_events`
 * milik APK Android. Tanggal dikonversi ke Timestamp oleh pemanggil.
 */
export function toFirestoreListeningEvent(event: ListeningEvent) {
  return {
    clientEventId: event.clientEventId,
    deviceType: event.deviceType,
    deviceName: event.deviceName,
    trackId: event.trackId,
    title: event.title,
    artist: event.artist,
    artwork: event.artwork || null,
    videoId: event.videoId || null,
    durationSec: event.durationSec,
    listenedSec: event.listenedSec,
    audioSource: event.audioSource,
    playedAt: event.playedAt,
    isMock: event.isMock,
    updatedAt: event.updatedAt || event.playedAt,
  }
}


export function shouldRecordListening(listenedSec: number, durationSec: number): boolean {
  if (listenedSec >= 25) return true
  return durationSec > 0 && listenedSec >= durationSec * 0.4
}
