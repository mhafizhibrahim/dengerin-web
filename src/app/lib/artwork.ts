import { apiUrl } from './api'

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/

export type ThumbnailVariant = 'hqdefault' | 'mqdefault'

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

export function proxyImageUrl(url: string): string {
  return apiUrl(`/api/img?url=${encodeURIComponent(url)}`)
}

/**
 * Satu pintu masuk URL gambar. Lagu dengan videoId memakai CDN statis YouTube;
 * foto Google diarahkan ke proxy ber-cache; sampul Spotify dan lokal apa adanya.
 */
export function safeArtworkUrl(rawUrl = '', videoId?: string): string {
  if (!rawUrl) return youtubeArtwork(videoId)
  if (isSpotifyArtwork(rawUrl)) return rawUrl
  if (videoId && VIDEO_ID.test(videoId)) return youtubeArtwork(videoId) || rawUrl
  if (isGoogleArtwork(rawUrl)) return proxyImageUrl(rawUrl)
  return rawUrl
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
  for (const candidate of [unwrapImageProxy(rawUrl), youtubeArtwork(videoId)]) {
    if (candidate && isPublicHttpsArtwork(candidate)) return candidate
  }
  return ''
}

/** Kelas zoom hanya untuk sampul 4:3 dari i.ytimg.com, bukan yang sudah 1:1. */
export function squareCropClass(url: string): string {
  return isYtimgArtwork(url) ? 'scale-[1.35]' : ''
}

/** Rantai gambar: Google langsung → proxy → hqdefault → mqdefault → fallback → kosong. */
export function artworkFallbackChain(rawUrl = '', videoId?: string, fallbackSrc = ''): string[] {
  const chain: string[] = []
  const push = (url: string) => {
    if (url && !chain.includes(url)) chain.push(url)
  }

  if (isGoogleArtwork(rawUrl)) {
    push(rawUrl)
    push(proxyImageUrl(rawUrl))
  } else {
    push(safeArtworkUrl(rawUrl, videoId))
  }
  push(youtubeArtwork(videoId, 'hqdefault'))
  push(youtubeArtwork(videoId, 'mqdefault'))
  push(safeArtworkUrl(fallbackSrc))
  push(youtubeArtwork(videoIdFromArtwork(fallbackSrc), 'hqdefault'))
  push(youtubeArtwork(videoIdFromArtwork(fallbackSrc), 'mqdefault'))
  return chain
}
