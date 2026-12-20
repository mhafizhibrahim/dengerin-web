import { parseLyrics, type LyricResult } from './lyrics'

const CUSTOM_LYRICS_KEY = 'soniv.custom-lyrics.v1'

function keyFor(trackId: string): string {
  return `${CUSTOM_LYRICS_KEY}.${encodeURIComponent(trackId)}`
}

/** Lirik manual selalu menang atas sumber otomatis untuk lagu yang bersangkutan. */
export function readCustomLyrics(trackId: string): string {
  if (!trackId || typeof window === 'undefined') return ''
  try {
    return window.localStorage.getItem(keyFor(trackId)) ?? ''
  } catch {
    return ''
  }
}

export function writeCustomLyrics(trackId: string, text: string): void {
  if (!trackId || typeof window === 'undefined') return
  const key = keyFor(trackId)
  try {
    if (!text.trim()) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, text)
  } catch {
    // localStorage tidak tersedia: lirik manual tetap dipakai selama sesi ini.
  }
}

export function removeCustomLyrics(trackId: string): void {
  if (!trackId || typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(keyFor(trackId))
  } catch {
    // Abaikan kegagalan penyimpanan privat.
  }
}

/** Terima LRC maupun teks polos dari input user. */
export function customLyricResult(text: string): LyricResult {
  return parseLyrics(text, text)
}
