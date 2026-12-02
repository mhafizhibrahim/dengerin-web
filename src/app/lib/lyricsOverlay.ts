import { useCallback, useEffect, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import type { LyricMotion } from '../../../shared/types'

export type LyricsOverlayFontSize = 'sm' | 'md' | 'lg' | 'xl'

export type LyricsOverlayCommand = 'toggle' | 'next' | 'previous' | 'toggle-lock' | 'close'

export type LyricsOverlaySettings = {
  color: string
  bgOpacity: number
  fontSize: LyricsOverlayFontSize
  showTrackInfo: boolean
  locked: boolean
}

export type LyricsOverlayState = LyricsOverlaySettings & {
  hasTrack: boolean
  hasLyrics: boolean
  hasTiming: boolean
  title: string
  artist: string
  coverUrl: string
  videoId: string
  isPlaying: boolean
  isLoading: boolean
  activeText: string
  nextText: string
  motion: LyricMotion
  progress: number
  lineDuration: number
}

export const LYRICS_OVERLAY_COLORS = ['#25F16B', '#FFFFFF', '#38BDF8', '#F472B6', '#FACC15'] as const

export const LYRICS_OVERLAY_STORAGE_KEY = 'soniv:lyrics-overlay-settings'

export const LYRICS_OVERLAY_FONT_SIZES: Record<LyricsOverlayFontSize, { label: string; px: number }> = {
  sm: { label: 'S', px: 18 },
  md: { label: 'M', px: 23 },
  lg: { label: 'L', px: 29 },
  xl: { label: 'XL', px: 36 },
}

export const DEFAULT_LYRICS_OVERLAY_SETTINGS: LyricsOverlaySettings = {
  color: '#25F16B',
  bgOpacity: 35,
  fontSize: 'md',
  showTrackInfo: false,
  locked: false,
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i

type TauriWindowInternals = {
  __TAURI_INTERNALS__?: {
    metadata?: { currentWindow?: { label?: string } }
  }
}

/** Deteksi jendela overlay dari label Tauri, bukan hanya dari URL. */
export function isLyricsOverlayWindow(): boolean {
  if (typeof window === 'undefined') return false
  const label = (window as unknown as TauriWindowInternals).__TAURI_INTERNALS__?.metadata
    ?.currentWindow?.label
  return label === 'lyrics-overlay'
}

function normalizeColor(value: unknown, fallback: string): string {
  return typeof value === 'string' && HEX_COLOR.test(value) ? value : fallback
}

export function normalizeLyricsOverlaySettings(value: unknown): LyricsOverlaySettings {
  const source = value && typeof value === 'object' ? (value as Partial<LyricsOverlaySettings>) : {}
  const opacity = Number(source.bgOpacity)
  const fontSize = source.fontSize
  return {
    color: normalizeColor(source.color, DEFAULT_LYRICS_OVERLAY_SETTINGS.color),
    bgOpacity: Number.isFinite(opacity)
      ? Math.min(90, Math.max(0, Math.round(opacity)))
      : DEFAULT_LYRICS_OVERLAY_SETTINGS.bgOpacity,
    fontSize:
      fontSize && fontSize in LYRICS_OVERLAY_FONT_SIZES
        ? fontSize
        : DEFAULT_LYRICS_OVERLAY_SETTINGS.fontSize,
    showTrackInfo: Boolean(source.showTrackInfo),
    locked: Boolean(source.locked),
  }
}

export function loadLyricsOverlaySettings(): LyricsOverlaySettings {
  if (typeof window === 'undefined') return DEFAULT_LYRICS_OVERLAY_SETTINGS
  try {
    const raw = window.localStorage.getItem(LYRICS_OVERLAY_STORAGE_KEY)
    return raw ? normalizeLyricsOverlaySettings(JSON.parse(raw)) : DEFAULT_LYRICS_OVERLAY_SETTINGS
  } catch {
    return DEFAULT_LYRICS_OVERLAY_SETTINGS
  }
}

export function saveLyricsOverlaySettings(settings: LyricsOverlaySettings): LyricsOverlaySettings {
  const normalized = normalizeLyricsOverlaySettings(settings)
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LYRICS_OVERLAY_STORAGE_KEY, JSON.stringify(normalized))
    } catch {
      // Penyimpanan penuh tidak boleh menghentikan pemutaran.
    }
    window.dispatchEvent(
      new CustomEvent<LyricsOverlaySettings>('soniv:lyrics-overlay:prefs', { detail: normalized }),
    )
  }
  return normalized
}

/** Preferensi overlay dibagi ke seluruh jendela lewat localStorage dan event lokal. */
export function useLyricsOverlaySettings() {
  const [settings, setSettings] = useState<LyricsOverlaySettings>(() => loadLyricsOverlaySettings())

  useEffect(() => {
    const onChange = (event: Event) => {
      const detail = (event as CustomEvent<LyricsOverlaySettings>).detail
      setSettings(detail ? normalizeLyricsOverlaySettings(detail) : loadLyricsOverlaySettings())
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key === LYRICS_OVERLAY_STORAGE_KEY) setSettings(loadLyricsOverlaySettings())
    }
    window.addEventListener('soniv:lyrics-overlay:prefs', onChange)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('soniv:lyrics-overlay:prefs', onChange)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const update = useCallback((patch: Partial<LyricsOverlaySettings>) => {
    const next = saveLyricsOverlaySettings({ ...loadLyricsOverlaySettings(), ...patch })
    setSettings(next)
  }, [])

  return { settings, update }
}

const OVERLAY_PRESENCE_EVENT = 'soniv:lyrics-overlay:presence'
let lyricsOverlayOpen = false

/** Status jendela overlay dibagikan ke komponen yang butuh indikator aktif. */
export function setLyricsOverlayOpen(open: boolean): void {
  if (lyricsOverlayOpen === open) return
  lyricsOverlayOpen = open
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<boolean>(OVERLAY_PRESENCE_EVENT, { detail: open }))
  }
}

export function useLyricsOverlayOpen(): boolean {
  const [open, setOpen] = useState(lyricsOverlayOpen)

  useEffect(() => {
    const onChange = (event: Event) => {
      const detail = (event as CustomEvent<boolean>).detail
      setOpen(typeof detail === 'boolean' ? detail : lyricsOverlayOpen)
    }
    window.addEventListener(OVERLAY_PRESENCE_EVENT, onChange)
    return () => window.removeEventListener(OVERLAY_PRESENCE_EVENT, onChange)
  }, [])

  return open
}

export function toggleLyricsOverlay(): Promise<boolean> {
  return invoke<boolean>('toggle_lyrics_overlay').then((open) => {
    setLyricsOverlayOpen(open)
    return open
  })
}

export function setLyricsOverlayClickthrough(ignore: boolean): Promise<void> {
  return invoke('set_lyrics_overlay_clickthrough', { ignore })
}

export function updateLyricsOverlayState(payload: LyricsOverlayState): Promise<void> {
  return invoke('update_lyrics_overlay_state', { payload })
}
