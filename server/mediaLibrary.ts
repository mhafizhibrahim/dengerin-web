import { createHash } from 'node:crypto'
import { existsSync, promises as fs } from 'node:fs'
import path from 'node:path'
import { parseFile } from 'music-metadata'
import type { LocalLibrary, LocalTrack } from '../shared/types.js'
import { ensureDir } from './dataDir.js'
import { isInsideRoot, samePath } from './httpFile.js'

const LOCAL_ORIGIN = 'http://127.0.0.1:3001'
const AUDIO_EXTENSIONS = new Set(['.flac', '.wav', '.wave', '.aif', '.aiff', '.alac', '.m4a', '.mp3', '.ogg', '.oga', '.opus'])
const LOSSLESS_EXTENSIONS = new Set(['.flac', '.wav', '.wave', '.aif', '.aiff', '.alac'])
const MAX_TRACKS = 20_000
const SCAN_CONCURRENCY = 4

interface StoredTrack extends LocalTrack {
  filePath: string
  mtime: number
  artworkFile?: string
}

interface StoredLibrary {
  roots: string[]
  tracks: StoredTrack[]
}

interface ParsedFile {
  track: StoredTrack
  artwork?: { data: Uint8Array; extension: string }
}

const libraryFile = () => path.join(ensureDir(), 'local-library.json')
const artworkDir = () => ensureDir('cache', 'artwork')

let stored: StoredLibrary = { roots: [], tracks: [] }
let scanning = false
let lastScanAt = 0
let lastError = ''
let loaded = false

function hashId(filePath: string): string {
  return createHash('sha1').update(filePath.toLowerCase()).digest('hex').slice(0, 20)
}

function isSupported(filePath: string): boolean {
  return AUDIO_EXTENSIONS.has(path.extname(filePath).toLowerCase())
}

function extensionForMime(mime: string | undefined, fallback = 'jpg'): string {
  if (!mime) return fallback
  if (/png/i.test(mime)) return 'png'
  if (/webp/i.test(mime)) return 'webp'
  if (/gif/i.test(mime)) return 'gif'
  return 'jpg'
}

function formatLabel(container: string | undefined, codec: string | undefined, filePath: string): string {
  const ext = path.extname(filePath).replace('.', '').toUpperCase()
  if (ext === 'M4A' || ext === 'ALAC') return codec && /alac/i.test(codec) ? 'ALAC' : 'M4A'
  if (ext === 'WAVE') return 'WAV'
  if (ext === 'AIF') return 'AIFF'
  return ext || (container ?? 'AUDIO').toUpperCase()
}

function isLosslessCodec(codec: string | undefined, container: string | undefined, filePath: string): boolean {
  if (LOSSLESS_EXTENSIONS.has(path.extname(filePath).toLowerCase())) return true
  return /flac|alac|pcm|aiff|wav|lossless/i.test(`${codec ?? ''} ${container ?? ''}`)
}

function cleanText(value: string | undefined, fallback: string): string {
  const text = (value ?? '').replace(/\s+/g, ' ').trim()
  return text || fallback
}

