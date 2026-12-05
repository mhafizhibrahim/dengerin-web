/**
 * Penilaian kandidat resolve-track yang murni dan deterministik.
 *
 * Modul ini sengaja tidak menyentuh jaringan atau state global supaya bisa
 * diuji dengan fixture. Aturan utamanya: judul, audio studio, artis utama, dan
 * kedekatan durasi harus menang atas video musik resmi, cover, remix, atau
 * versi yang lebih lambat/cepat dari lagu aslinya.
 */

export interface ScorableTrack {
  title: string
  artist: string
  artists?: string[]
  /** Durasi dalam detik. */
  duration?: number
  source?: string
}

export interface ResolveQuery {
  title: string
  artist: string
  /** Durasi sumber dalam milidetik. */
  durationMs?: number
}

const SEPARATOR = /\s*(?:,|&|;|\bfeat\.?\b|\bft\.?\b|\bfeaturing\b|\bx\b|\bvs\.?\b)\s*/i

const NEGATIVE_MARKERS: Array<{ key: string; test: RegExp }> = [
  { key: 'cover', test: /\bcover\b/i },
  { key: 'remix', test: /\b(?:remix|rmx|bootleg|flip)\b/i },
  { key: 'sped up', test: /\b(?:sped\s*up|speed\s*up|speedup|nightcore)\b/i },
  { key: 'slowed', test: /\b(?:slowed|slow\s*down|slowed\s*(?:and|\+)?\s*reverb)\b/i },
  { key: 'reverb', test: /\breverb\b/i },
  { key: '8d', test: /\b8d\b/i },
  { key: 'karaoke', test: /\bkaraoke\b/i },
  { key: 'instrumental', test: /\b(?:instrumental|instrument)\b/i },
  { key: 'live', test: /\b(?:live|pertunjukan\s*langsung)\b/i },
  { key: 'acoustic', test: /\bacoustic\b/i },
  { key: 'parody', test: /\bparody\b/i },
  { key: 'reaction', test: /\b(?:reaction|reaksi)\b/i },
  { key: 'tutorial', test: /\b(?:tutorial|how\s*to\s*play)\b/i },
  { key: 'mashup', test: /\b(?:mashup|medley)\b/i },
]

/** Penanda yang harus dibuang dari judul sebelum membandingkan token. */
const TITLE_NOISE: RegExp[] = [
  /\s*[-–—]\s*topic\b/gi,
  /\bvevo\b/gi,
  /\bofficial\s+(?:music\s+)?video\b/gi,
  /\bmusic\s+video\b/gi,
  /\bofficial\s+(?:lyric|lyrics)\s+video\b/gi,
  /\b(?:lyric|lyrics)\s+video\b/gi,
  /\bofficial\s+audio\b/gi,
  /\baudio\s+only\b/gi,
  /\bprovided\s+to\s+youtube\s+by\b/gi,
  /\b(?:official|resmi)\b/gi,
  /\b(?:hd|hq|4k|8k)\b/gi,
]

export function stripTitleNoise(raw: string): string {
  let value = raw.trim()
  for (const pattern of TITLE_NOISE) value = value.replace(pattern, ' ')
  value = value.replace(/\[[^\]]*\]/g, ' ')
  value = value.replace(/\([^)]*\)/g, (match) => (
    /\b(?:remaster|remastered|version|versi|deluxe|explicit)\b/i.test(match) ? ' ' : match
  ))
  return value.replace(/\s{2,}/g, ' ').trim()
}

export function normalizeText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** Judul lagu ternormalisasi: tanpa `- Topic`, `VEVO`, `(Official Music Video)`, `[Lyrics]`, dll. */
export function normalizeTitle(raw: string): string {
  return normalizeText(stripTitleNoise(raw))
}

