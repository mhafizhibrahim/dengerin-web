import type { ApiTrack as Track } from '../../../shared/types'
import { apiUrl } from './api'

export interface LyricLine {
  time: number
  text: string
  timed: boolean
}

export interface LyricResult {
  lines: LyricLine[]
  hasTiming: boolean
}

/** `[mm:ss]`, `[mm:ss.x]`, `[mm:ss.xx]`, atau `[mm:ss.xxx]`. */
const TIMESTAMP = /\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g
const OFFSET_TAG = /\[offset:\s*([+-]?\d+)\s*\]/i
const ANY_TAG = /\[[^\]]*\]/g

/** Pecahan diubah ke milidetik sesuai jumlah digitnya. */
export function timestampToSeconds(minutes: string, seconds: string, fraction?: string): number {
  let ms = 0
  if (fraction) {
    if (fraction.length === 1) ms = Number(fraction) * 100
    else if (fraction.length === 2) ms = Number(fraction) * 10
    else ms = Number(fraction)
  }
  return Number(minutes) * 60 + Number(seconds) + ms / 1000
}

/**
 * Parser LRC lengkap: menerapkan `[offset:±ms]`, memecah banyak timestamp pada
 * satu baris, dan mengabaikan tag metadata seperti `[ti:]`, `[ar:]`, `[al:]`,
 * `[by:]`, dan `[length:]`.
 */
export function parseLyrics(synced?: string, plain?: string): LyricResult {
  const lines: LyricLine[] = []
  if (synced) {
    const offsetMatch = OFFSET_TAG.exec(synced)
    const offsetSeconds = offsetMatch ? Number(offsetMatch[1]) / 1000 : 0
    for (const raw of synced.split(/\r?\n/)) {
      TIMESTAMP.lastIndex = 0
      const stamps: number[] = []
      let match: RegExpExecArray | null
      while ((match = TIMESTAMP.exec(raw)) !== null) {
        stamps.push(timestampToSeconds(match[1], match[2], match[3]))
      }
      if (!stamps.length) continue
      const text = raw.replace(ANY_TAG, '').trim()
      if (!text) continue
      for (const stamp of stamps) {
        lines.push({ time: Math.max(0, stamp + offsetSeconds), text, timed: true })
      }
    }
  }
  if (lines.length) {
    lines.sort((a, b) => a.time - b.time)
    return { lines, hasTiming: true }
  }

  const fallback = (plain ?? '')
    .split(/\r?\n/)
    .map((text) => text.replace(ANY_TAG, '').trim())
    .filter(Boolean)
    .map((text) => ({ time: 0, text, timed: false }))
  return { lines: fallback, hasTiming: false }
}

interface LyricsResponse {
  syncedLyrics?: string
  plainLyrics?: string
  found?: boolean
}

/**
 * Lirik selalu diambil lewat backend (`/api/lyrics`) agar pencocokan bertahap
 * dan pemilihan synced terdekat terjadi di satu tempat yang teruji.
 */
export async function fetchLyrics(
  track: Track,
  signal?: AbortSignal,
  durationSeconds?: number,
): Promise<LyricResult> {
  const params = new URLSearchParams({
    title: track.title,
    artist: track.artist,
  })
  const duration = durationSeconds && durationSeconds > 0 ? durationSeconds : track.duration
  if (duration > 0) params.set('duration', String(Math.round(duration)))
  if (track.videoId) params.set('videoId', track.videoId)
  if (track.album) params.set('album', track.album)

  const response = await fetch(apiUrl(`/api/lyrics?${params.toString()}`), { signal })
  if (response.status === 404) throw new Error('Lirik tidak ditemukan untuk lagu ini')
  if (!response.ok) throw new Error('Lirik gagal dimuat')
  const data = await response.json() as LyricsResponse
  if (!data.syncedLyrics?.trim() && !data.plainLyrics?.trim()) {
    throw new Error('Lirik tidak ditemukan untuk lagu ini')
  }
  return parseLyrics(data.syncedLyrics, data.plainLyrics)
}
