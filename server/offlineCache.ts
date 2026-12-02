import { randomBytes } from 'node:crypto'
import { createWriteStream, existsSync, promises as fs } from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { AudioQuality, OfflineEntry, OfflineJob, OfflineState } from '../shared/types.js'
import { resolveOnlineAudio } from '../api/_lib/musicApi.js'
import { ensureDir } from './dataDir.js'

const MAX_CONCURRENT = 2
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/

interface StoredOffline extends OfflineEntry {
  file: string
}

interface OfflineIndex {
  entries: StoredOffline[]
}

export interface OfflineDownloadInput {
  id: string
  title: string
  artist: string
  duration?: number
  quality?: AudioQuality
}

let stored: OfflineIndex = { entries: [] }
let loaded = false
let sequence = 0
const jobs = new Map<string, OfflineJob>()
const controllers = new Map<string, AbortController>()
const queue: Array<() => void> = []
let running = 0

const offlineDir = () => ensureDir('cache', 'offline')
const indexPath = () => path.join(ensureDir('cache'), 'offline-index.json')

function extensionFor(contentType: string): string {
  if (/ogg|opus/i.test(contentType)) return 'ogg'
  if (/mpeg|mp3/i.test(contentType)) return 'mp3'
  if (/webm/i.test(contentType)) return 'webm'
  return 'm4a'
}

async function persist(): Promise<void> {
  const target = indexPath()
  const temporary = `${target}.tmp`
  await fs.writeFile(temporary, JSON.stringify(stored), 'utf8')
  await fs.rename(temporary, target)
}

function prune(): void {
  stored.entries = stored.entries.filter((entry) => {
    try {
      return existsSync(entry.file)
    } catch {
      return false
    }
  })
}

export async function loadOffline(): Promise<void> {
  if (loaded) return
  loaded = true
  try {
    const raw = await fs.readFile(indexPath(), 'utf8')
    const parsed = JSON.parse(raw) as Partial<OfflineIndex>
    stored = {
      entries: Array.isArray(parsed.entries)
        ? parsed.entries.filter((item): item is StoredOffline => Boolean(item && typeof item === 'object' && 'id' in item && 'file' in item))
        : [],
    }
  } catch {
    stored = { entries: [] }
  }
  prune()
}

export function offlineState(): OfflineState {
  const entries = stored.entries.map(({ file: _file, ...rest }) => rest)
  return {
    entries,
    jobs: [...jobs.values()].slice(-40),
    totalBytes: entries.reduce((total, entry) => total + (entry.size || 0), 0),
  }
}

export async function offlineEntry(id: string): Promise<StoredOffline | null> {
  await loadOffline()
  return stored.entries.find((entry) => entry.id === id) ?? null
}

export async function offlineFilePath(id: string): Promise<string | null> {
  const entry = await offlineEntry(id)
  if (!entry) return null
  return existsSync(entry.file) ? entry.file : null
}

export async function deleteOffline(id: string): Promise<OfflineState> {
  await loadOffline()
  const entry = stored.entries.find((item) => item.id === id)
  stored.entries = stored.entries.filter((item) => item.id !== id)
  if (entry) {
    try {
      await fs.unlink(entry.file)
    } catch {
      // Berkas mungkin sudah dihapus pengguna.
    }
  }
  const controller = controllers.get(id)
  if (controller) {
    controller.abort()
    controllers.delete(id)
  }
  await persist()
  return offlineState()
}

function schedule(run: () => void): void {
  if (running < MAX_CONCURRENT) {
    running += 1
    run()
    return
  }
  queue.push(run)
}

function finishSlot(): void {
  running = Math.max(0, running - 1)
  const next = queue.shift()
  if (next) {
    running += 1
    next()
  }
}

async function downloadJob(job: OfflineJob, input: OfflineDownloadInput): Promise<void> {
  const controller = new AbortController()
  controllers.set(input.id, controller)
  job.status = 'running'
  job.progress = 0
  const quality: AudioQuality = input.quality === 'saver' ? 'saver' : 'standard'
  try {
    const source = await resolveOnlineAudio(input.id, quality)
    const extension = extensionFor(source.contentType)
    const target = path.join(offlineDir(), `${input.id}.${extension}`)
    const temporary = `${target}.part`
    const response = await fetch(source.url, {
      headers: {
        ...(source.upstreamHeaders ?? {}),
        ...(source.totalSize > 0 ? { Range: `bytes=0-${source.totalSize - 1}` } : {}),
      },
      signal: controller.signal,
    })
    if (!response.ok || !response.body) {
      throw new Error(`Sumber audio merespons ${response.status}`)
    }
    const total = Number(response.headers.get('content-length') ?? 0) || source.totalSize || 0
    let received = 0
    const body = Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0])
    body.on('data', (chunk: Buffer) => {
      received += chunk.length
      if (total > 0) job.progress = Math.min(0.99, received / total)
    })
    await pipeline(body, createWriteStream(temporary))
    await fs.rename(temporary, target)
    const size = (await fs.stat(target)).size
    const entry: StoredOffline = {
      id: input.id,
      title: input.title,
      artist: input.artist,
      duration: Number(input.duration ?? 0) || 0,
      quality,
      size,
      format: extension.toUpperCase(),
      createdAt: Date.now(),
      file: target,
    }
    stored.entries = [entry, ...stored.entries.filter((item) => item.id !== input.id)]
    await persist()
    job.status = 'done'
    job.progress = 1
  } catch (error) {
    job.status = controller.signal.aborted ? 'error' : 'error'
    job.error = controller.signal.aborted
      ? 'Unduhan dibatalkan'
      : error instanceof Error ? error.message : 'Unduhan gagal'
  } finally {
    controllers.delete(input.id)
    finishSlot()
  }
}

export async function startDownload(input: OfflineDownloadInput): Promise<OfflineJob> {
  await loadOffline()
  if (!VIDEO_ID.test(input.id)) throw new Error('ID lagu tidak valid')
  const existing = stored.entries.find((entry) => entry.id === input.id)
  if (existing) {
    return {
      id: `offline-${existing.id}`,
      trackId: existing.id,
      title: existing.title,
      artist: existing.artist,
      quality: existing.quality,
      status: 'done',
      progress: 1,
    }
  }
  const active = [...jobs.values()].find((job) => job.trackId === input.id && (job.status === 'queued' || job.status === 'running'))
  if (active) return active

  sequence += 1
  const job: OfflineJob = {
    id: `job-${Date.now().toString(36)}-${sequence}-${randomBytes(2).toString('hex')}`,
    trackId: input.id,
    title: input.title,
    artist: input.artist,
    quality: input.quality === 'saver' ? 'saver' : 'standard',
    status: 'queued',
    progress: 0,
  }
  jobs.set(job.id, job)
  schedule(() => { void downloadJob(job, input) })
  return job
}
