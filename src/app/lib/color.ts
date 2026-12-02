import { useEffect, useState } from 'react'
import { safeArtworkUrl } from './artwork'

/** Fallback zaitun gelap untuk lirik saat sampul tidak dapat dibaca. */
export const FALLBACK_LYRIC_COLOR = '#1F2414'

const COLOR_CACHE_KEY = 'soniv-artwork-colors-v2'
const COLOR_CACHE_MAX = 300
let palette: Map<string, string> | null = null
const pendingColors = new Map<string, Promise<string>>()

function colorStore(): Map<string, string> {
  if (!palette) {
    palette = new Map()
    try {
      const raw = window.localStorage.getItem(COLOR_CACHE_KEY)
      const parsed = raw ? JSON.parse(raw) as Record<string, unknown> : null
      if (parsed && typeof parsed === 'object') {
        for (const [url, color] of Object.entries(parsed)) {
          if (typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)) palette.set(url, color)
        }
      }
    } catch {
      // Penyimpanan tidak tersedia; peta memori tetap dipakai.
    }
  }
  return palette
}

function persistColors(): void {
  try {
    const entries = [...colorStore().entries()]
    const trimmed = entries.length > COLOR_CACHE_MAX ? entries.slice(entries.length - COLOR_CACHE_MAX) : entries
    window.localStorage.setItem(COLOR_CACHE_KEY, JSON.stringify(Object.fromEntries(trimmed)))
  } catch {
    // Kuota penuh tidak menggagalkan perhitungan warna di memori.
  }
}

function relativeLuminance(red: number, green: number, blue: number): number {
  const channel = (value: number) => {
    const normalized = value / 255
    return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue)
}

/**
 * Warna ambient sampul dibatasi ke saturasi 32% dan lightness 7–14% agar
 * gradien tetap tenang dan tidak bersaing dengan lirik putih.
 */
function mutedArtworkColor(red: number, green: number, blue: number): string {
  const r = red / 255
  const g = green / 255
  const b = blue / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const light = (max + min) / 2
  const delta = max - min
  let hue = 0
  let saturation = 0
  if (delta > 0) {
    saturation = light > 0.5 ? delta / (2 - max - min) : delta / (max + min)
    if (max === r) hue = ((g - b) / delta) % 6
    else if (max === g) hue = (b - r) / delta + 2
    else hue = (r - g) / delta + 4
    hue *= 60
    if (hue < 0) hue += 360
  }
  const cappedSaturation = Math.min(saturation, 0.32)
  const cappedLight = Math.min(0.14, Math.max(0.07, light * 0.28))
  const chroma = (1 - Math.abs(2 * cappedLight - 1)) * cappedSaturation
  const second = chroma * (1 - Math.abs(((hue / 60) % 2) - 1))
  const match = cappedLight - chroma / 2
  let channels: [number, number, number]
  if (hue < 60) channels = [chroma, second, 0]
  else if (hue < 120) channels = [second, chroma, 0]
  else if (hue < 180) channels = [0, chroma, second]
  else if (hue < 240) channels = [0, second, chroma]
  else if (hue < 300) channels = [second, 0, chroma]
  else channels = [chroma, 0, second]
  const toHex = (value: number) =>
    Math.max(0, Math.min(255, Math.round((value + match) * 255)))
      .toString(16)
      .padStart(2, '0')
  return `#${channels.map(toHex).join('')}`
}

/** Turunkan kecerahan residu agar teks putih tetap aman di atas gradien. */
function readableColor(red: number, green: number, blue: number): string {
  let factor = 1
  while (relativeLuminance(red * factor, green * factor, blue * factor) > 0.14 && factor > 0.2) {
    factor -= 0.05
  }
  const muted = mutedArtworkColor(
    Math.round(red * factor),
    Math.round(green * factor),
    Math.round(blue * factor),
  )
  return muted
}

/**
 * Sampel warna sekali per URL gambar. URL Google sudah lewat `/api/img` yang
 * mengirim `Access-Control-Allow-Origin: *`, sehingga canvas tidak tercemar.
 */
export function extractDominantColor(src: string): Promise<string> {
  const resolved = safeArtworkUrl(src)
  if (!resolved) return Promise.resolve(FALLBACK_LYRIC_COLOR)
  const cached = colorStore().get(resolved)
  if (cached) return Promise.resolve(cached)
  const pending = pendingColors.get(resolved)
  if (pending) return pending

  const task = new Promise<string>((resolve) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.decoding = 'async'
    image.referrerPolicy = 'no-referrer'
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = 1
        canvas.height = 1
        const context = canvas.getContext('2d', { willReadFrequently: true })
        if (!context) throw new Error('Canvas tidak tersedia')
        context.drawImage(image, 0, 0, 1, 1)
        const [red, green, blue] = context.getImageData(0, 0, 1, 1).data
        const color = readableColor(red, green, blue)
        colorStore().set(resolved, color)
        persistColors()
        resolve(color)
      } catch {
        resolve(FALLBACK_LYRIC_COLOR)
      }
    }
    image.onerror = () => resolve(FALLBACK_LYRIC_COLOR)
    image.src = resolved
  }).finally(() => pendingColors.delete(resolved))

  pendingColors.set(resolved, task)
  return task
}

/** Warna dominan sampul aktif; mengikuti sampul statis/proxy yang sama dipakai UI. */
export function useArtworkColor(src?: string, videoId?: string): string {
  const resolved = safeArtworkUrl(src ?? '', videoId)
  const [color, setColor] = useState(() => colorStore().get(resolved) ?? FALLBACK_LYRIC_COLOR)

  useEffect(() => {
    if (!resolved) {
      setColor(FALLBACK_LYRIC_COLOR)
      return
    }
    const cached = colorStore().get(resolved)
    if (cached) {
      setColor(cached)
      return
    }
    let active = true
    setColor(FALLBACK_LYRIC_COLOR)
    void extractDominantColor(resolved).then((value) => {
      if (active) setColor(value)
    })
    return () => { active = false }
  }, [resolved])

  return color
}
