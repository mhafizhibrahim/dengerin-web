import type { ApiTrack } from '../../../shared/types'
import { apiUrl } from './api'

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/

export type ThumbnailVariant = 'maxresdefault' | 'hqdefault' | 'sddefault' | 'mqdefault'

/** Sampul statis YouTube: tidak menjalani resize dinamis di Google. */
export function youtubeArtwork(videoId?: string, variant: ThumbnailVariant = 'hqdefault'): string {
  return videoId && VIDEO_ID.test(videoId)
    ? `https://i.ytimg.com/vi/${videoId}/${variant}.jpg`
    : ''
}

export function videoIdFromArtwork(url: string): string {
  const match = /i\.ytimg\.com\/vi\/([A-Za-z0-9_-]{11})/.exec(url)
  return match?.[1] ?? ''
}

function hostnameOf(url: string): string {
  try {
    return new URL(url, 'http://localhost').hostname.toLowerCase()
  } catch {
    return ''
  }
}

export function isSpotifyArtwork(url: string): boolean {
  return /(^|\.)scdn\.co$/.test(hostnameOf(url))
}

export function isGoogleArtwork(url: string): boolean {
  const host = hostnameOf(url)
  return host === 'lh3.googleusercontent.com' || host === 'yt3.googleusercontent.com'
}

export function isYtimgArtwork(url: string): boolean {
  return hostnameOf(url) === 'i.ytimg.com'
}

/**
 * Avatar kanal (monogram huruf, logo kanal, atau foto profil) bukan sampul
 * musik. Deteksi lewat pola URL agar tidak perlu memeriksa gambar satu per satu.
 */
