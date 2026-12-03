import type { IncomingMessage, ServerResponse } from 'node:http'
import type { AudioQuality } from '../shared/types.js'
import { mimeFor, streamFile } from './httpFile.js'
import {
  addRoot,
  artworkPath,
  audioHeaderFor,
  librarySnapshot,
  loadLibrary,
  matchLocalTrack,
  removeRoot,
  rescanLibrary,
  resolveTrackFile,
} from './mediaLibrary.js'
import {
  deleteOffline,
  loadOffline,
  offlineEntry,
  offlineFilePath,
  offlineState,
  startDownload,
} from './offlineCache.js'
import { readActivityFile, readJsonBody, sendJson as sendActivityJson, writeActivityFile, normalizeEvent } from './activityStore.js'

function sendJson(res: ServerResponse, status: number, value: unknown): void {
  if (res.writableEnded || res.headersSent) return
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(value))
}

async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > 64 * 1024) {
        reject(new Error('Payload terlalu besar'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (!chunks.length) {
        resolve({})
        return
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        resolve(parsed && typeof parsed === 'object' ? parsed as Record<string, unknown> : {})
      } catch {
        reject(new Error('Payload bukan JSON yang sah'))
      }
    })
    req.on('error', reject)
  })
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

export function isLoopbackRequest(req: IncomingMessage): boolean {
  const address = req.socket.remoteAddress ?? ''
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1'
}

export function isLocalOnlyPath(pathname: string): boolean {
  return pathname.startsWith('/api/local/') || pathname.startsWith('/api/offline') || pathname === '/api/activity'
}

/**
 * Rute desktop yang hanya boleh diakses dari perangkat ini: perpustakaan lokal,
 * cache offline, dan cabang lossless hybrid. Route online biasa tetap diteruskan
 * ke middleware API yang sudah ada.
 */
