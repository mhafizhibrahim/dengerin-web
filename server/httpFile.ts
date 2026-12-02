import { createReadStream, promises as fs } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import path from 'node:path'

const MIME: Record<string, string> = {
  '.flac': 'audio/flac',
  '.wav': 'audio/wav',
  '.wave': 'audio/wav',
  '.aif': 'audio/aiff',
  '.aiff': 'audio/aiff',
  '.alac': 'audio/mp4',
  '.m4a': 'audio/mp4',
  '.mp4': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
}

export function mimeFor(filePath: string): string {
  return MIME[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream'
}

type ByteRange = { start: number; end: number }

/** Rentang byte tunggal; bentuk multi-range ditolak seperti pemutar audio native. */
function parseRange(header: string | undefined, size: number): ByteRange | null | 'invalid' {
  if (!header) return null
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!match) return 'invalid'
  if (!match[1] && !match[2]) return 'invalid'
  const last = Math.max(0, size - 1)
  if (!match[1]) {
    const suffix = Number(match[2])
    if (!Number.isFinite(suffix) || suffix <= 0) return 'invalid'
    return { start: Math.max(0, size - suffix), end: last }
  }
  const start = Number(match[1])
  if (!Number.isFinite(start) || start > last || start < 0) return 'invalid'
  const requestedEnd = match[2] ? Number(match[2]) : last
  if (!Number.isFinite(requestedEnd)) return 'invalid'
  return { start, end: Math.max(start, Math.min(requestedEnd, last)) }
}

export interface FileStreamMeta {
  /** Label codec/bitrate untuk header `X-Soniv-Audio`. */
  audio?: string
  /** Asal audio: local, offline-cache, atau local-hybrid. */
  source?: string
  cacheControl?: string
}

/**
 * Menyalurkan berkas apa pun dengan dukungan Range penuh tanpa menampung byte
 * di memori. Dipakai perpustakaan lokal, cache offline, dan sampul.
 */
export async function streamFile(
  req: IncomingMessage,
  res: ServerResponse,
  filePath: string,
  meta: FileStreamMeta = {},
): Promise<void> {
  let stat
  try {
    stat = await fs.stat(filePath)
  } catch {
    res.statusCode = 404
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify({ error: 'Berkas tidak ditemukan', code: 'FILE_NOT_FOUND' }))
    return
  }
  if (!stat.isFile()) {
    res.statusCode = 404
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify({ error: 'Berkas tidak ditemukan', code: 'FILE_NOT_FOUND' }))
    return
  }

  const size = stat.size
  const range = parseRange(req.headers.range, size)
  if (range === 'invalid') {
    res.statusCode = 416
    res.setHeader('Content-Range', `bytes */${size}`)
    res.setHeader('Cache-Control', 'no-store')
    res.end()
    return
  }

  const start = range ? range.start : 0
  const end = range ? range.end : Math.max(0, size - 1)
  const length = Math.max(0, end - start + 1)

  res.statusCode = range ? 206 : 200
  res.setHeader('Content-Type', mimeFor(filePath))
  res.setHeader('Accept-Ranges', 'bytes')
  res.setHeader('Content-Length', String(length))
  if (range) res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`)
  res.setHeader('Last-Modified', stat.mtime.toUTCString())
  res.setHeader('Cache-Control', meta.cacheControl ?? 'private, max-age=300')
  if (meta.audio) res.setHeader('X-Soniv-Audio', meta.audio)
  if (meta.source) res.setHeader('X-Soniv-Source', meta.source)

  if (req.method === 'HEAD' || size === 0) {
    res.end()
    return
  }

  const stream = createReadStream(filePath, { start, end })
  res.once('close', () => stream.destroy())
  stream.on('error', () => {
    if (!res.writableEnded) res.destroy()
  })
  stream.pipe(res)
}

/** Perbandingan path aman: case-insensitive di Windows. */
export function samePath(left: string, right: string): boolean {
  const a = path.resolve(left)
  const b = path.resolve(right)
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b
}

export function isInsideRoot(candidate: string, root: string): boolean {
  const resolvedRoot = path.resolve(root)
  const resolvedCandidate = path.resolve(candidate)
  const prefix = resolvedRoot.endsWith(path.sep) ? resolvedRoot : `${resolvedRoot}${path.sep}`
  if (process.platform === 'win32') {
    return resolvedCandidate.toLowerCase().startsWith(prefix.toLowerCase())
  }
  return resolvedCandidate.startsWith(prefix)
}
