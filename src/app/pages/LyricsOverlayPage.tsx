import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { emitTo, listen } from '@tauri-apps/api/event'
import {
  loadLyricsOverlaySettings,
  LYRICS_OVERLAY_FONT_FAMILIES,
  LYRICS_OVERLAY_FONT_SIZES,
  setLyricsOverlayClickthrough,
  type LyricsOverlayCommand,
  type LyricsOverlayState,
  type LyricsOverlayTemplate,
} from '../lib/lyricsOverlay'
import {
  CloseIcon,
  LockIcon,
  NextIcon,
  PauseIcon,
  PlayIcon,
  PrevIcon,
  SpinnerIcon,
  UnlockIcon,
} from '../components/AppIcons'

const TEMPLATE_SURFACE: Record<LyricsOverlayTemplate, { rgb: string; shadow: string }> = {
  clean: { rgb: '8, 10, 9', shadow: '0 1px 3px rgba(0,0,0,0.72), 0 4px 20px rgba(0,0,0,0.55)' },
  frosted: { rgb: '28, 32, 30', shadow: '0 1px 2px rgba(0,0,0,0.5), 0 8px 28px rgba(0,0,0,0.4)' },
  pill: { rgb: '18, 18, 18', shadow: '0 1px 2px rgba(0,0,0,0.45), 0 4px 16px rgba(0,0,0,0.35)' },
  neon: { rgb: '8, 8, 10', shadow: '0 2px 12px rgba(0,0,0,0.6)' },
  editorial: { rgb: '36, 28, 21', shadow: '0 1px 2px rgba(0,0,0,0.4), 0 10px 30px rgba(0,0,0,0.45)' },
  cinema: { rgb: '0, 0, 0', shadow: '0 2px 4px rgba(0,0,0,0.95), 0 0 16px rgba(0,0,0,0.9)' },
}

const BLUR_PX = { off: 0, soft: 10, strong: 22 } as const
const RADIUS_CLASS = { sharp: 'rounded-none', medium: 'rounded-2xl', round: 'rounded-[28px]' } as const

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return null
  return {
    r: Number.parseInt(hex.slice(1, 3), 16),
    g: Number.parseInt(hex.slice(3, 5), 16),
    b: Number.parseInt(hex.slice(5, 7), 16),
  }
}

function withAlpha(hex: string, alpha: number): string {
  const rgb = hexToRgb(hex)
  if (!rgb) return `rgba(255, 255, 255, ${alpha})`
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`
}

function OverlayButton({
  label,
  onClick,
  active = false,
  children,
}: {
  label: string
  onClick: () => void
  active?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors duration-200 ${
        active
          ? 'bg-white text-black hover:bg-white/90'
          : 'text-white/70 hover:bg-white/10 hover:text-white'
      }`}
    >
      {children}
    </button>
  )
}

/**
 * Jendela lirik transparan tanpa panel kustomisasi. Seluruh preferensi
 * dikirim dari jendela utama agar tampilan overlay tetap bersih.
 */