/** Nama artis ternormalisasi; `- Topic` dan `VEVO` tidak boleh mengubah identitas. */
export function normalizeArtist(raw: string): string {
  const cleaned = raw
    .replace(/\s*[-–—]\s*topic\b/gi, ' ')
    .replace(/\bvevo\b/gi, ' ')
    .replace(/\bofficial\b/gi, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
  return normalizeText(cleaned)
}

/** Artis utama: sebelum koma, `&`, `feat.`, `ft.`, `x`, atau `vs.`. */
export function primaryArtist(raw: string): string {
  return normalizeArtist(raw.split(SEPARATOR)[0] ?? raw)
}

export function tokenOverlap(left: string, right: string): number {
  const leftTokens = new Set(left.split(' ').filter(Boolean))
  const rightTokens = new Set(right.split(' ').filter(Boolean))
  if (!leftTokens.size || !rightTokens.size) return 0
  const shared = [...rightTokens].filter((token) => leftTokens.has(token)).length
  return shared / Math.max(leftTokens.size, rightTokens.size)
}

function containsAllTokens(needle: string, haystack: string): boolean {
  const wanted = needle.split(' ').filter(Boolean)
  if (!wanted.length) return false
  const found = new Set(haystack.split(' ').filter(Boolean))
  return wanted.every((token) => found.has(token))
}

export function isStudioAudio(track: ScorableTrack): boolean {
  const haystack = `${track.title} ${track.artist}`
  if (/\bofficial\s+audio\b/i.test(haystack)) return true
  if (/\s*[-–—]\s*topic\b/i.test(track.artist)) return true
  if (/\bprovided\s+to\s+youtube\b/i.test(track.title)) return true
  if (/\baudio\s+only\b/i.test(track.title)) return true
  if (/\baudio\b/i.test(track.title) && !/\bvideo\b/i.test(haystack)) return true
  return false
}

export function isMusicVideo(track: ScorableTrack): boolean {
  return /\bofficial\s+(?:music\s+)?video\b|\bmusic\s+video\b|\bvideo\s+oficial\b/i.test(
    `${track.title} ${track.artist}`,
  )
}

/**
 * Penalti untuk versi yang tidak diminta. Dikembalikan per penanda agar mudah
 * diuji; pemanggil menjumlahkannya sebagai penalti berat.
 */
export function negativeMarkers(track: ScorableTrack, query: ResolveQuery): string[] {
  const wanted = normalizeText(`${query.title} ${query.artist}`)
  const haystack = `${track.title} ${track.artist}`
  return NEGATIVE_MARKERS
    .filter((marker) => marker.test.test(haystack) && !marker.test.test(wanted) && !wanted.includes(marker.key))
    .map((marker) => marker.key)
}

export interface DurationScore {
  /** Poin kontribusi skor. */
  score: number
  deltaSeconds: number
  /** Versi yang terlalu jauh dari durasi sumber sebaiknya ditolak. */
  reject: boolean
}

export function durationScore(foundSeconds: number, wantedMs: number): DurationScore {
  if (!foundSeconds || !wantedMs) return { score: 0, deltaSeconds: 0, reject: false }
  const deltaSeconds = Math.abs(foundSeconds - wantedMs / 1000)
  if (deltaSeconds <= 6) return { score: 42, deltaSeconds, reject: false }
  if (deltaSeconds <= 15) return { score: -12, deltaSeconds, reject: false }
  if (deltaSeconds <= 20) return { score: -26, deltaSeconds, reject: false }
  return { score: -70, deltaSeconds, reject: true }
}

/**
 * Skor kandidat resolve. Semakin tinggi semakin cocok. Studio audio selalu
 * mendapat dorongan di atas video musik resmi, dan versi yang tidak diminta
 * mendapat penalti berat.
 */
export function scoreResolveCandidate(track: ScorableTrack, query: ResolveQuery): number {
  const wantedTitle = normalizeTitle(query.title)
  const foundTitle = normalizeTitle(track.title)
  const wantedArtist = primaryArtist(query.artist)
  const foundArtists = [track.artist, ...(track.artists ?? [])].filter(Boolean)
  const foundArtist = primaryArtist(track.artist || foundArtists[0] || '')
  const allArtists = foundArtists.map(normalizeArtist).join(' ')
  let score = 0

  if (wantedTitle && foundTitle === wantedTitle) score += 60
  else if (wantedTitle && foundTitle.includes(wantedTitle)) score += 46
  else if (wantedTitle && wantedTitle.includes(foundTitle) && foundTitle.length > 3) score += 32
  else score += Math.round(tokenOverlap(wantedTitle, foundTitle) * 34)

  if (containsAllTokens(wantedTitle, foundTitle)) score += 6

  if (wantedArtist) {
    if (foundArtist === wantedArtist) score += 38
    else if (foundArtist.includes(wantedArtist) || wantedArtist.includes(foundArtist)) score += 28
    else if (allArtists.includes(wantedArtist)) score += 22
    else score += Math.round(tokenOverlap(wantedArtist, allArtists) * 16)
  }

  if (isStudioAudio(track)) score += 16
  if (isMusicVideo(track)) score -= 12

  score += durationScore(track.duration ?? 0, query.durationMs ?? 0).score

  score -= negativeMarkers(track, query).length * 70

  return score
}

/** Kandidat yang terlalu jauh durasinya atau memakai penanda terlarang. */
export function isRejectedCandidate(track: ScorableTrack, query: ResolveQuery): boolean {
  if (negativeMarkers(track, query).length) return true
  return durationScore(track.duration ?? 0, query.durationMs ?? 0).reject
}

/** Urutkan kandidat dari yang paling cocok, stabil pada skor yang sama. */
export function rankCandidates<T extends ScorableTrack>(tracks: T[], query: ResolveQuery): T[] {
  return tracks
    .map((track, index) => ({ track, index, score: scoreResolveCandidate(track, query) }))
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .map((entry) => entry.track)
}

/** Judul ternormalisasi harus memuat semua token judul yang dicari. */
export function titleMatches(queryTitle: string, candidateTitle: string): boolean {
  const wanted = normalizeTitle(queryTitle)
  return Boolean(wanted) && containsAllTokens(wanted, normalizeTitle(candidateTitle))
}
