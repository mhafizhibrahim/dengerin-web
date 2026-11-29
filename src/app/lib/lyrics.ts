import type { ApiTrack as Track } from '../../../shared/types'

export interface LyricLine {
  time: number
  text: string
  timed: boolean
}

export interface LyricResult {
  lines: LyricLine[]
  hasTiming: boolean
}

const TIMESTAMP = /\[(\d{1,3}):(\d{2}(?:\.\d{1,3})?)\]/g
const ANY_TAG = /\[[^\]]+\]/g

export function parseLyrics(synced?: string, plain?: string): LyricResult {
  const lines: LyricLine[] = []
  if (synced) {
    for (const raw of synced.split(/\r?\n/)) {
      const timestamps = [...raw.matchAll(TIMESTAMP)]
      if (!timestamps.length) continue
      const text = raw.replace(ANY_TAG, '').trim()
      if (!text) continue
      for (const match of timestamps) {
        const time = Number(match[1]) * 60 + Number(match[2])
        lines.push({ time, text, timed: true })
      }
    }
  }
  if (lines.length) {
    return { lines: lines.sort((a, b) => a.time - b.time), hasTiming: true }
  }
  const fallback = (plain ?? '')
    .split(/\r?\n/)
    .map((text) => text.replace(ANY_TAG, '').trim())
    .filter(Boolean)
    .map((text) => ({ time: 0, text, timed: false }))
  return { lines: fallback, hasTiming: false }
}

export async function fetchLyrics(track: Track, signal?: AbortSignal): Promise<LyricResult> {
  const params = new URLSearchParams({
    artist_name: track.artist,
    track_name: track.title,
  })
  if (track.duration > 0) params.set('duration', String(Math.round(track.duration)))
  const response = await fetch(`https://lrclib.net/api/get?${params.toString()}`, { signal })
  if (!response.ok) throw new Error('Lirik tidak ditemukan')
  const data = await response.json() as { syncedLyrics?: string; plainLyrics?: string }
  return parseLyrics(data.syncedLyrics, data.plainLyrics)
}
