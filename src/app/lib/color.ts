import { useEffect, useState } from 'react'
import { safeArtworkUrl } from './artwork'

/** Fallback hangat/zaiton untuk lirik saat sampul tidak dapat dibaca. */
export const FALLBACK_LYRIC_COLOR = '#3D4508'

const COLOR_CACHE_KEY = 'dengerin-artwork-colors-v1'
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

/** Gelapkan otomatis sampai teks putih tetap memiliki kontras yang aman. */
function readableColor(red: number, green: number, blue: number): string {
  let factor = 1
  while (relativeLuminance(red * factor, green * factor, blue * factor) > 0.14 && factor > 0.2) {
    factor -= 0.05
  }
  const clamp = (value: number) => Math.max(0, Math.min(255, Math.round(value * factor)))
  return `#${[red, green, blue].map((value) => clamp(value).toString(16).padStart(2, '0')).join('')}`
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