export function createDesktopLocalRoutes() {
  return (req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1:3001')
    const pathname = url.pathname
    const method = req.method ?? 'GET'

    if (!isLocalOnlyPath(pathname) && pathname !== '/api/stream') {
      next()
      return
    }

    void (async () => {
      if (pathname === '/api/activity') {
        if (!isLoopbackRequest(req)) {
          sendActivityJson(res, 403, { error: 'Hanya tersedia dari perangkat ini', code: 'LOOPBACK_ONLY' })
          return
        }
        if (method !== 'GET' && method !== 'HEAD' && method !== 'PUT') {
          sendActivityJson(res, 405, { error: 'Metode tidak didukung', code: 'METHOD_NOT_ALLOWED' })
          return
        }
        if (method === 'GET' || method === 'HEAD') {
          const payload = readActivityFile()
          sendActivityJson(res, 200, payload)
          return
        }
        const body = await readJsonBody(req)
        const record = body && typeof body === 'object' ? body as Record<string, unknown> : {}
        const source = Array.isArray(body) ? body : Array.isArray(record.events) ? record.events : []
        const events = source.map(normalizeEvent).filter((item): item is NonNullable<ReturnType<typeof normalizeEvent>> => Boolean(item))
        const saved = writeActivityFile({ events })
        sendActivityJson(res, 200, saved)
        return
      }

      if (pathname === '/api/local/library') {
        if (method !== 'GET' && method !== 'HEAD') {
          sendJson(res, 405, { error: 'Metode tidak didukung', code: 'METHOD_NOT_ALLOWED' })
          return
        }
        await loadLibrary()
        sendJson(res, 200, librarySnapshot())
        return
      }

      if (pathname === '/api/local/roots') {
        if (method === 'POST') {
          const body = await readBody(req)
          const folder = text(body.path)
          if (!folder) {
            sendJson(res, 400, { error: 'Path folder wajib diisi', code: 'INVALID_ROOT' })
            return
          }
          sendJson(res, 200, await addRoot(folder))
          return
        }
        if (method === 'DELETE') {
          const folder = url.searchParams.get('path')?.trim() ?? ''
          if (!folder) {
            sendJson(res, 400, { error: 'Path folder wajib diisi', code: 'INVALID_ROOT' })
            return
          }
          sendJson(res, 200, await removeRoot(folder))
          return
        }
        sendJson(res, 405, { error: 'Metode tidak didukung', code: 'METHOD_NOT_ALLOWED' })
        return
      }

      if (pathname === '/api/local/rescan') {
        if (method !== 'POST') {
          sendJson(res, 405, { error: 'Metode tidak didukung', code: 'METHOD_NOT_ALLOWED' })
          return
        }
        sendJson(res, 200, await rescanLibrary())
        return
      }

      if (pathname === '/api/local/stream') {
        if (method !== 'GET' && method !== 'HEAD') {
          sendJson(res, 405, { error: 'Metode tidak didukung', code: 'METHOD_NOT_ALLOWED' })
          return
        }
        const id = url.searchParams.get('id')?.trim() ?? ''
        const track = await resolveTrackFile(id)
        if (!track) {
          sendJson(res, 404, { error: 'Lagu lokal tidak ditemukan', code: 'LOCAL_TRACK_NOT_FOUND' })
          return
        }
        await streamFile(req, res, track.filePath, {
          audio: audioHeaderFor(track),
          source: 'local',
          cacheControl: 'private, max-age=3600',
        })
        return
      }

      if (pathname === '/api/local/artwork') {
        if (method !== 'GET' && method !== 'HEAD') {
          sendJson(res, 405, { error: 'Metode tidak didukung', code: 'METHOD_NOT_ALLOWED' })
          return
        }
        const id = url.searchParams.get('id')?.trim() ?? ''
        const file = await artworkPath(id)
        if (!file) {
          sendJson(res, 404, { error: 'Sampul tidak ditemukan', code: 'ARTWORK_NOT_FOUND' })
          return
        }
        res.setHeader('Content-Type', mimeFor(file))
        await streamFile(req, res, file, { cacheControl: 'public, max-age=604800' })
        return
      }

      if (pathname === '/api/offline') {
        if (method === 'GET' || method === 'HEAD') {
          await loadOffline()
          sendJson(res, 200, offlineState())
          return
        }
        if (method === 'DELETE') {
          const id = url.searchParams.get('id')?.trim() ?? ''
          if (!id) {
            sendJson(res, 400, { error: 'ID lagu wajib diisi', code: 'INVALID_ID' })
            return
          }
          sendJson(res, 200, await deleteOffline(id))
          return
        }
        sendJson(res, 405, { error: 'Metode tidak didukung', code: 'METHOD_NOT_ALLOWED' })
        return
      }

      if (pathname === '/api/offline/download') {
        if (method !== 'POST') {
          sendJson(res, 405, { error: 'Metode tidak didukung', code: 'METHOD_NOT_ALLOWED' })
          return
        }
        const body = await readBody(req)
        const id = text(body.id)
        if (!id) {
          sendJson(res, 400, { error: 'ID lagu wajib diisi', code: 'INVALID_ID' })
          return
        }
        const job = await startDownload({
          id,
          title: text(body.title) || 'Tanpa judul',
          artist: text(body.artist),
          duration: Number(body.duration ?? 0),
          quality: body.quality === 'saver' ? 'saver' : 'standard',
        })
        sendJson(res, 202, job)
        return
      }

      if (pathname === '/api/offline/lookup') {
        if (method !== 'GET' && method !== 'HEAD') {
          sendJson(res, 405, { error: 'Metode tidak didukung', code: 'METHOD_NOT_ALLOWED' })
          return
        }
        const id = url.searchParams.get('id')?.trim() ?? ''
        const entry = id ? await offlineEntry(id) : null
        sendJson(res, 200, {
          id,
          cached: Boolean(entry),
          entry: entry ? {
            id: entry.id,
            title: entry.title,
            artist: entry.artist,
            duration: entry.duration,
            quality: entry.quality,
            size: entry.size,
            format: entry.format,
            createdAt: entry.createdAt,
          } : null,
        })
        return
      }

      if (pathname === '/api/offline/stream') {
        if (method !== 'GET' && method !== 'HEAD') {
          sendJson(res, 405, { error: 'Metode tidak didukung', code: 'METHOD_NOT_ALLOWED' })
          return
        }
        const id = url.searchParams.get('id')?.trim() ?? ''
        const file = await offlineFilePath(id)
        const entry = await offlineEntry(id)
        if (!file || !entry) {
          sendJson(res, 404, { error: 'Audio offline tidak ditemukan', code: 'OFFLINE_NOT_FOUND' })
          return
        }
        await streamFile(req, res, file, {
          audio: entry.format.toLowerCase(),
          source: 'offline-cache',
          cacheControl: 'private, max-age=3600',
        })
        return
      }

      if (pathname === '/api/stream') {
        // Hybrid lossless: cari berkas lokal yang cocok; bila tidak ada,
        // teruskan ke aliran online standar tanpa mengubah kontrak Range.
        const quality = url.searchParams.get('quality')
        if (quality === 'lossless' && isLoopbackRequest(req)) {
          const title = url.searchParams.get('title')?.trim() ?? ''
          const artist = url.searchParams.get('artist')?.trim() ?? ''
          const duration = Number(url.searchParams.get('duration') ?? 0)
          const match = title ? await matchLocalTrack({ title, artist, duration }) : null
          if (match) {
            if (method !== 'GET' && method !== 'HEAD') {
              sendJson(res, 405, { error: 'Metode tidak didukung', code: 'METHOD_NOT_ALLOWED' })
              return
            }
            const file = await resolveTrackFile(match.id)
            if (file) {
              await streamFile(req, res, file.filePath, {
                audio: audioHeaderFor(file),
                source: 'local-hybrid',
                cacheControl: 'private, max-age=3600',
              })
              return
            }
          }
        }
        next()
        return
      }

      next()
    })().catch((error: unknown) => {
      console.error('[soniv-local]', error)
      if (!res.headersSent) {
        sendJson(res, 500, {
          error: error instanceof Error ? error.message : 'Layanan lokal terganggu',
          code: 'LOCAL_SERVICE_FAILED',
        })
      } else if (!res.writableEnded) {
        res.end()
      }
    })
  }
}

export type { AudioQuality }
