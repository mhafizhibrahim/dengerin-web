/**
 * Pencocokan lirik yang murni dan dapat diuji.
 *
 * Aturan keras: lirik lagu lain tidak boleh tampil. Kandidat hanya diterima
 * bila judul cocok dan setidaknya satu artis utama cocok. Di antara kandidat
 * yang lolos, lirik bertanda waktu (synced) selalu diutamakan, lalu dipilih
 * yang durasinya paling dekat dengan audio yang sedang diputar.
 */
import {
  normalizeArtist,
  normalizeText,
  normalizeTitle,
  primaryArtist,
  tokenOverlap,
} from './resolveScoring.js'

export interface LyricsCandidate {
  id?: number
  trackName: string
  artistName: string
  albumName?: string
  /** Durasi metadata dalam detik. */
  duration?: number
  syncedLyrics?: string | null
  plainLyrics?: string | null
  instrumental?: boolean
}

export interface LyricsQuery {
  title: string
  artist: string
  /** Durasi audio aktif dalam detik (opsional). */
  duration?: number
}

function artistTokens(value: string): string[] {
  return value
    .split(/\s*(?:,|&|;|\bfeat\.?\b|\bft\.?\b|\bfeaturing\b|\bx\b|\bvs\.?\b)\s*/i)
    .flatMap((part) => primaryArtist(part).split(' '))
    .filter((token) => token.length > 1)
}

function titleCompatible(wanted: string, found: string): boolean {
  if (!wanted || !found) return false
  if (wanted === found) return true
  if (found.includes(wanted) || wanted.includes(found)) return true
  return tokenOverlap(wanted, found) >= 0.6
}

function artistCompatible(queryArtist: string, candidateArtist: string): boolean {
  const wantedPrimary = primaryArtist(queryArtist)
  if (!wantedPrimary) return true
  const found = normalizeArtist(candidateArtist)
  if (!found) return false
  if (found.includes(wantedPrimary) || wantedPrimary.includes(found)) return true
  const wantedTokens = artistTokens(queryArtist)
  if (!wantedTokens.length) return true
  // Minimal satu artis utama harus muncul, agar versi cover/tribute tidak lolos.
  return wantedTokens.some((token) => found.split(' ').includes(token))
}

/**
 * Validasi ketat: judul dan minimal satu artis utama harus cocok, serta durasi
 * tidak boleh melenceng lebih dari 20 detik bila keduanya diketahui.
 */
export function isLyricsCandidateCompatible(candidate: LyricsCandidate, query: LyricsQuery): boolean {
  const wantedTitle = normalizeTitle(query.title)
  const foundTitle = normalizeTitle(candidate.trackName)
  if (!titleCompatible(wantedTitle, foundTitle)) return false
  if (!artistCompatible(query.artist, candidate.artistName)) return false
  if (query.duration && candidate.duration) {
    if (Math.abs(candidate.duration - query.duration) > 20) return false
  }
  return true
}

function durationCloseness(queryDuration?: number, candidateDuration?: number): number {
  if (!queryDuration || !candidateDuration) return 6
  const delta = Math.abs(candidateDuration - queryDuration)
  if (delta <= 6) return 40
  if (delta <= 15) return 14
  if (delta <= 20) return -6
  return -80
}

export function scoreLyricsCandidate(candidate: LyricsCandidate, query: LyricsQuery): number {
  const wantedTitle = normalizeTitle(query.title)
  const foundTitle = normalizeTitle(candidate.trackName)
  const wantedArtist = primaryArtist(query.artist)
  const foundArtist = normalizeArtist(candidate.artistName)
  let score = 0

  if (foundTitle === wantedTitle) score += 60
  else if (foundTitle.includes(wantedTitle) || wantedTitle.includes(foundTitle)) score += 40
  else score += Math.round(tokenOverlap(wantedTitle, foundTitle) * 30)

  if (wantedArtist && (foundArtist.includes(wantedArtist) || wantedArtist.includes(foundArtist))) {
    score += 34
  } else {
    score += Math.round(tokenOverlap(wantedArtist, foundArtist) * 18)
  }

  score += durationCloseness(query.duration, candidate.duration)
  if (candidate.syncedLyrics?.trim()) score += 46
  else if (candidate.plainLyrics?.trim()) score += 10

  return score
}

/**
 * Pilih kandidat terbaik. Semua kandidat bertanda waktu dipertimbangkan lebih
 * dulu; bila tidak ada, baru gunakan lirik polos. `null` berarti tidak ada
 * lirik yang aman untuk lagu ini.
 */
export function pickBestLyrics(
  candidates: readonly LyricsCandidate[],
  query: LyricsQuery,
): LyricsCandidate | null {
  const usable = candidates.filter((candidate) => (
    !candidate.instrumental
    && Boolean((candidate.syncedLyrics?.trim() || candidate.plainLyrics?.trim()))
    && isLyricsCandidateCompatible(candidate, query)
  ))
  if (!usable.length) return null

  const synced = usable.filter((candidate) => Boolean(candidate.syncedLyrics?.trim()))
  const pool = synced.length ? synced : usable
  return [...pool].sort((left, right) => (
    scoreLyricsCandidate(right, query) - scoreLyricsCandidate(left, query)
  ))[0] ?? null
}

/** Kueri pencarian bertahap: exact penuh, lalu artis utama, lalu judul murni. */
export function lyricsSearchQueries(query: LyricsQuery): Array<{ title: string; artist: string; exact: boolean }> {
  const cleanTitle = normalizeTitle(query.title) || query.title.trim()
  const cleanArtist = normalizeArtist(query.artist) || query.artist.trim()
  const primary = primaryArtist(query.artist)
  const list: Array<{ title: string; artist: string; exact: boolean }> = []
  const push = (title: string, artist: string, exact: boolean) => {
    if (!title) return
    if (list.some((item) => item.title === title && item.artist === artist)) return
    list.push({ title, artist, exact })
  }
  push(cleanTitle, cleanArtist, true)
  if (primary && primary !== cleanArtist) push(cleanTitle, primary, false)
  push(cleanTitle, '', false)
  return list
}

export function normalizeLyricsText(value: string): string {
  return normalizeText(value)
}
