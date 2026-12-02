import { useEffect, useState, type CSSProperties } from 'react'
import type { ApiTrack } from '../../../shared/types'
import { safeArtworkUrl } from '../lib/artwork'

/**
 * Palet adaptif dari sampul aktif. Hasil disimpan di memori saja agar tidak
 * menambah beban localStorage; bila sampel gagal, warna diturunkan dari hash
 * identitas lagu sehingga tiap lagu tetap punya karakter sendiri.
 */

export type ArtworkTheme = {
  accent: string
  glow1: string
  glow2: string
}

const CACHE_MAX = 120
const cache = new Map<string, ArtworkTheme>()
const pending = new Map<string, Promise<ArtworkTheme>>()

const FALLBACK_THEME: ArtworkTheme = {
  accent: 'hsl(150 30% 11%)',
  glow1: 'hsl(150 30% 13% / 0.55)',
  glow2: 'hsl(198 28% 12% / 0.42)',
}

function hashSeed(seed: string): number {
  let hash = 0
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) % 360
  }
  return hash
}

function themeFromHue(hue: number, saturation = 30, lightness = 11): ArtworkTheme {
  const second = (hue + 48) % 360
  const cappedSaturation = Math.min(32, saturation)
  const cappedLightness = Math.min(14, Math.max(7, lightness))
  return {
    accent: `hsl(${hue} ${cappedSaturation}% ${cappedLightness}%)`,
    glow1: `hsl(${hue} ${Math.min(32, cappedSaturation + 2)}% ${Math.min(14, cappedLightness + 2)}% / 0.55)`,
    glow2: `hsl(${second} ${Math.min(32, cappedSaturation)}% ${Math.min(14, cappedLightness + 1)}% / 0.42)`,
  }
}

function fallbackFor(seed: string): ArtworkTheme {
  if (!seed) return FALLBACK_THEME
  return themeFromHue(hashSeed(seed))
}

function remember(key: string, theme: ArtworkTheme): ArtworkTheme {
  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value
    if (oldest !== undefined) cache.delete(oldest)
  }
  cache.set(key, theme)
  return theme
}

function rgbToHsl(red: number, green: number, blue: number): { hue: number; saturation: number; lightness: number } {
  const r = red / 255
  const g = green / 255
  const b = blue / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const lightness = (max + min) / 2
  if (max === min) return { hue: 0, saturation: 0, lightness }
  const delta = max - min
  const saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min)
  let hue = 0
  if (max === r) hue = ((g - b) / delta) % 6
  else if (max === g) hue = (b - r) / delta + 2
  else hue = (r - g) / delta + 4
  hue = Math.round(hue * 60)
  if (hue < 0) hue += 360
  return { hue, saturation, lightness }
}

function sampleTheme(src: string): Promise<ArtworkTheme> {
  return new Promise<ArtworkTheme>((resolve) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.decoding = 'async'
    image.referrerPolicy = 'no-referrer'
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = 32
        canvas.height = 32
        const context = canvas.getContext('2d', { willReadFrequently: true })
        if (!context) throw new Error('Canvas tidak tersedia')
        context.drawImage(image, 0, 0, 32, 32)
        const data = context.getImageData(0, 0, 32, 32).data
        const buckets = new Map<number, { weight: number; red: number; green: number; blue: number }>()

        for (let index = 0; index < data.length; index += 4) {
          const alpha = data[index + 3]
          if (alpha < 160) continue
          const red = data[index]
          const green = data[index + 1]
          const blue = data[index + 2]
          const { hue, saturation, lightness } = rgbToHsl(red, green, blue)
          if (lightness < 0.12 || lightness > 0.92) continue
          const bucket = Math.round(hue / 30) * 30 % 360
          const weight = (0.25 + saturation) * (1 - Math.abs(lightness - 0.55))
          const entry = buckets.get(bucket) ?? { weight: 0, red: 0, green: 0, blue: 0 }
          entry.weight += weight
          entry.red += red * weight
          entry.green += green * weight
          entry.blue += blue * weight
          buckets.set(bucket, entry)
        }

        let best: { weight: number; red: number; green: number; blue: number } | null = null
        for (const entry of buckets.values()) {
          if (!best || entry.weight > best.weight) best = entry
        }
        if (!best || best.weight <= 0) {
          resolve(FALLBACK_THEME)
          return
        }
        const { hue } = rgbToHsl(
          best.red / best.weight,
          best.green / best.weight,
          best.blue / best.weight,
        )
        resolve(themeFromHue(hue, 30, 11))
      } catch {
        resolve(FALLBACK_THEME)
      }
    }
    image.onerror = () => resolve(FALLBACK_THEME)
    image.src = src
  })
}

function loadTheme(key: string, src: string): Promise<ArtworkTheme> {
  const cached = cache.get(key)
  if (cached) return Promise.resolve(cached)
  const running = pending.get(key)
  if (running) return running
  const task = sampleTheme(src)
    .then((theme) => remember(key, theme))
    .finally(() => pending.delete(key))
  pending.set(key, task)
  return task
}

function keyOf(track: Pick<ApiTrack, 'coverUrl' | 'thumbnail' | 'videoId' | 'id'> | null): string {
  if (!track) return ''
  return track.coverUrl || track.thumbnail || track.id || track.videoId || ''
}

/** Variabel CSS siap pakai untuk mesh gradient dan bloom lirik. */
export function useArtworkTheme(
  track: Pick<ApiTrack, 'coverUrl' | 'thumbnail' | 'videoId' | 'id'> | null,
): CSSProperties {
  const key = keyOf(track)
  const [theme, setTheme] = useState<ArtworkTheme>(() => cache.get(key) ?? fallbackFor(key))

  useEffect(() => {
    if (!key) {
      setTheme(FALLBACK_THEME)
      return
    }
    const cached = cache.get(key)
    if (cached) {
      setTheme(cached)
      return
    }
    let active = true
    setTheme(fallbackFor(key))
    const src = safeArtworkUrl(
      track?.coverUrl || track?.thumbnail || '',
      track?.videoId,
    )
    if (!src) {
      setTheme(fallbackFor(key))
      return
    }
    void loadTheme(key, src).then((value) => {
      if (active) setTheme(value)
    })
    return () => {
      active = false
    }
  }, [key, track?.coverUrl, track?.thumbnail, track?.videoId])

  return {
    '--soniv-accent': theme.accent,
    '--soniv-glow-1': theme.glow1,
    '--soniv-glow-2': theme.glow2,
  } as CSSProperties
}