export function isLetterAvatarArtwork(url: string): boolean {
  if (!url) return false
  if (/artist_avatar|default_avatar|no_image|blank|placeholder|monogram|letter_avatar|no-rj/i.test(url)) {
    return true
  }
  if (/gstatic\.com\/youtube\/media\/ytm\/images\//i.test(url)) return true
  const host = hostnameOf(url)
  if (host === 'yt3.ggpht.com' || host === 'yt3.googleusercontent.com') return true
  // Foto profil Google biasanya memakai ukuran kecil `=s120-c-k-...`.
  return host === 'lh3.googleusercontent.com' && /=s\d{2,3}(?:-|$)/.test(url) && /-c-k-/.test(url)
}

/**
 * Naikkan resolusi sampul tanpa mengubah rasio: thumbnail YouTube statis
 * dinaikkan ke varian `sddefault`/`hqdefault`, foto Google ke 544 px persegi.
 */
export function upgradeArtworkSize(url: string): string {
  if (!url) return ''
  if (isYtimgArtwork(url)) {
    return url.replace(/\/(default|mqdefault)\.jpg$/i, (_match, variant: string) =>
      variant.toLowerCase() === 'default' ? '/sddefault.jpg' : '/hqdefault.jpg')
  }
  return squareGoogleArtwork(url)
}

export function proxyImageUrl(url: string): string {
  return apiUrl(`/api/img?url=${encodeURIComponent(url)}`)
}

/**
 * Satu pintu masuk URL gambar. Lagu dengan videoId memakai CDN statis YouTube;
 * foto Google diarahkan ke proxy ber-cache; sampul Spotify dan lokal apa adanya.
 */
export function safeArtworkUrl(rawUrl = '', videoId?: string): string {
  if (!rawUrl) return youtubeArtwork(videoId, 'sddefault')
  if (isSpotifyArtwork(rawUrl)) return rawUrl
  if (isLetterAvatarArtwork(rawUrl)) {
    return youtubeArtwork(videoId, 'sddefault')
  }
  if (videoId && VIDEO_ID.test(videoId)) return youtubeArtwork(videoId, 'sddefault') || rawUrl
  if (isGoogleArtwork(rawUrl)) return proxyImageUrl(squareGoogleArtwork(rawUrl))
  return upgradeArtworkSize(rawUrl)
}

const DISCORD_ARTWORK_MAX_LENGTH = 256

/** Buka kembali URL proxy `/api/img?url=...` sampai sumber aslinya. */
function unwrapImageProxy(rawUrl: string): string {
  let current = rawUrl.trim()
  for (let depth = 0; depth < 3; depth += 1) {
    try {
      const parsed = new URL(current, 'http://localhost')
      if (parsed.pathname !== '/api/img') return current
      const nested = parsed.searchParams.get('url')
      if (!nested) return current
      current = nested.trim()
    } catch {
      return current
    }
  }
  return current
}

function isPublicHttpsArtwork(url: string): boolean {
  if (!url.startsWith('https://') || url.length > DISCORD_ARTWORK_MAX_LENGTH) return false
  try {
    const host = new URL(url).hostname.toLowerCase()
    return host !== 'localhost'
      && !host.endsWith('.localhost')
      && host !== '127.0.0.1'
      && !host.startsWith('127.')
      && host !== '::1'
      && host !== '[::1]'
  } catch {
    return false
  }
}

/**
 * URL sampul publik untuk Discord Rich Presence. Proxy lokal dibuka kembali ke
 * sumber aslinya, lalu fallback ke thumbnail YouTube agar tetap `https://`.
 */
export function publicArtworkUrl(rawUrl = '', videoId?: string): string {
  for (const candidate of [unwrapImageProxy(rawUrl), youtubeArtwork(videoId, 'sddefault')]) {
    if (candidate && isPublicHttpsArtwork(candidate)) return candidate
  }
  return ''
}

const GOOGLE_SQUARE_HOSTS = new Set([
  'lh3.googleusercontent.com',
  'yt3.ggpht.com',
  'yt3.googleusercontent.com',
])

/** Paksa sampul Google/YouTube menjadi persegi HD tanpa letterbox/pillarbox. */
export function squareGoogleArtwork(url: string): string {
  if (!GOOGLE_SQUARE_HOSTS.has(hostnameOf(url))) return url
  const cut = url.indexOf('=')
  const base = cut >= 0 ? url.slice(0, cut) : url
  return `${base}=w544-h544-l90-rj`
}

const ITUNES_LOOKUP_TIMEOUT_MS = 2500
const ITUNES_ARTWORK_MAX_LENGTH = 256
const itunesArtworkCache = new Map<string, string>()
const itunesArtworkMissing = new Set<string>()
const itunesArtworkPending = new Map<string, Promise<string>>()

function itunesCacheKey(track: Pick<ApiTrack, 'id' | 'title' | 'artist'>): string {
  return track.id || `${track.artist}::${track.title}`.toLowerCase()
}

/** `artworkUrl100` hanya 100 px; ubah ke 600x600bb supaya tajam di Discord. */
export function highResItunesArtwork(url: string): string {
  return url.replace(/\d+x\d+bb/i, '600x600bb')
}

/**
 * Lookup ringan ke iTunes Search API untuk sampul album persegi. Tidak pernah
 * menyentuh resolver/stream audio. Hasil (termasuk kegagalan) di-cache per lagu
 * agar satu lagu hanya menembak jaringan sekali per sesi.
 */
export function lookupItunesArtwork(
  track: Pick<ApiTrack, 'id' | 'title' | 'artist'>,
  signal?: AbortSignal,
): Promise<string> {
  const key = itunesCacheKey(track)
  const cached = itunesArtworkCache.get(key)
  if (cached) return Promise.resolve(cached)
  if (itunesArtworkMissing.has(key)) return Promise.resolve('')
  const pending = itunesArtworkPending.get(key)
  if (pending) return pending
  if (!track.artist) return Promise.resolve('')

  const request = (async () => {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), ITUNES_LOOKUP_TIMEOUT_MS)
    const onAbort = () => controller.abort()
    signal?.addEventListener('abort', onAbort, { once: true })
    try {
      const params = new URLSearchParams({
        term: `${track.artist} ${track.title}`.trim(),
        entity: 'song',
        limit: '1',
      })
      const response = await fetch(`https://itunes.apple.com/search?${params.toString()}`, {
        signal: controller.signal,
      })
      if (!response.ok) throw new Error(`iTunes ${response.status}`)
      const payload = await response.json() as { results?: Array<{ artworkUrl100?: string }> }
      const result = payload.results?.[0]
      if (!result) {
        // Hasil kosong berarti lagu memang tidak ada di katalog iTunes.
        itunesArtworkMissing.add(key)
        return ''
      }
      const url = highResItunesArtwork(result.artworkUrl100 ?? '').trim()
      if (!url.startsWith('https://') || url.length > ITUNES_ARTWORK_MAX_LENGTH) {
        itunesArtworkMissing.add(key)
        return ''
      }
      itunesArtworkCache.set(key, url)
      return url
    } catch {
      // Timeout, 429, atau gangguan jaringan bukan miss permanen; kunjungan
      // berikutnya boleh mencoba lagi.
      return ''
    } finally {
      clearTimeout(timeout)
      signal?.removeEventListener('abort', onAbort)
      itunesArtworkPending.delete(key)
    }
  })()

  itunesArtworkPending.set(key, request)
  return request
}

export type DiscordArtwork = {
  /** URL yang bisa langsung dikirim tanpa menunggu jaringan. */
  immediate: string
  /** Lookup 1:1 HD yang selesai belakangan; null bila tidak perlu. */
  deferred: Promise<string> | null
}

