import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { emitTo, listen } from '@tauri-apps/api/event'
import {
  loadLyricsOverlaySettings,
  LYRICS_OVERLAY_FONT_SIZES,
  setLyricsOverlayClickthrough,
  type LyricsOverlayCommand,
  type LyricsOverlayState,
} from '../lib/lyricsOverlay'
import { lyricLineClass } from '../lib/lyricMotion'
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
    motion: 'aurora',
    progress: 0,
    lineDuration: 0,
    ...loadLyricsOverlaySettings(),
  }))

  const activeLineRef = useRef<HTMLParagraphElement>(null)
  const anchorRef = useRef({
    progress: 0,
    at: 0,
    duration: 0,
    playing: false,
  })

  useEffect(() => {
    anchorRef.current = {
      progress: state.progress,
      at: performance.now(),
      duration: state.lineDuration,
      playing: state.isPlaying,
    }
  }, [state.activeText, state.progress, state.lineDuration, state.isPlaying])

  useEffect(() => {
    if (state.motion !== 'aurora' || !state.hasTiming) return
    let frame = 0
    const tick = (now: number) => {
      const anchor = anchorRef.current
      const node = activeLineRef.current
      if (node && anchor.duration > 0) {
        const elapsed = anchor.playing ? (now - anchor.at) / 1000 : 0
        const progress = Math.min(1, Math.max(0, anchor.progress + elapsed / anchor.duration))
        node.style.setProperty('--lyric-progress', progress.toFixed(4))
      }
      frame = window.requestAnimationFrame(tick)
    }
    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [state.motion, state.hasTiming, state.activeText])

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
  const hasFallback = !state.hasTrack || !state.hasLyrics
  const activePx = hasFallback ? 15 : font.px
  const nextPx = Math.max(13, Math.round(activePx * 0.6))
  const bgAlpha = Math.max(state.bgOpacity / 100, hasFallback ? 0.55 : 0)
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
  const bloomGlow = /^#[0-9a-f]{6}$/i.test(state.color)
    ? `${state.color}88`
    : 'rgba(255, 255, 255, 0.42)'

  return (
    <div
      className="group relative flex h-screen w-screen select-none flex-col overflow-hidden"
      style={{ backgroundColor: `rgba(14, 15, 14, ${bgAlpha})` }}
      onContextMenu={(event) => event.preventDefault()}
    >
      {state.showTrackInfo && state.hasTrack && (
        <div data-tauri-drag-region className="flex items-center gap-2 px-4 pt-2.5">
          {state.coverUrl ? (
            <img
              src={state.coverUrl}
              alt=""
              className="h-6 w-6 rounded-md object-cover"
              draggable={false}
            />
          ) : (
            <span className="h-6 w-6 rounded-md bg-white/10" />
          )}
          <span className="min-w-0 flex-1 truncate text-[11px] font-semibold text-white/85">
            {state.title}
          </span>
          <span className="max-w-[45%] truncate text-[10px] text-white/50">{state.artist}</span>
        </div>
      )}

      <div
        data-tauri-drag-region
        className="flex min-h-0 flex-1 flex-col justify-center px-5 pb-7 pt-2"
      >
        <p
          key={activeText}
          ref={activeLineRef}
          className={`${lyricLineClass(state.motion, true, false)} soniv-lyric-bloom line-clamp-2 text-center font-extrabold leading-tight`}
          style={{
            color: state.color,
            fontSize: activePx,
            textShadow: `0 0 26px ${bloomGlow}, 0 2px 18px rgba(0,0,0,0.62), 0 1px 2px rgba(0,0,0,0.55)`,
            '--lyric-color': state.color,
          } as CSSProperties}
        >
          <span className="soniv-lyric-text">{activeText}</span>
        </p>
        {nextText && (
          <p
            className="mt-1.5 line-clamp-1 text-center font-semibold leading-snug"
            style={{
              color: `${state.color}99`,
              fontSize: nextPx,
              textShadow: '0 1px 10px rgba(0,0,0,0.5)',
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
          <PrevIcon className="h-4 w-4" />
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
          <NextIcon className="h-4 w-4" />
        </OverlayButton>
        <OverlayButton
          label={state.locked ? 'Buka kunci klik tembus' : 'Kunci klik tembus'}
          onClick={() => sendCommand('toggle-lock')}
        >
          {state.locked ? <UnlockIcon className="h-4 w-4" /> : <LockIcon className="h-4 w-4" />}
        </OverlayButton>
        <OverlayButton label="Tutup lirik mengambang" onClick={() => sendCommand('close')}>
          <CloseIcon className="h-4 w-4" />
        </OverlayButton>
      </div>
    </div>
  )
}
