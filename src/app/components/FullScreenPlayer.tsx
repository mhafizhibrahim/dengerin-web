import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { isDesktopApp } from '../lib/api'
import { formatTime } from '../lib/format'
import { toggleLyricsOverlay } from '../lib/lyricsOverlay'
import { openShortcutGuide } from '../lib/modalEvents'
import { controlTap } from '../lib/motion'
import { useProgressTime } from '../player/playbackProgress'
import { selectCurrentTrack, usePlayerStore } from '../store/playerStore'
import { useLyrics } from '../hooks/useLyrics'
import { useArtworkTheme } from '../utils/artworkTheme'
import {
  CheckIcon,
  CloseIcon,
  LyricsIcon,
  MaximizeIcon,
  MinimizeIcon,
  NextIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  PrevIcon,
  RepeatIcon,
  RepeatOneIcon,
  ShuffleIcon,
  SpinnerIcon,
  VolumeLevelIcon,
  VolumeOffIcon,
} from './AppIcons'
import LyricOffsetControl from './LyricOffsetControl'
import { Cover } from './Media'
import MeshBackdrop from './MeshBackdrop'

function RoundControl({
  label,
  onClick,
  active = false,
  large = false,
  children,
}: {
  label: string
  onClick: () => void
  active?: boolean
  large?: boolean
  children: ReactNode
}) {
  return (
    <motion.button
      type="button"
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={`flex shrink-0 items-center justify-center rounded-full transition-[background-color,color,transform] duration-200 ease-soft hover:scale-105 ${
        large ? 'h-14 w-14' : 'h-10 w-10'
      } ${
        active
          ? 'bg-ink text-canvas'
          : 'bg-ink/[0.06] text-secondary hover:bg-ink/[0.12] hover:text-ink'
      }`}
      {...controlTap}
    >
      {children}
    </motion.button>
  )
}

function PlayerProgress() {
  const seek = usePlayerStore((state) => state.seek)
  const duration = usePlayerStore((state) => state.duration)
  const track = usePlayerStore(selectCurrentTrack)
  const position = useProgressTime()
  const total = Math.max(duration || 0, track?.duration || 0)
  const current = total > 0 ? Math.min(position, total) : 0
  const fill = total > 0 ? Math.min(100, (current / total) * 100) : 0

  return (
    <div className="w-full">
      <input
        type="range"
        min={0}
        max={Math.max(1, Math.floor(total))}
        step={1}
        value={Math.floor(current)}
        onChange={(event) => seek(Number(event.target.value))}
        aria-label="Posisi lagu"
        style={{ '--soniv-fill': `${fill}%` } as CSSProperties}
        className="soniv-range w-full"
      />
      <div className="mt-1.5 flex items-center justify-between text-[11px] tabular-nums text-secondary">
        <span>{formatTime(current)}</span>
        <span>{formatTime(total)}</span>
      </div>
    </div>
  )
}

function VolumeControl() {
  const volume = usePlayerStore((state) => state.volume)
  const muted = usePlayerStore((state) => state.muted)
  const setVolume = usePlayerStore((state) => state.setVolume)
  const toggleMute = usePlayerStore((state) => state.toggleMute)
  const level = muted || volume <= 0 ? 0 : volume < 0.34 ? 1 : volume < 0.67 ? 2 : 3

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        aria-label={muted ? 'Nyalakan suara' : 'Matikan suara'}
        onClick={toggleMute}
        className="flex h-9 w-9 items-center justify-center rounded-full text-secondary transition-colors duration-200 hover:bg-ink/[0.08] hover:text-ink"
      >
        {level === 0 ? <VolumeOffIcon className="h-[18px] w-[18px]" /> : <VolumeLevelIcon className="h-[18px] w-[18px]" level={level} />}
      </button>
      <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={muted ? 0 : volume}
        onChange={(event) => setVolume(Number(event.target.value))}
        aria-label="Volume"
        style={{ '--soniv-fill': `${muted ? 0 : volume * 100}%` } as CSSProperties}
        className="soniv-range w-28"
      />
    </div>
  )
}