async function parseAudioFile(filePath: string, previous?: StoredTrack): Promise<ParsedFile> {
  const stat = await fs.stat(filePath)
  const id = hashId(filePath)
  let common: Awaited<ReturnType<typeof parseFile>>['common'] | undefined
  let format: Awaited<ReturnType<typeof parseFile>>['format'] | undefined
  try {
    const parsed = await parseFile(filePath, { duration: true, skipCovers: false })
    common = parsed.common
    format = parsed.format
  } catch {
    // Metadata rusak bukan alasan menggagalkan seluruh pemindaian.
  }

  const picture = common?.picture?.[0]
  let artworkFile = previous?.artworkFile
  let artwork: ParsedFile['artwork']
  if (picture?.data) {
    const extension = extensionForMime(picture.format)
    const bytes = picture.data instanceof Uint8Array
      ? picture.data
      : new Uint8Array(picture.data as ArrayLike<number>)
    artwork = { data: bytes, extension }
    artworkFile = `${id}.${extension}`
  }

  const codec = format?.codec
  const container = format?.container
  const duration = Number(format?.duration ?? 0)
  const sampleRate = Number(format?.sampleRate ?? 0)
  const bitDepth = Number(format?.bitsPerSample ?? 0)
  const bitrate = Number(format?.bitrate ?? 0)
  const lossless = isLosslessCodec(codec, container, filePath)
  const fallbackTitle = path.basename(filePath, path.extname(filePath))
  const track: StoredTrack = {
    id,
    title: cleanText(common?.title, fallbackTitle),
    artist: cleanText(common?.artist || common?.albumartist, 'Artis tidak dikenal'),
    album: cleanText(common?.album, ''),
    duration: Number.isFinite(duration) ? Math.max(0, duration) : 0,
    format: formatLabel(container, codec, filePath),
    codec: cleanText(codec, formatLabel(container, codec, filePath)),
    bitrate: Number.isFinite(bitrate) ? Math.max(0, Math.round(bitrate)) : 0,
    sampleRate: Number.isFinite(sampleRate) ? Math.max(0, Math.round(sampleRate)) : 0,
    bitDepth: Number.isFinite(bitDepth) ? Math.max(0, Math.round(bitDepth)) : 0,
    channels: Number(format?.numberOfChannels ?? 0) || 0,
    size: stat.size,
    lossless,
    hiRes: lossless && (bitDepth >= 24 || sampleRate > 48_000),
    artworkUrl: artworkFile ? `${LOCAL_ORIGIN}/api/local/artwork?id=${id}` : '',
    root: previous?.root ?? '',
    addedAt: previous?.addedAt ?? Date.now(),
    bpm: Number(common?.bpm ?? 0) || previous?.bpm,
    filePath,
    mtime: stat.mtimeMs,
    artworkFile,
  }
  return { track, artwork }
}

async function writeArtwork(id: string, artwork: NonNullable<ParsedFile['artwork']>): Promise<void> {
  try {
    await fs.writeFile(path.join(artworkDir(), `${id}.${artwork.extension}`), artwork.data)
  } catch {
    // Sampul gagal ditulis; lagu tetap dapat diputar.
  }
}

async function walk(root: string): Promise<string[]> {
  const files: string[] = []
  const pending = [root]
  while (pending.length && files.length < MAX_TRACKS) {
    const current = pending.pop() as string
    let entries
    try {
      entries = await fs.readdir(current, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      if (files.length >= MAX_TRACKS) break
      if (entry.isSymbolicLink()) continue
      if (entry.name.startsWith('.')) continue
      const full = path.join(current, entry.name)
      if (entry.isDirectory()) {
        pending.push(full)
      } else if (entry.isFile() && isSupported(full)) {
        files.push(full)
      }
    }
  }
  return files
}

async function mapWithConcurrency<T, R>(items: T[], limit: number, mapper: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let cursor = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const index = cursor
      cursor += 1
      if (index >= items.length) return
      results[index] = await mapper(items[index])
    }
  })
  await Promise.all(workers)
  return results
}

function publicTrack(track: StoredTrack): LocalTrack {
  const { filePath: _filePath, mtime: _mtime, artworkFile: _artworkFile, ...rest } = track
  return rest
}

function rootsRealpath(): Promise<string[]> {
  return Promise.all(stored.roots.map(async (root) => {
    try {
      return await fs.realpath(root)
    } catch {
      return root
    }
  }))
}

async function persist(): Promise<void> {
  const payload: StoredLibrary = {
    roots: stored.roots,
    tracks: stored.tracks,
  }
  const target = libraryFile()
  const temporary = `${target}.tmp`
  await fs.writeFile(temporary, JSON.stringify(payload), 'utf8')
  await fs.rename(temporary, target)
}

export async function loadLibrary(): Promise<void> {
  if (loaded) return
  loaded = true
  try {
    const raw = await fs.readFile(libraryFile(), 'utf8')
    const parsed = JSON.parse(raw) as Partial<StoredLibrary>
    stored = {
      roots: Array.isArray(parsed.roots) ? parsed.roots.filter((item): item is string => typeof item === 'string') : [],
      tracks: Array.isArray(parsed.tracks)
        ? parsed.tracks.filter((item): item is StoredTrack => Boolean(item && typeof item === 'object' && 'id' in item && 'filePath' in item))
        : [],
    }
  } catch {
    stored = { roots: [], tracks: [] }
  }
}

export function librarySnapshot(): LocalLibrary {
  return {
    roots: [...stored.roots],
    tracks: stored.tracks.map(publicTrack),
    scannedAt: lastScanAt,
    scanning,
    ...(lastError ? { error: lastError } : {}),
  }
}

