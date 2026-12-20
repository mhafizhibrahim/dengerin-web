import {
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  useState,
} from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { isDesktopApp } from '../lib/api'
import { formatTime, qualityDetails } from '../lib/format'
import { toggleLyricsOverlay } from '../lib/lyricsOverlay'
import { controlTap } from '../lib/motion'
import { useProgressTime } from '../player/playbackProgress'
import { selectCurrentTrack, usePlayerStore } from '../store/playerStore'
import { useLyrics } from '../hooks/useLyrics'
import { useArtworkTheme } from '../utils/artworkTheme'
import { lyricLineClass } from '../lib/lyricMotion'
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
import DesktopTitleBar from './DesktopTitleBar'
import LyricOffsetControl, { offsetSubtitle } from './LyricOffsetControl'
import { Cover } from './Media'
import MeshBackdrop from './MeshBackdrop'

export type LyricsViewVariant = 'embedded' | 'fullscreen'

const LYRIC_MASK = 'linear-gradient(to bottom, transparent 0%, black 14%, black 86%, transparent 100%)'

const lyricMaskStyle: CSSProperties = {
  maskImage: LYRIC_MASK,
  WebkitMaskImage: LYRIC_MASK,
}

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
      className={`flex shrink-0 items-center justify-center rounded-full transition-[background-color,color,scale] duration-200 ease-soft hover:scale-105 ${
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
    <div className="w-full shrink-0">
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
        className="soniv-range w-24 xl:w-28"
      />
    </div>
  )
}

function CoverBlock({ variant }: { variant: LyricsViewVariant }) {
  const track = usePlayerStore(selectCurrentTrack)
  const sizeClass = variant === 'fullscreen'
    ? 'h-[clamp(140px,29vh,275px)] w-[clamp(140px,29vh,275px)]'
    : 'h-[clamp(120px,24vh,230px)] w-[clamp(120px,24vh,230px)]'
  const radiusClass = variant === 'fullscreen' ? 'rounded-[28px]' : 'rounded-[22px]'

  return (
    <div className={`relative aspect-square shrink-0 ${sizeClass}`}>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-8 rounded-full opacity-80 blur-3xl"
        style={{ background: 'radial-gradient(circle at 50% 45%, var(--soniv-glow-1), transparent 68%)' }}
      />
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={track?.id || 'empty'}
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.98 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className={`relative h-full w-full ${radiusClass}`}
        >
          <Cover
            src={track?.coverUrl || track?.thumbnail}
            videoId={track?.videoId}
            alt={track ? `Sampul ${track.title}` : 'Sampul lagu'}
            className={`h-full w-full ${radiusClass} shadow-[0_30px_90px_rgba(0,0,0,0.55)]`}
            logoClassName="h-20 w-20"
          />
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 ${radiusClass}`}
            style={{ background: 'linear-gradient(160deg, rgba(255,255,255,0.12) 0%, transparent 32%, transparent 70%, rgba(0,0,0,0.28) 100%)' }}
          />
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

function LikeControl({ compact = false }: { compact?: boolean }) {
  const track = usePlayerStore(selectCurrentTrack)
  const liked = usePlayerStore((state) => state.liked)
  const toggleLike = usePlayerStore((state) => state.toggleLike)
  const isLiked = track ? liked.some((item) => item.id === track.id) : false

  if (!track) return null

  return (
    <button
      type="button"
      aria-label={isLiked ? 'Hapus dari Disukai' : 'Tambah ke Disukai'}
      onClick={() => toggleLike(track)}
      className={`flex h-8 items-center gap-1.5 rounded-full font-bold transition-colors duration-200 ${
        compact ? 'px-2.5 text-[10px]' : 'px-3 text-[11px]'
      } ${
        isLiked ? 'bg-accent/15 text-accent' : 'bg-ink/[0.06] text-secondary hover:bg-ink/[0.12] hover:text-ink'
      }`}
    >
      {isLiked ? <CheckIcon className="h-3.5 w-3.5" /> : <PlusIcon className="h-3.5 w-3.5" />}
      {isLiked ? 'Disukai' : 'Sukai'}
    </button>
  )
}

function QualityChip({ compact = false }: { compact?: boolean }) {
  const quality = usePlayerStore((state) => state.quality)
  const details = qualityDetails(quality)

  return (
    <span className={`flex h-8 items-center rounded-full bg-ink/[0.06] font-semibold text-secondary ${
      compact ? 'px-2.5 text-[10px]' : 'px-3 text-[11px]'
    }`}>
      {details.label} • {details.kbps}
    </span>
  )
}