/**
 * Pilih sampul Discord: Google diubah ke persegi HD, thumbnail YouTube/kosong
 * dicari lewat iTunes sekali, lalu fallback ke URL `https://` asli.
 */
export function discordArtworkFor(
  track: Pick<ApiTrack, 'id' | 'title' | 'artist' | 'coverUrl' | 'thumbnail' | 'videoId'>,
): DiscordArtwork {
  const raw = track.coverUrl || track.thumbnail || ''
  const base = publicArtworkUrl(raw, track.videoId)
  if (base) {
    if (GOOGLE_SQUARE_HOSTS.has(hostnameOf(base))) {
      const square = squareGoogleArtwork(base)
      return { immediate: isPublicHttpsArtwork(square) ? square : base, deferred: null }
    }
    if (!isYtimgArtwork(base)) return { immediate: base, deferred: null }
  }

  const key = itunesCacheKey(track)
  const cached = itunesArtworkCache.get(key)
  if (cached) return { immediate: cached, deferred: null }
  if (itunesArtworkMissing.has(key)) return { immediate: base, deferred: null }
  return { immediate: base, deferred: lookupItunesArtwork(track) }
}

/** Kelas zoom hanya untuk sampul 4:3 dari i.ytimg.com, bukan yang sudah 1:1. */
export function squareCropClass(url: string): string {
  return isYtimgArtwork(url) ? 'scale-[1.35]' : ''
}

/** Rantai gambar: HD → proxy → sd/hq/mqdefault → fallback → kosong. */
export function artworkFallbackChain(rawUrl = '', videoId?: string, fallbackSrc = ''): string[] {
  const chain: string[] = []
  const push = (url: string) => {
    if (url && !chain.includes(url)) chain.push(url)
  }
  const resolvedVideoId = videoId && VIDEO_ID.test(videoId) ? videoId : videoIdFromArtwork(rawUrl)

  if (rawUrl && !isLetterAvatarArtwork(rawUrl)) {
    if (isGoogleArtwork(rawUrl)) {
      const hd = squareGoogleArtwork(rawUrl)
      push(hd)
      push(proxyImageUrl(hd))
    } else {
      push(safeArtworkUrl(rawUrl, videoId))
    }
  }
  push(youtubeArtwork(resolvedVideoId, 'maxresdefault'))
  push(youtubeArtwork(resolvedVideoId, 'sddefault'))
  push(youtubeArtwork(resolvedVideoId, 'hqdefault'))
  push(youtubeArtwork(resolvedVideoId, 'mqdefault'))
  if (fallbackSrc && !isLetterAvatarArtwork(fallbackSrc)) push(safeArtworkUrl(fallbackSrc))
  const fallbackVideoId = videoIdFromArtwork(fallbackSrc)
  push(youtubeArtwork(fallbackVideoId, 'sddefault'))
  push(youtubeArtwork(fallbackVideoId, 'hqdefault'))
  push(youtubeArtwork(fallbackVideoId, 'mqdefault'))
  return chain
}

/**
 * Pilih sampai empat sampul unik untuk kolase playlist. Sampul resmi playlist
 * tidak diulang di dalam kolase agar tiap kotak menampilkan lagu berbeda.
 */
export function playlistCollageCovers(covers: readonly string[], playlistCover = ''): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const raw of covers) {
    const cover = raw.trim()
    if (!cover || cover === playlistCover || seen.has(cover)) continue
    seen.add(cover)
    result.push(cover)
    if (result.length === 4) break
  }
  return result
}

/**
 * Sampul SVG per kategori: gradien warna kategori + piringan/waveform abstrak.
 * Dipakai saat tidak ada sampul lagu asli, bukan avatar huruf.
 */
export function categoryArtworkFallback(color: string): string {
  const base = /^#[0-9a-f]{6}$/i.test(color) ? color : '#1E3264'
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" aria-hidden="true">`
    + `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">`
    + `<stop offset="0" stop-color="${base}"/><stop offset="1" stop-color="#0b0b0f"/>`
    + `</linearGradient></defs>`
    + `<rect width="400" height="400" fill="url(#g)"/>`
    + `<g fill="none" stroke="#ffffff" stroke-opacity="0.2" stroke-width="3">`
    + `<circle cx="200" cy="200" r="118"/><circle cx="200" cy="200" r="88"/><circle cx="200" cy="200" r="58"/>`
    + `</g>`
    + `<circle cx="200" cy="200" r="24" fill="#ffffff" fill-opacity="0.85"/>`
    + `<path d="M112 250c22-30 42-30 64 0s42 30 64 0 42-30 64 0" fill="none" stroke="#25F16B" stroke-opacity="0.9" stroke-width="7" stroke-linecap="round"/>`
    + `</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
