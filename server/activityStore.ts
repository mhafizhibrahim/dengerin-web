import type { IncomingMessage, ServerResponse } from 'node:http'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { ensureDir } from './dataDir.js'

export interface ListeningEventRecord {
  clientEventId: string
  deviceType: 'pc' | 'android' | 'web'
  deviceName: string
  trackId: string
  title: string
  artist: string
  artwork: string
  videoId: string
  durationSec: number
  listenedSec: number
  audioSource: 'online' | 'local' | 'offline'
  playedAt: string
  isMock: boolean
  synced: boolean
  updatedAt?: string
}

type ActivityPayload = { events: ListeningEventRecord[]; updatedAt?: string }

const MAX_BODY_BYTES = 2_000_000

function filePath(): string {
  const dir = ensureDir()
  return path.join(dir, 'listening-events.json')
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? value as Record<string, unknown> : null
}
function pick(record: Record<string, unknown>, keys: string[]) {
  for (const key of keys) if (key in record) return record[key]
  return undefined
}
function text(value: unknown, max = 500): string { return typeof value === 'string' ? value.trim().slice(0, max) : '' }
function num(value: unknown): number { const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN; return Number.isFinite(n) ? n : 0 }
function bool(value: unknown): boolean { return value === true || value === 'true' || value === 1 }
function iso(value: unknown): string { const s = text(value, 80); const ms = Date.parse(s); return Number.isFinite(ms) ? new Date(ms).toISOString() : '' }
function deviceType(value: unknown): ListeningEventRecord['deviceType'] {
  const v = text(value, 20).toLowerCase(); return v === 'pc' || v === 'android' || v === 'web' ? v : 'web'
}
function audioSource(value: unknown): ListeningEventRecord['audioSource'] {
  const v = text(value, 20).toLowerCase(); return v === 'online' || v === 'local' || v === 'offline' ? v : 'online'
}

export function normalizeEvent(raw: unknown): ListeningEventRecord | null {
  const record = asRecord(raw)
  if (!record) return null
  const clientEventId = text(pick(record, ['clientEventId', 'client_event_id', 'id']), 128)
  const playedAt = iso(pick(record, ['playedAt', 'played_at']))
  const title = text(pick(record, ['title']), 300)
  const artist = text(pick(record, ['artist']), 300)
  if (!clientEventId || !playedAt || !title) return null
  const durationSec = Math.max(0, Math.round(num(pick(record, ['durationSec', 'duration_sec']))))
  const listenedSec = Math.max(0, Math.min(durationSec || 86400, Math.round(num(pick(record, ['listenedSec', 'listened_sec'])))))
  const updatedAt = iso(pick(record, ['updatedAt', 'updated_at'])) || playedAt
  return {
    clientEventId,
    deviceType: deviceType(pick(record, ['deviceType', 'device_type'])),
    deviceName: text(pick(record, ['deviceName', 'device_name']), 120) || 'soniv',
    trackId: text(pick(record, ['trackId', 'track_id']), 300),
    title,
    artist,
    artwork: text(pick(record, ['artwork', 'coverUrl', 'cover_url', 'thumbnail']), 2000),
    videoId: text(pick(record, ['videoId', 'video_id']), 64),
    durationSec,
    listenedSec,
    audioSource: audioSource(pick(record, ['audioSource', 'audio_source'])),
    playedAt,
    isMock: bool(pick(record, ['isMock', 'is_mock'])),
    synced: bool(pick(record, ['synced'])) || true,
    updatedAt,
  }
}

export function mergeEvents(...groups: Array<readonly ListeningEventRecord[] | undefined>): ListeningEventRecord[] {
  const map = new Map<string, ListeningEventRecord>()
  for (const group of groups) {
    for (const item of group ?? []) {
      const existing = map.get(item.clientEventId)
      if (!existing) { map.set(item.clientEventId, item); continue }
      const a = Date.parse(existing.updatedAt || existing.playedAt) || 0
      const b = Date.parse(item.updatedAt || item.playedAt) || 0
      const base = b >= a ? item : existing
      const other = b >= a ? existing : item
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

export function readActivityFile(): ActivityPayload {
  const target = filePath()
  if (!existsSync(target)) return { events: [] }
  try {
    const raw = JSON.parse(readFileSync(target, 'utf8')) as unknown
    const record = asRecord(raw)
    const source = Array.isArray(raw) ? raw : Array.isArray(record?.events) ? record.events : []
    const events = source.map(normalizeEvent).filter((item): item is ListeningEventRecord => Boolean(item))
    return { events: mergeEvents(events), updatedAt: typeof record?.updatedAt === 'string' ? record.updatedAt : undefined }
  } catch {
    return { events: [] }
  }
}

export function writeActivityFile(payload: ActivityPayload): ActivityPayload {
  const dir = ensureDir()
  mkdirSync(dir, { recursive: true })
  const target = filePath()
  const tmp = `${target}.tmp`
  const next: ActivityPayload = { events: mergeEvents(payload.events), updatedAt: new Date().toISOString() }
  writeFileSync(tmp, JSON.stringify(next), 'utf8')
  renameSync(tmp, target)
  return next
}

export async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  return new Promise((resolve, reject) => {
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) { reject(new Error('Payload terlalu besar')); req.destroy(); return }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (!chunks.length) { resolve({}); return }
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))) } catch { reject(new Error('JSON tidak valid')) }
    })
    req.on('error', reject)
  })
}

export function sendJson(res: ServerResponse, status: number, value: unknown): void {
  if (res.writableEnded || res.headersSent) return
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(value))
}
