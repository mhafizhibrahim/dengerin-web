import { useCallback, useEffect, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'

export type LyricsOverlayFontSize = 'sm' | 'md' | 'lg' | 'xl'
export type LyricsOverlayTemplate = 'clean' | 'frosted' | 'pill' | 'neon' | 'editorial' | 'cinema'
export type LyricsOverlayFontFamily = 'sans' | 'serif' | 'mono'
export type LyricsOverlayAlign = 'left' | 'center'
export type LyricsOverlayBlur = 'off' | 'soft' | 'strong'
export type LyricsOverlayRadius = 'sharp' | 'medium' | 'round'

export type LyricsOverlayCommand = 'toggle' | 'next' | 'previous' | 'toggle-lock' | 'close'

export type LyricsOverlaySettings = {
  template: LyricsOverlayTemplate
  color: string
  nextColor: string
  nextColorAuto: boolean
  fontFamily: LyricsOverlayFontFamily
  fontSize: LyricsOverlayFontSize
  align: LyricsOverlayAlign
  bgOpacity: number
  blur: LyricsOverlayBlur
  radius: LyricsOverlayRadius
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
}

type TemplatePreset = Pick<
  LyricsOverlaySettings,
  'color' | 'nextColorAuto' | 'fontFamily' | 'fontSize' | 'align' | 'bgOpacity' | 'blur' | 'radius'
>

export type LyricsOverlayTemplateOption = {
  id: LyricsOverlayTemplate
  label: string
  hint: string
  preset: TemplatePreset
}

export const LYRICS_OVERLAY_COLORS = ['#25F16B', '#FFFFFF', '#38BDF8', '#F472B6', '#FACC15'] as const

export const LYRICS_OVERLAY_STORAGE_KEY = 'soniv:lyrics-overlay-settings'

export const LYRICS_OVERLAY_FONT_SIZES: Record<LyricsOverlayFontSize, { label: string; px: number }> = {
  sm: { label: 'S', px: 18 },
  md: { label: 'M', px: 23 },
  lg: { label: 'L', px: 29 },
  xl: { label: 'XL', px: 36 },
}

export const LYRICS_OVERLAY_FONT_FAMILIES: Record<LyricsOverlayFontFamily, { label: string; stack: string }> = {
  sans: { label: 'Sans Modern', stack: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif" },
  serif: { label: 'Serif Estetik', stack: "Georgia, 'Playfair Display', 'Times New Roman', serif" },
  mono: { label: 'Mono Minimalis', stack: "'JetBrains Mono', 'SFMono-Regular', ui-monospace, monospace" },
}

export const LYRICS_OVERLAY_TEMPLATES: LyricsOverlayTemplateOption[] = [
  {
    id: 'clean',
    label: 'Minimal Clean',
    hint: 'Transparan, teks putih, fokus penuh.',
    preset: {
      color: '#FFFFFF',
      nextColorAuto: true,
      fontFamily: 'sans',
      fontSize: 'md',
      align: 'center',
      bgOpacity: 0,
      blur: 'off',
      radius: 'medium',
    },
  },
  {
    id: 'frosted',
    label: 'Frosted Glass',
    hint: 'Kaca buram lembut dengan sudut membulat.',
    preset: {
      color: '#FFFFFF',
      nextColorAuto: true,
      fontFamily: 'sans',
      fontSize: 'md',
      align: 'center',
      bgOpacity: 48,
      blur: 'strong',
      radius: 'round',
    },
  },
  {
    id: 'pill',
    label: 'Dark Pill',
    hint: 'Kapsul gelap dengan aksen hijau soniv.',
    preset: {
      color: '#FFFFFF',
      nextColorAuto: true,
      fontFamily: 'sans',
      fontSize: 'md',
      align: 'center',
      bgOpacity: 84,
      blur: 'soft',
      radius: 'round',
    },
  },
  {
    id: 'neon',
    label: 'Neon Glow',
    hint: 'Pendar futuristik yang mengikuti warna aksen.',
    preset: {
      color: '#25F16B',
      nextColorAuto: true,
      fontFamily: 'sans',
      fontSize: 'md',
      align: 'center',
      bgOpacity: 14,
      blur: 'off',
      radius: 'medium',
    },
  },
  {
    id: 'editorial',
    label: 'Editorial Serif',
    hint: 'Serif hangat, rata kiri, seperti majalah.',
    preset: {
      color: '#F5E9D7',
      nextColorAuto: true,
      fontFamily: 'serif',
      fontSize: 'md',
      align: 'left',
      bgOpacity: 72,
      blur: 'soft',
      radius: 'sharp',
    },
  },
  {
    id: 'cinema',
    label: 'Cinema Subtitle',
    hint: 'Subtitle film dengan bayangan tegas.',
    preset: {
      color: '#FFFFFF',
      nextColorAuto: true,
      fontFamily: 'sans',
      fontSize: 'md',
      align: 'center',
      bgOpacity: 18,
      blur: 'soft',
      radius: 'sharp',
    },
  },
]

export const DEFAULT_LYRICS_OVERLAY_SETTINGS: LyricsOverlaySettings = {
  template: 'clean',
  color: '#FFFFFF',
  nextColor: '#A7A7A7',
  nextColorAuto: true,
  fontFamily: 'sans',
  fontSize: 'md',
  align: 'center',
  bgOpacity: 0,
  blur: 'off',
  radius: 'medium',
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

function normalizeTemplate(value: unknown): LyricsOverlayTemplate {
  return LYRICS_OVERLAY_TEMPLATES.some((template) => template.id === value)
    ? (value as LyricsOverlayTemplate)
    : DEFAULT_LYRICS_OVERLAY_SETTINGS.template
}

function normalizeOption<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback
}

export function normalizeLyricsOverlaySettings(value: unknown): LyricsOverlaySettings {
  const source = value && typeof value === 'object' ? (value as Partial<LyricsOverlaySettings>) : {}
  const opacity = Number(source.bgOpacity)
  return {
    template: normalizeTemplate(source.template),
    color: normalizeColor(source.color, DEFAULT_LYRICS_OVERLAY_SETTINGS.color),
    nextColor: normalizeColor(source.nextColor, DEFAULT_LYRICS_OVERLAY_SETTINGS.nextColor),
    nextColorAuto: source.nextColorAuto === undefined
      ? DEFAULT_LYRICS_OVERLAY_SETTINGS.nextColorAuto
      : Boolean(source.nextColorAuto),
    fontFamily: normalizeOption(
      source.fontFamily,
      ['sans', 'serif', 'mono'] as const,
      DEFAULT_LYRICS_OVERLAY_SETTINGS.fontFamily,
    ),
    fontSize: normalizeOption(
      source.fontSize,
      ['sm', 'md', 'lg', 'xl'] as const,
      DEFAULT_LYRICS_OVERLAY_SETTINGS.fontSize,
    ),
    align: normalizeOption(
      source.align,
      ['left', 'center'] as const,
      DEFAULT_LYRICS_OVERLAY_SETTINGS.align,
    ),
    bgOpacity: Number.isFinite(opacity)
      ? Math.min(90, Math.max(0, Math.round(opacity)))
      : DEFAULT_LYRICS_OVERLAY_SETTINGS.bgOpacity,
    blur: normalizeOption(
      source.blur,
      ['off', 'soft', 'strong'] as const,
      DEFAULT_LYRICS_OVERLAY_SETTINGS.blur,
    ),
    radius: normalizeOption(
      source.radius,
      ['sharp', 'medium', 'round'] as const,
      DEFAULT_LYRICS_OVERLAY_SETTINGS.radius,
    ),
    showTrackInfo: Boolean(source.showTrackInfo),
    locked: Boolean(source.locked),
  }
}

/** Terapkan paket gaya bawaan sebuah template tanpa mengubah preferensi lain. */
export function applyLyricsOverlayTemplate(
  settings: LyricsOverlaySettings,
  template: LyricsOverlayTemplate,
): LyricsOverlaySettings {
  const option = LYRICS_OVERLAY_TEMPLATES.find((item) => item.id === template)
  if (!option) return { ...settings, template }
  return { ...settings, ...option.preset, template: option.id }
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