export async function rescanLibrary(): Promise<LocalLibrary> {
  await loadLibrary()
  if (scanning) return librarySnapshot()
  scanning = true
  lastError = ''
  lastScanAt = Date.now()
  try {
    const previous = new Map(stored.tracks.map((track) => [track.id, track]))
    const nextTracks: StoredTrack[] = []
    for (const root of stored.roots) {
      let realRoot = root
      try {
        realRoot = await fs.realpath(root)
      } catch {
        continue
      }
      const files = await walk(realRoot)
      const parsed = await mapWithConcurrency(files, SCAN_CONCURRENCY, async (filePath) => {
        const id = hashId(filePath)
        try {
          const result = await parseAudioFile(filePath, previous.get(id))
          result.track.root = realRoot
          if (result.artwork) await writeArtwork(id, result.artwork)
          return result.track
        } catch {
          return null
        }
      })
      for (const track of parsed) {
        if (track) nextTracks.push(track)
        if (nextTracks.length >= MAX_TRACKS) break
      }
      if (nextTracks.length >= MAX_TRACKS) break
    }
    stored.tracks = nextTracks
    await persist()
  } catch (error) {
    lastError = error instanceof Error ? error.message : 'Pemindaian gagal'
  } finally {
    scanning = false
  }
  return librarySnapshot()
}

export async function addRoot(input: string): Promise<LocalLibrary> {
  await loadLibrary()
  const resolved = path.resolve(input)
  let stat
  try {
    stat = await fs.stat(resolved)
  } catch {
    throw new Error('Folder tidak ditemukan')
  }
  if (!stat.isDirectory()) throw new Error('Path bukan folder')
  if (!stored.roots.some((root) => samePath(root, resolved))) {
    stored.roots.push(resolved)
    await persist()
  }
  return rescanLibrary()
}

export async function removeRoot(input: string): Promise<LocalLibrary> {
  await loadLibrary()
  stored.roots = stored.roots.filter((root) => !samePath(root, input))
  stored.tracks = stored.tracks.filter((track) => !stored.roots.some((root) => isInsideRoot(track.filePath, root)))
  await persist()
  return librarySnapshot()
}

export async function getTrack(id: string): Promise<StoredTrack | null> {
  await loadLibrary()
  return stored.tracks.find((track) => track.id === id) ?? null
}

export async function artworkPath(id: string): Promise<string | null> {
  const track = await getTrack(id)
  if (!track?.artworkFile) return null
  const resolved = path.join(artworkDir(), path.basename(track.artworkFile))
  return existsSync(resolved) ? resolved : null
}

/** Validasi ulang sebelum streaming: berkas harus masih di dalam root terdaftar. */
export async function resolveTrackFile(id: string): Promise<StoredTrack | null> {
  const track = await getTrack(id)
  if (!track) return null
  try {
    const realFile = await fs.realpath(track.filePath)
    const roots = await rootsRealpath()
    if (!roots.some((root) => isInsideRoot(realFile, root))) return null
    if (!isSupported(realFile)) return null
    track.filePath = realFile
    return track
  } catch {
    return null
  }
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

export interface LocalMatchQuery {
  title: string
  artist?: string
  duration?: number
}

/** Pencocokan lokal-first untuk kualitas lossless hybrid. */
export async function matchLocalTrack(query: LocalMatchQuery): Promise<StoredTrack | null> {
  await loadLibrary()
  const wanted = normalize(query.title)
  if (!wanted) return null
  const wantedArtist = normalize(query.artist ?? '')
  let best: { track: StoredTrack; score: number } | null = null
  for (const track of stored.tracks) {
    if (!track.lossless) continue
    const title = normalize(track.title)
    let score = 0
    if (title === wanted) score += 6
    else if (title.includes(wanted) || wanted.includes(title)) score += 3
    else continue
    const artist = normalize(track.artist)
    if (wantedArtist && artist) {
      if (artist === wantedArtist) score += 4
      else if (artist.includes(wantedArtist) || wantedArtist.includes(artist)) score += 2
    }
    if (query.duration && track.duration > 0) {
      const diff = Math.abs(track.duration - query.duration)
      if (diff <= 2) score += 3
      else if (diff <= 6) score += 1
      else score -= 2
    }
    if (!best || score > best.score) best = { track, score }
  }
  return best && best.score >= 6 ? best.track : null
}

export function audioHeaderFor(track: StoredTrack): string {
  const codec = track.format.toLowerCase()
  return track.bitrate > 0 ? `${codec}-${Math.round(track.bitrate / 1000)}` : codec
}