function SongInfoPanel({ variant }: { variant: LyricsViewVariant }) {
  const track = usePlayerStore(selectCurrentTrack)
  const isPlaying = usePlayerStore((state) => state.isPlaying)
  const isLoading = usePlayerStore((state) => state.isLoading)
  const shuffle = usePlayerStore((state) => state.shuffle)
  const repeat = usePlayerStore((state) => state.repeat)
  const togglePlay = usePlayerStore((state) => state.togglePlay)
  const previous = usePlayerStore((state) => state.previous)
  const next = usePlayerStore((state) => state.next)
  const toggleShuffle = usePlayerStore((state) => state.toggleShuffle)
  const cycleRepeat = usePlayerStore((state) => state.cycleRepeat)

  if (variant === 'embedded') {
    return (
      <section className="mx-auto flex w-full max-w-[460px] items-center gap-3.5 overflow-hidden px-1 sm:gap-4 lg:h-full lg:max-w-[440px] lg:flex-col lg:justify-center lg:gap-4 lg:px-2 lg:py-2">
        <CoverBlock variant="embedded" />
        <div className="min-w-0 flex-1 text-left lg:w-full lg:flex-none lg:text-center">
          <h1 className="truncate text-lg font-extrabold tracking-[-0.035em] text-ink sm:text-xl lg:text-2xl">
            {track?.title || 'Pilih lagu untuk mulai mendengar'}
          </h1>
          <p className="mt-0.5 truncate text-xs text-secondary sm:text-sm">{track?.artist || 'soniv'}</p>
          <div className="mt-3 flex flex-wrap items-center gap-1.5 lg:justify-center">
            <LikeControl compact />
            <QualityChip compact />
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="mx-auto flex h-full min-h-0 w-full max-w-[480px] flex-col items-center justify-center gap-5 overflow-hidden px-2 py-1 sm:px-4">
      <div className="flex w-full shrink-0 flex-col items-center gap-4">
        <CoverBlock variant="fullscreen" />
        <div className="w-full shrink-0 text-center">
          <h1 className="truncate text-2xl font-extrabold tracking-[-0.04em] text-ink sm:text-3xl">
            {track?.title || 'Pilih lagu untuk mulai mendengar'}
          </h1>
          <p className="mt-1 truncate text-sm text-secondary">{track?.artist || 'soniv'}</p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
            <LikeControl />
            <QualityChip />
          </div>
        </div>
      </div>

      <div className="flex w-full shrink-0 flex-col items-center gap-1.5">
        <PlayerProgress />
        <div className="flex w-full items-center justify-center gap-2.5">
          <RoundControl label={shuffle ? 'Matikan urutan acak' : 'Aktifkan urutan acak'} onClick={toggleShuffle} active={shuffle}>
            <ShuffleIcon className="kinetic-icon kinetic-shuffle h-[18px] w-[18px]" />
          </RoundControl>
          <RoundControl label="Lagu sebelumnya" onClick={previous}>
            <PrevIcon className="kinetic-icon kinetic-skip-back h-5 w-5" />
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
            <NextIcon className="kinetic-icon kinetic-skip-forward h-5 w-5" />
          </RoundControl>
          <RoundControl
            label={`Ulangi: ${repeat === 'off' ? 'mati' : repeat === 'all' ? 'semua' : 'satu lagu'}`}
            onClick={cycleRepeat}
            active={repeat !== 'off'}
          >
            {repeat === 'one' ? <RepeatOneIcon className="kinetic-icon kinetic-repeat h-[18px] w-[18px]" /> : <RepeatIcon className="kinetic-icon kinetic-repeat h-[18px] w-[18px]" />}
          </RoundControl>
        </div>
      </div>

      <div className="flex w-full shrink-0 flex-wrap items-center justify-center gap-2">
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
        <VolumeControl />
      </div>
    </section>
  )
}

function LyricsPanel({
  variant,
  onExpand,
  onClose,
}: {
  variant: LyricsViewVariant
  onExpand: () => void
  onClose: () => void
}) {
  const track = usePlayerStore(selectCurrentTrack)
  const seek = usePlayerStore((state) => state.seek)
  const { lines, hasTiming, offset, setOffset, active, motion: lyricMotion, loading, error, reloadLyrics, customLyrics, saveCustomLyrics, deleteCustomLyrics, containerRef, activeLineRef, autoScrollPaused, resumeAutoScroll } = useLyrics(track)
  const subtitle = offsetSubtitle(hasTiming, offset)
  const [showLyricForm, setShowLyricForm] = useState(false)
  const [lyricDraft, setLyricDraft] = useState('')

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const container = event.currentTarget
    if (event.key === 'PageDown') {
      event.preventDefault()
      container.scrollBy({ top: container.clientHeight * 0.8, behavior: 'smooth' })
    } else if (event.key === 'PageUp') {
      event.preventDefault()
      container.scrollBy({ top: -container.clientHeight * 0.8, behavior: 'smooth' })
    } else if (event.key === 'Home') {
      event.preventDefault()
      container.scrollTo({ top: 0, behavior: 'smooth' })
    } else if (event.key === 'End') {
      event.preventDefault()
      container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' })
    }
  }

  return (
    <section className="relative flex h-full min-h-0 w-full flex-col overflow-hidden">
      <div className="flex shrink-0 flex-col gap-2">
        <div className="flex min-w-0 items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="soniv-text-eyebrow text-muted">Lirik</p>
            <p className="mt-0.5 truncate text-xs text-secondary">{subtitle}</p>
          </div>
          {variant === 'embedded' && (
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                aria-label="Perluas lirik ke layar penuh"
                onClick={onExpand}
                className="flex h-7 w-7 items-center justify-center rounded-full text-secondary transition-colors duration-200 hover:bg-ink/[0.08] hover:text-ink"
              >
                <MaximizeIcon className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Tutup lirik"
                onClick={onClose}
                className="flex h-7 w-7 items-center justify-center rounded-full text-secondary transition-colors duration-200 hover:bg-ink/[0.08] hover:text-ink"
              >
                <CloseIcon className="kinetic-icon kinetic-close h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
        <LyricOffsetControl offset={offset} setOffset={setOffset} compact={variant === 'embedded'} hasTiming={hasTiming} />
        {customLyrics && (
          <button
            type="button"
            onClick={() => {
              deleteCustomLyrics()
              setLyricDraft('')
              setShowLyricForm(false)
            }}
            className="self-start rounded-full px-3 py-1 text-[11px] font-semibold text-secondary transition-colors duration-200 hover:bg-ink/[0.08] hover:text-ink"
          >
            Lirik manual aktif · hapus
          </button>
        )}
      </div>

      <div
        ref={containerRef}
        tabIndex={0}
        role="region"
        aria-label="Baris lirik"
        onKeyDown={handleKeyDown}
        className={`soniv-scroll mt-2 min-h-0 flex-1 overflow-y-auto overflow-x-visible overscroll-contain ${
          hasTiming
            ? `${variant === 'fullscreen' ? 'px-8' : 'px-6'} pb-[38vh] pt-[18vh]`
            : 'px-3 py-5 sm:px-5'
        }`}
        style={hasTiming ? lyricMaskStyle : undefined}
      >
        {loading && <p className="py-10 text-center text-sm text-secondary">Mencari lirik…</p>}
        {!loading && (error || !lines.length) && (
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <p className="text-sm text-secondary">
              {error || 'Lirik belum tersedia untuk lagu ini.'}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={reloadLyrics}
                className="rounded-full bg-white/10 px-4 py-1.5 text-xs font-semibold text-white/80 transition-colors duration-200 hover:bg-white/20 hover:text-white"
              >
                Coba lagi
              </button>
              <button
                type="button"
                onClick={() => {
                  setLyricDraft(customLyrics)
                  setShowLyricForm((value) => !value)
                }}
                className="rounded-full bg-white/10 px-4 py-1.5 text-xs font-semibold text-white/80 transition-colors duration-200 hover:bg-white/20 hover:text-white"
              >
                {showLyricForm ? 'Batal' : 'Tambah lirik'}
              </button>
            </div>
            {showLyricForm && (
              <div className="flex w-full max-w-xl flex-col items-stretch gap-2 text-left">
                <textarea
                  value={lyricDraft}
                  onChange={(event) => setLyricDraft(event.target.value)}
                  rows={8}
                  aria-label="Lirik manual"
                  placeholder="Tempel lirik polos atau LRC bertanda waktu di sini…"
                  className="soniv-scroll w-full resize-y rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3 text-sm leading-relaxed text-white placeholder:text-white/40 focus:border-white/25 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!lyricDraft.trim()}
                  onClick={() => {
                    saveCustomLyrics(lyricDraft)
                    setShowLyricForm(false)
                  }}
                  className="self-center rounded-full bg-accent px-5 py-1.5 text-xs font-bold text-black transition-opacity duration-200 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Simpan lirik
                </button>
              </div>
            )}
          </div>
        )}
        {!loading && lines.map((line, index) => {
          const isActive = hasTiming && index === active
          const past = hasTiming && index < active
          if (!hasTiming) {
            return (
              <p
                key={`${line.time}-${index}`}
                className="mx-auto max-w-[62ch] whitespace-pre-wrap break-words py-1.5 text-left text-[15px] font-medium leading-[1.75] text-white/80 sm:text-base"
              >
                {line.text}
              </p>
            )
          }
          return (
            <button
              key={`${line.time}-${index}`}
              ref={index === active ? activeLineRef : undefined}
              data-line={index}
              type="button"
              onClick={() => seek(Math.max(0, line.time - offset))}
              className={`${lyricLineClass(lyricMotion, isActive, past)} block w-full whitespace-pre-wrap break-words rounded-2xl px-2 py-2.5 text-left text-[clamp(1.3rem,2.4vw,2.15rem)] leading-[1.35] tracking-[-0.02em] text-white transition-[color,opacity,transform] duration-300 ease-soft ${
                isActive ? 'font-extrabold' : 'font-bold'
              }`}
            >
              <span className="soniv-lyric-text">{line.text}</span>
            </button>
          )
        })}
        {!loading && lines.length > 0 && !hasTiming && (
          <p className="mt-4 text-center text-xs text-muted">Lirik tanpa sinkronisasi waktu</p>
        )}
      </div>

      <AnimatePresence initial={false}>
        {autoScrollPaused && (
          <motion.button
            key="return-to-lyric"
            type="button"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={resumeAutoScroll}
            className="absolute bottom-6 left-1/2 z-20 -translate-x-1/2 bg-white/12 backdrop-blur-md text-white text-xs font-medium px-3.5 py-1.5 rounded-full shadow-lg hover:bg-white/20 transition"
          >
            Kembali ke lirik
          </motion.button>
        )}
      </AnimatePresence>
    </section>
  )
}

export default function LyricsSplitView({ variant }: { variant: LyricsViewVariant }) {
  const navigate = useNavigate()
  const track = usePlayerStore(selectCurrentTrack)
  const themeStyle = useArtworkTheme(track)

  const close = () => {
    const index = window.history.state?.idx
    if (typeof index === 'number' && index > 0) navigate(-1)
    else navigate('/app')
  }

  const expand = () => navigate('/app/lyrics/layar-penuh', { replace: true })
  const minimize = () => navigate('/app/lyrics', { replace: true })

  return (
    <div
      style={themeStyle}
      className={variant === 'fullscreen'
        ? 'fixed inset-0 z-40 flex h-screen flex-col overflow-hidden bg-canvas transition-colors duration-500'
        : 'relative flex h-full min-h-0 flex-col overflow-hidden'}
    >
      <MeshBackdrop className={variant === 'fullscreen' ? 'opacity-55' : 'opacity-25'} />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0.03) 0%, rgba(0,0,0,0.14) 58%, rgba(0,0,0,0.32) 100%)' }}
      />

      {variant === 'fullscreen' && <DesktopTitleBar />}

      <div className={variant === 'fullscreen'
        ? 'relative z-10 mx-auto flex min-h-0 w-full max-w-[1500px] flex-1 flex-col overflow-hidden px-4 py-4 sm:px-8 sm:py-5 lg:px-10'
        : 'relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden px-3 py-3 sm:px-5 sm:py-4 lg:px-6'
      }>
        <header className={variant === 'fullscreen' ? 'flex shrink-0 items-center justify-between gap-3' : 'hidden'}>
          <div className="min-w-0">
            <p className="soniv-text-eyebrow text-muted">Sedang diputar</p>
            <p className="mt-0.5 truncate text-xs font-semibold text-secondary">
              {track ? `${track.title} · ${track.artist}` : 'Belum ada lagu'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {variant === 'fullscreen' && (
              <RoundControl label="Perkecil ke mode biasa" onClick={minimize}>
                <MinimizeIcon className="h-4 w-4" />
              </RoundControl>
            )}
            <RoundControl label="Tutup lirik" onClick={close}>
              <CloseIcon className="kinetic-icon kinetic-close h-4 w-4" />
            </RoundControl>
          </div>
        </header>

        <div className={`grid min-h-0 flex-1 overflow-hidden pb-1 ${
          variant === 'fullscreen' ? 'mt-3' : ''
        } ${
          variant === 'fullscreen'
            ? 'gap-5 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-10'
            : 'grid-rows-[auto_minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:grid-rows-1 lg:gap-7'
        }`}>
          <SongInfoPanel variant={variant} />
          <LyricsPanel variant={variant} onExpand={expand} onClose={close} />
        </div>
      </div>
    </div>
  )
}