export default function LyricsOverlayPage() {
  const [state, setState] = useState<LyricsOverlayState>(() => ({
    hasTrack: false,
    hasLyrics: false,
    hasTiming: false,
    title: '',
    artist: '',
    coverUrl: '',
    videoId: '',
    isPlaying: false,
    isLoading: false,
    activeText: '',
    nextText: '',
    ...loadLyricsOverlaySettings(),
  }))

  useEffect(() => {
    if (window.location.pathname !== '/lyrics-overlay') {
      window.history.replaceState(null, '', '/lyrics-overlay')
    }
    const html = document.documentElement
    const body = document.body
    const previous = {
      htmlBackground: html.style.background,
      bodyBackground: body.style.background,
      bodyOverflow: body.style.overflow,
    }
    html.style.background = 'transparent'
    body.style.background = 'transparent'
    body.style.overflow = 'hidden'
    return () => {
      html.style.background = previous.htmlBackground
      body.style.background = previous.bodyBackground
      body.style.overflow = previous.bodyOverflow
    }
  }, [])

  useEffect(() => {
    let active = true
    let unlisten: (() => void) | undefined

    const setup = async () => {
      unlisten = await listen<LyricsOverlayState>('lyrics-overlay-state', (event) => {
        if (!active) return
        setState((previous) => ({ ...previous, ...event.payload }))
      })
      if (!active) {
        unlisten()
        return
      }
      try {
        const snapshot = await invoke<LyricsOverlayState | null>('get_lyrics_overlay_state')
        if (active && snapshot) {
          setState((previous) => ({ ...previous, ...snapshot }))
        }
      } catch {
        // Snapshot belum tersedia; event berikutnya tetap mengisi state.
      }
      if (active) void emitTo('main', 'soniv:lyrics-overlay:ready').catch(() => {})
    }

    void setup().catch(() => {})

    return () => {
      active = false
      unlisten?.()
    }
  }, [])

  useEffect(() => {
    void setLyricsOverlayClickthrough(state.locked).catch(() => {})
  }, [state.locked])

  const sendCommand = (command: LyricsOverlayCommand) => {
    void emitTo('main', 'soniv:lyrics-overlay:command', command).catch(() => {})
  }

  const font = LYRICS_OVERLAY_FONT_SIZES[state.fontSize] ?? LYRICS_OVERLAY_FONT_SIZES.md
  const typeface = LYRICS_OVERLAY_FONT_FAMILIES[state.fontFamily] ?? LYRICS_OVERLAY_FONT_FAMILIES.sans
  const hasFallback = !state.hasTrack || !state.hasLyrics
  const activePx = hasFallback ? 15 : font.px
  const nextPx = Math.max(13, Math.round(activePx * 0.6))
  const bgAlpha = Math.max(state.bgOpacity / 100, hasFallback ? 0.55 : 0)
  const surface = TEMPLATE_SURFACE[state.template] ?? TEMPLATE_SURFACE.clean
  const radiusClass = RADIUS_CLASS[state.radius] ?? RADIUS_CLASS.medium
  const blurPx = BLUR_PX[state.blur] ?? 0
  const accent = state.template === 'neon' ? state.color : '#25F16B'
  const nextColor = state.nextColorAuto
    ? withAlpha(state.color, 0.62)
    : state.nextColor
  const activeText = !state.hasTrack
    ? 'soniv • Putar lagu untuk menampilkan lirik'
    : state.hasLyrics
      ? state.activeText || '...'
      : state.title || 'Menunggu lirik...'
  const nextText = !state.hasTrack
    ? ''
    : state.hasLyrics
      ? state.nextText
      : state.title
        ? 'Menunggu lirik...'
        : ''

  const cardStyle: CSSProperties = {
    backgroundColor: `rgba(${surface.rgb}, ${bgAlpha})`,
    backdropFilter: blurPx ? `blur(${blurPx}px)` : undefined,
    WebkitBackdropFilter: blurPx ? `blur(${blurPx}px)` : undefined,
    boxShadow: bgAlpha > 0.04
      ? `inset 0 1px 0 rgba(255,255,255,0.07), 0 20px 55px rgba(0,0,0,0.38)`
      : 'none',
  }

  return (
    <div
      className="group relative flex h-screen w-screen select-none overflow-hidden p-3"
      style={{ background: 'transparent' }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <div
        data-tauri-drag-region
        className={`relative flex min-h-0 w-full flex-col overflow-hidden ${radiusClass}`}
        style={cardStyle}
      >
        {state.showTrackInfo && state.hasTrack && (
          <div data-tauri-drag-region className="flex shrink-0 items-center gap-2 px-4 pt-3">
            {state.coverUrl ? (
              <img
                src={state.coverUrl}
                alt=""
                className="h-7 w-7 rounded-md object-cover"
                draggable={false}
              />
            ) : (
              <span className="h-7 w-7 rounded-md bg-white/10" />
            )}
            <span className="min-w-0 flex-1 truncate text-[11px] font-semibold text-white/90">
              {state.title}
            </span>
            <span className="max-w-[45%] truncate text-[10px] text-white/55">{state.artist}</span>
          </div>
        )}

        <div
          data-tauri-drag-region
          className="flex min-h-0 flex-1 flex-col justify-center px-6 py-4"
          style={{ alignItems: state.align === 'center' ? 'center' : 'flex-start' }}
        >
          {(state.template === 'pill' || state.template === 'neon') && (
            <span
              aria-hidden="true"
              className="mb-2 inline-block h-1 w-8 rounded-full"
              style={{ backgroundColor: accent, boxShadow: `0 0 14px ${withAlpha(accent, 0.65)}` }}
            />
          )}
          <p
            key={activeText}
            className="soniv-lyric-enter line-clamp-2 w-full font-extrabold"
            style={{
              color: state.color,
              fontFamily: typeface.stack,
              fontSize: activePx,
              lineHeight: 1.3,
              letterSpacing: '-0.02em',
              textAlign: state.align,
              textShadow: surface.shadow,
            }}
          >
            {activeText}
          </p>
          {nextText && (
            <p
              className="mt-1.5 line-clamp-1 w-full font-semibold"
              style={{
                color: nextColor,
                fontFamily: typeface.stack,
                fontSize: nextPx,
                lineHeight: 1.35,
                letterSpacing: '-0.01em',
                textAlign: state.align,
                textShadow: surface.shadow,
              }}
            >
              {nextText}
            </p>
          )}
        </div>

        <div className="absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-black/80 px-3 py-2 opacity-0 backdrop-blur-sm transition-opacity duration-200 group-hover:opacity-100">
          {state.coverUrl ? (
            <img
              src={state.coverUrl}
              alt=""
              className="h-8 w-8 shrink-0 rounded-md object-cover"
              draggable={false}
            />
          ) : (
            <span className="h-8 w-8 shrink-0 rounded-md bg-white/10" />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-bold text-white">
              {state.title || 'Belum ada lagu'}
            </p>
            <p className="truncate text-[10px] text-white/55">
              {state.artist || 'Pilih lagu untuk mulai mendengar'}
            </p>
          </div>
          <OverlayButton label="Lagu sebelumnya" onClick={() => sendCommand('previous')}>
            <PrevIcon className="kinetic-icon kinetic-skip-back h-4 w-4" />
          </OverlayButton>
          <OverlayButton
            label={state.isPlaying ? 'Jeda' : 'Putar'}
            onClick={() => sendCommand('toggle')}
            active
          >
            {state.isLoading ? (
              <SpinnerIcon className="h-4 w-4 animate-spin" />
            ) : state.isPlaying ? (
              <PauseIcon className="h-3.5 w-3.5" />
            ) : (
              <PlayIcon className="h-3.5 w-3.5 translate-x-[1px]" />
            )}
          </OverlayButton>
          <OverlayButton label="Lagu berikutnya" onClick={() => sendCommand('next')}>
            <NextIcon className="kinetic-icon kinetic-skip-forward h-4 w-4" />
          </OverlayButton>
          <OverlayButton
            label={state.locked ? 'Buka kunci klik tembus' : 'Kunci klik tembus'}
            onClick={() => sendCommand('toggle-lock')}
          >
            {state.locked ? <UnlockIcon className="h-4 w-4" /> : <LockIcon className="h-4 w-4" />}
          </OverlayButton>
          <OverlayButton label="Tutup lirik mengambang" onClick={() => sendCommand('close')}>
            <CloseIcon className="kinetic-icon kinetic-close h-4 w-4" />
          </OverlayButton>
        </div>
      </div>
    </div>
  )
}
