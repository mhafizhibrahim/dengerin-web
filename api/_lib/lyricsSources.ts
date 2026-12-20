/**
 * Sumber lirik tambahan yang sengaja dibuat murni dan ringan.
 *
 * Modul ini tidak menyentuh jaringan atau state global. Tugasnya hanya:
 * - mencocokkan lagu yang punya jalur khusus (override),
 * - menyiapkan URL permintaan Lyrica tanpa fitur berat (AI/word-level),
 * - menormalkan respons Lyrica menjadi kandidat `lyricsMatch`.
 */
import type { LyricsCandidate } from './lyricsMatch.js'
import {
  normalizeArtist,
  normalizeTitle,
  primaryArtist,
} from './resolveScoring.js'

export interface LyricsQuery {
  title: string
  artist: string
  duration?: number
}

interface LyricsOverride {
  title: string
  artist: string
  duration: number
}

/**
 * Daftar lagu yang harus selalu lolos pencocokan meski metadata pemutaran
 * berbeda dari metadata penyedia lirik.
 */
const LYRICS_OVERRIDES: readonly LyricsOverride[] = [
  { title: "Merry Christmas, Please Don't Call", artist: 'Bleachers', duration: 202 },
]

function containsAllTokens(needle: string, haystack: string): boolean {
  const wanted = needle.split(' ').filter(Boolean)
  if (!wanted.length) return false
  const found = new Set(haystack.split(' ').filter(Boolean))
  return wanted.every((token) => found.has(token))
}

function artistCompatible(left: string, right: string): boolean {
  if (!left || !right) return false
  if (left === right) return true
  if (left.includes(right) || right.includes(left)) return true
  return primaryArtist(left) === primaryArtist(right)
}

/**
 * Override hanya aktif bila seluruh token judul kanonik ada di judul query.
 * Judul yang lebih pendek tidak boleh mengaktifkan override.
 */
export function lyricsOverrideFor(query: LyricsQuery): LyricsOverride | null {
  const wantedTitle = normalizeTitle(query.title)
  const wantedArtist = normalizeArtist(query.artist)
  if (!wantedTitle || !wantedArtist) return null
  return LYRICS_OVERRIDES.find((item) => (
    containsAllTokens(normalizeTitle(item.title), wantedTitle)
    && artistCompatible(wantedArtist, normalizeArtist(item.artist))
  )) ?? null
}

/**
 * Jalur override memakai judul/artis kanonik dan tanpa filter durasi.
 * Durasi tetap disimpan sebagai informasi, bukan sebagai syarat penerimaan.
 */
export function lyricsOverrideStage(query: LyricsQuery): LyricsQuery | null {
  const override = lyricsOverrideFor(query)
  if (!override) return null
  return { ...override }
}

function asText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function lrcTime(ms: number): string {
  const safe = Number.isFinite(ms) && ms > 0 ? ms : 0
  const minutes = Math.floor(safe / 60000)
  const seconds = Math.floor((safe % 60000) / 1000)
  const hundredths = Math.floor((safe % 1000) / 10)
  return `[${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}]`
}

/** Ubah `timed_lyrics` Lyrica menjadi LRC yang dipahami parser lirik kita. */
export function timedLyricsToLrc(value: unknown): string {
  if (!Array.isArray(value)) return ''
  return value
    .map((item) => {
      if (!item || typeof item !== 'object') return ''
      const row = item as Record<string, unknown>
      const text = asText(row.text)
      if (!text) return ''
      const start = Number(row.start_time ?? row.start ?? 0)
      return `${lrcTime(start)}${text}`
    })
    .filter(Boolean)
    .join('\n')
}

/**
 * Terima hanya field lirik standar. Field AI translation/romanization sengaja
 * diabaikan supaya tidak ada biaya dan tidak ada kerja tambahan.
 */
export function parseLyricaPayload(value: unknown, query: LyricsQuery): LyricsCandidate[] {
  if (!value || typeof value !== 'object') return []
  const root = value as Record<string, unknown>
  if (asText(root.status) && asText(root.status) !== 'success') return []
  const data = root.data && typeof root.data === 'object'
    ? root.data as Record<string, unknown>
    : root

  const trackName = asText(data.title) || asText(data.song) || query.title
  const artistName = asText(data.artist) || query.artist
  if (!trackName || !artistName) return []

  const syncedLyrics = asText(data.syncedLyrics)
    || asText(data.synced_lyrics)
    || asText(data.lrc)
    || asText(data.timedLyrics)
    || timedLyricsToLrc(data.timed_lyrics || data.timedLyrics)
  const plainLyrics = asText(data.plainLyrics)
    || asText(data.plain_lyrics)
    || asText(data.lyrics)
  if (!syncedLyrics && !plainLyrics) return []

  return [{
    trackName,
    artistName,
    duration: Number(data.duration) > 0 ? Number(data.duration) : undefined,
    syncedLyrics: syncedLyrics || null,
    plainLyrics: plainLyrics || null,
  }]
}

/** URL Lyrica tanpa `translate`, `romanize`, `word`, atau `syllabus`. */
export function lyricaRequestUrl(baseUrl: string, query: LyricsQuery): string | null {
  const trimmed = baseUrl.trim()
  if (!trimmed) return null
  try {
    const url = new URL(trimmed)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    if (url.pathname === '/' || !url.pathname) url.pathname = '/lyrics/'
    else if (!url.pathname.endsWith('/')) url.pathname = `${url.pathname}/`
    url.search = ''
    url.searchParams.set('artist', query.artist)
    url.searchParams.set('song', query.title)
    url.searchParams.set('timestamps', 'true')
    return url.toString()
  } catch {
    return null
  }
}