export default function FullScreenPlayer() {
  const navigate = useNavigate()
  const track = usePlayerStore(selectCurrentTrack)
  const isPlaying = usePlayerStore((state) => state.isPlaying)
  const isLoading = usePlayerStore((state) => state.isLoading)
  const shuffle = usePlayerStore((state) => state.shuffle)
  const repeat = usePlayerStore((state) => state.repeat)
  const liked = usePlayerStore((state) => state.liked)
  const togglePlay = usePlayerStore((state) => state.togglePlay)
  const previous = usePlayerStore((state) => state.previous)
  const next = usePlayerStore((state) => state.next)
  const toggleShuffle = usePlayerStore((state) => state.toggleShuffle)
  const cycleRepeat = usePlayerStore((state) => state.cycleRepeat)
  const toggleLike = usePlayerStore((state) => state.toggleLike)
  const themeStyle = useArtworkTheme(track)
  const { lines, hasTiming, offset, setOffset, active, loading, error, containerRef, activeLineRef } = useLyrics(track)
  const [nativeFullscreen, setNativeFullscreen] = useState(false)
  const isLiked = track ? liked.some((item) => item.id === track.id) : false

  useEffect(() => {
    const onChange = () => setNativeFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  const toggleNativeFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void document.documentElement.requestFullscreen?.()
  }

  const close = () => {
    const index = window.history.state?.idx
    if (typeof index === 'number' && index > 0) navigate(-1)
    else navigate('/app')
  }

  return (
    <div style={themeStyle} className="fixed inset-0 z-40 flex h-screen flex-col overflow-hidden bg-canvas transition-colors duration-500">
      <MeshBackdrop className="opacity-55" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0.04) 0%, rgba(0,0,0,0.16) 58%, rgba(0,0,0,0.34) 100%)' }}
      />

      <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-[1500px] flex-1 flex-col overflow-hidden px-5 py-6 sm:px-8 lg:px-10">
        <header className="flex shrink-0 items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="soniv-text-eyebrow text-muted">Sedang diputar</p>
            <p className="mt-0.5 truncate text-xs font-semibold text-secondary">
              {track ? `${track.title} • ${track.artist}` : 'Belum ada lagu'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={openShortcutGuide}
              className="hidden items-center gap-1.5 rounded-full bg-ink/[0.06] px-3 py-1.5 text-[11px] font-bold text-secondary transition-colors duration-200 hover:bg-ink/[0.12] hover:text-ink sm:flex"
            >
              Pintasan <span className="rounded bg-ink/10 px-1 py-0.5 text-[9px]">Ctrl /</span>
            </button>
            <RoundControl label={nativeFullscreen ? 'Keluar layar penuh' : 'Layar penuh'} onClick={toggleNativeFullscreen}>
              {nativeFullscreen ? <MinimizeIcon className="h-4 w-4" /> : <MaximizeIcon className="h-4 w-4" />}
            </RoundControl>
            <RoundControl label="Tutup lirik layar penuh" onClick={close}>
              <CloseIcon className="h-4 w-4" />
            </RoundControl>
          </div>
        </header>

        <div className="mt-4 grid min-h-0 flex-1 gap-6 overflow-hidden pb-2 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-12">
          <section className="mx-auto flex h-full max-h-full min-h-0 w-full max-w-[460px] flex-col justify-between gap-3 overflow-hidden px-6 py-4">
            <div className="flex min-h-0 flex-1 items-center justify-center">
              <div className="relative h-[min(270px,35vh)] w-[min(270px,35vh)] shrink-0 aspect-square">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-10 rounded-full opacity-80 blur-3xl"
                  style={{ background: 'radial-gradient(circle at 50% 45%, var(--soniv-glow-1), transparent 68%)' }}
                />
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={track?.id || 'empty'}
                    initial={{ opacity: 0, scale: 0.97 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                    className="relative h-full w-full"
                  >
                    <Cover
                      src={track?.coverUrl || track?.thumbnail}
                      videoId={track?.videoId}
                      alt={track ? `Sampul ${track.title}` : 'Sampul lagu'}
                      className="h-full w-full rounded-[28px] shadow-[0_30px_90px_rgba(0,0,0,0.55)]"
                      logoClassName="h-20 w-20"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-[28px]"
                      style={{ background: 'linear-gradient(160deg, rgba(255,255,255,0.12) 0%, transparent 32%, transparent 70%, rgba(0,0,0,0.28) 100%)' }}
                    />
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            <div className="w-full shrink-0 text-center">
              <h1 className="truncate text-2xl font-extrabold tracking-[-0.04em] text-ink sm:text-3xl">
                {track?.title || 'Pilih lagu untuk mulai mendengar'}
              </h1>
              <p className="mt-1 truncate text-sm text-secondary">{track?.artist || 'soniv'}</p>
            </div>

            <div className="shrink-0">
              <PlayerProgress />
            </div>

            <div className="flex w-full shrink-0 items-center justify-center gap-2.5">
              <RoundControl label={shuffle ? 'Matikan urutan acak' : 'Aktifkan urutan acak'} onClick={toggleShuffle} active={shuffle}>
                <ShuffleIcon className="h-[18px] w-[18px]" />
              </RoundControl>
              <RoundControl label="Lagu sebelumnya" onClick={previous}>
                <PrevIcon className="h-5 w-5" />
              </RoundControl>
              <RoundControl label={isPlaying ? 'Jeda' : 'Putar'} onClick={togglePlay} large>
                {isLoading ? (
                  <SpinnerIcon className="h-6 w-6 animate-spin" />
                ) : isPlaying ? (
                  <PauseIcon className="h-6 w-6" />
                ) : (
                  <PlayIcon className="h-6 w-6 translate-x-[1px]" />
                )}
              </RoundControl>
              <RoundControl label="Lagu berikutnya" onClick={() => next()}>
                <NextIcon className="h-5 w-5" />
              </RoundControl>
              <RoundControl
                label={`Ulangi: ${repeat === 'off' ? 'mati' : repeat === 'all' ? 'semua' : 'satu lagu'}`}
                onClick={cycleRepeat}
                active={repeat !== 'off'}
              >
                {repeat === 'one' ? <RepeatOneIcon className="h-[18px] w-[18px]" /> : <RepeatIcon className="h-[18px] w-[18px]" />}
              </RoundControl>
            </div>

            <div className="flex w-full shrink-0 flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {track && (
                  <button
                    type="button"
                    aria-label={isLiked ? 'Hapus dari Disukai' : 'Tambah ke Disukai'}
                    onClick={() => toggleLike(track)}
                    className={`flex h-9 items-center gap-1.5 rounded-full px-3 text-[11px] font-bold transition-colors duration-200 ${
                      isLiked ? 'bg-accent/15 text-accent' : 'bg-ink/[0.06] text-secondary hover:bg-ink/[0.12] hover:text-ink'
                    }`}
                  >
                    {isLiked ? <CheckIcon className="h-3.5 w-3.5" /> : <PlusIcon className="h-3.5 w-3.5" />}
                    {isLiked ? 'Disukai' : 'Sukai'}
                  </button>
                )}
                {isDesktopApp && (
                  <button
                    type="button"
                    aria-label="Alihkan Floating Lyrics"
                    onClick={() => { void toggleLyricsOverlay().catch(() => {}) }}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-ink/[0.06] text-secondary transition-colors duration-200 hover:bg-ink/[0.12] hover:text-ink"
                  >
                    <LyricsIcon className="h-4 w-4" />
                  </button>
                )}
              </div>
              <VolumeControl />
            </div>
          </section>

          <section className="flex h-full min-h-0 w-full flex-col overflow-hidden">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
              <div>
                <p className="soniv-text-eyebrow text-muted">Lirik</p>
                <p className="mt-0.5 text-xs text-secondary">
                  {hasTiming ? 'Tersinkron otomatis' : 'Tanpa penanda waktu'}
                </p>
              </div>
              <LyricOffsetControl offset={offset} setOffset={setOffset} />
            </div>

            <div
              ref={containerRef}
              className="soniv-scroll mt-4 min-h-0 flex-1 overflow-y-auto overscroll-contain pr-2 pt-[20vh] pb-[40vh]"
            >
              {loading && <p className="py-10 text-center text-sm text-secondary">Mencari lirik…</p>}
              {!loading && error && <p className="py-10 text-center text-sm text-secondary">{error}</p>}
              {!loading && !error && !lines.length && (
                <p className="py-10 text-center text-sm text-secondary">Lirik belum tersedia untuk lagu ini.</p>
              )}
              {!loading && lines.map((line, index) => {
                const isActive = hasTiming && index === active
                const distance = active >= 0 ? Math.abs(index - active) : 99
                const past = hasTiming && index < active
                const blur = hasTiming && active >= 0 ? Math.min(2.2, Math.max(0, (distance - 1) * 0.7)) : 0
                return (
                  <button
                    key={`${line.time}-${index}`}
                    ref={index === active ? activeLineRef : undefined}
                    data-line={index}
                    type="button"
                    onClick={() => hasTiming && usePlayerStore.getState().seek(Math.max(0, line.time - offset))}
                    className={`block w-full origin-left rounded-2xl px-2 py-2.5 text-left text-[clamp(1.35rem,2.4vw,2.15rem)] leading-[1.32] tracking-[-0.03em] transition-[color,opacity,transform,filter] duration-300 ease-soft ${
                      isActive
                        ? 'scale-[1.015] font-extrabold opacity-100'
                        : past
                          ? 'font-bold opacity-45 hover:opacity-80'
                          : 'font-bold opacity-70 hover:opacity-100'
                    }`}
                    style={{
                      color: isActive ? 'var(--soniv-accent)' : undefined,
                      textShadow: isActive ? '0 0 30px var(--soniv-glow-1)' : undefined,
                      filter: blur > 0 ? `blur(${blur}px)` : undefined,
                    }}
                  >
                    {line.text}
                  </button>
                )
              })}
              {!loading && lines.length > 0 && !hasTiming && (
                <p className="mt-4 text-center text-xs text-muted">Lirik tanpa sinkronisasi waktu</p>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
