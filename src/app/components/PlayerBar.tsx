import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useLocation, useNavigate } from 'react-router-dom'
import { selectCurrentTrack, usePlayerStore, type PanelMode } from '../store/playerStore'
import { useProgressBuffered, useProgressTime } from '../player/playbackProgress'
import { audioEngine } from '../player/audioEngine'
import { isDesktopApp } from '../lib/api'
import { formatTime } from '../lib/format'
import { openSettingsModal } from '../lib/modalEvents'
import { controlTap, iconNudge, primaryControl, trackSwapVariants } from '../lib/motion'
import type { SleepTimerMode } from '../../../shared/types'
import {
  CheckIcon,
  CloseIcon,
  LyricsIcon,
  MaximizeIcon,
  MicIcon,
  MiniplayerIcon,
  MinimizeIcon,
  MoreIcon,
  NextIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  PrevIcon,
  QueueIcon,
  RepeatIcon,
  RepeatOneIcon,
  SettingsIcon,
  ShuffleIcon,
  SpinnerIcon,
  VolumeLevelIcon,
  VolumeOffIcon,
} from './AppIcons'
import { toggleLyricsOverlay, useLyricsOverlayOpen } from '../lib/lyricsOverlay'
import { Cover } from './Media'
import { useSleepCountdown } from './AudioControls'
import Tooltip from './Tooltip'
import TrackMenu from './TrackMenu'
import PortalMenu from './PortalMenu'

/** Ikon volume mengikuti level aktual: 0 / pelan / sedang / kencang. */
function volumeLevel(muted: boolean, volume: number): 0 | 1 | 2 | 3 {
  if (muted || volume <= 0) return 0
  if (volume < 0.34) return 1
  if (volume < 0.67) return 2
  return 3
}

const volumeLabels = ['Suara mati', 'Volume pelan', 'Volume sedang', 'Volume kencang']

const SLEEP_MENU: Array<{ id: SleepTimerMode; label: string }> = [
  { id: 'off', label: 'Matikan' },
  { id: '15m', label: '15 Menit' },
  { id: '30m', label: '30 Menit' },
  { id: '45m', label: '45 Menit' },
  { id: '60m', label: '1 Jam' },
  { id: 'end_of_track', label: 'Akhir Lagu Ini' },
]

/** Picture-in-picture ringan: mini player mengambang di atas pemutar utama. */
function PiPWindow({ onClose }: { onClose: () => void }) {
  const track = usePlayerStore(selectCurrentTrack)
  const isPlaying = usePlayerStore((state) => state.isPlaying)
  const isLoading = usePlayerStore((state) => state.isLoading)
  const togglePlay = usePlayerStore((state) => state.togglePlay)
  const next = usePlayerStore((state) => state.next)

  return (
    <div className="animate-pop-in fixed bottom-[96px] right-4 z-50 w-64 rounded-xl bg-elevated-2 p-3 shadow-[0_16px_40px_rgba(0,0,0,0.7)]">
      <div className="flex items-center justify-between gap-2">
        <span className="soniv-text-eyebrow text-secondary">Mini player</span>
        <Tooltip label="Tutup mini player" side="top">
          <button
            type="button"
            aria-label="Tutup mini player"
            onClick={onClose}
            className="flex h-6 w-6 items-center justify-center rounded-full text-secondary transition-colors duration-200 hover:bg-ink/10 hover:text-ink"
          >
            <CloseIcon className="kinetic-icon kinetic-close h-3 w-3" />
          </button>
        </Tooltip>
      </div>
      <div className="mt-2 flex items-center gap-2.5">
        <Cover src={track?.coverUrl || track?.thumbnail} videoId={track?.videoId} alt="" className="h-11 w-11 rounded-md" logoClassName="h-5 w-5" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-bold text-ink">{track?.title || 'Belum ada lagu'}</span>
          <span className="block truncate text-[11px] text-secondary">{track?.artist || '—'}</span>
        </span>
      </div>
      <div className="mt-2 flex items-center justify-center gap-5">
        <Tooltip label={isPlaying ? 'Jeda' : 'Putar'} side="top">
          <button
            type="button"
            aria-label={isPlaying ? 'Jeda' : 'Putar'}
            onClick={togglePlay}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-ink text-canvas transition-transform duration-200 hover:scale-105 active:scale-95"
          >
            {isLoading ? (
              <SpinnerIcon className="h-4 w-4 animate-spin" />
            ) : isPlaying ? (
              <PauseIcon className="h-3.5 w-3.5" />
            ) : (
              <PlayIcon className="h-3.5 w-3.5 translate-x-[1px]" />
            )}
          </button>
        </Tooltip>
        <Tooltip label="Lagu berikutnya" side="top">
          <button
            type="button"
            aria-label="Lagu berikutnya"
            onClick={() => next()}
            className="flex h-8 w-8 items-center justify-center rounded-full text-secondary transition-colors duration-200 hover:text-ink"
          >
            <NextIcon className="h-4 w-4" />
          </button>
        </Tooltip>
      </div>
    </div>
  )
}

/**
 * Seekbar mengikuti store progres di luar React agar `timeupdate` tidak
 * merender ulang tombol-tombol bermotion di PlayerBar.
 */
function SeekBar({ duration }: { duration: number }) {
  const seek = usePlayerStore((state) => state.seek)
  const position = useProgressTime()
  const bufferedRatio = useProgressBuffered()
  const seekRef = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState(false)
  const [preview, setPreview] = useState<number | null>(null)

  const ratioFromX = (clientX: number) => {
    const rect = seekRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0) return 0
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
  }

  const startSeek = (clientX: number) => {
    if (!duration) return
    const value = ratioFromX(clientX) * duration
    setPreview(value)
    seek(value)
  }

  const current = preview ?? Math.min(position, duration)
  const progress = duration > 0 ? Math.max(0, Math.min(100, (current / duration) * 100)) : 0
  const buffered = Math.max(progress, Math.min(100, bufferedRatio * 100))

  return (
    <div className="flex w-full items-center gap-2">
      <span className="w-10 shrink-0 text-right text-[11px] tabular-nums text-secondary">{formatTime(current)}</span>
      <div
        ref={seekRef}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          setDragging(true)
          startSeek(event.clientX)
        }}
        onPointerMove={(event) => {
          if (dragging) startSeek(event.clientX)
        }}
        onPointerUp={(event) => {
          if (dragging) {
            setPreview(null)
            setDragging(false)
            event.currentTarget.releasePointerCapture(event.pointerId)
          }
        }}
        onPointerCancel={() => {
          setPreview(null)
          setDragging(false)
        }}
        role="slider"
        tabIndex={0}
        aria-label="Posisi lagu"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(current)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault()
            event.stopPropagation()
            seek(usePlayerStore.getState().currentTime + (event.key === 'ArrowLeft' ? -5 : 5))
          }
        }}
        className="group relative h-4 min-w-0 flex-1 cursor-pointer touch-none"
      >
        <div className="absolute left-0 right-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-ink/15">
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-ink/30 transition-[width] duration-300"
            style={{ width: `${buffered}%` }}
          />
          <div
            className={`absolute inset-y-0 left-0 rounded-full transition-colors duration-200 group-hover:bg-accent ${dragging ? 'bg-accent' : 'bg-ink'}`}
            style={{ width: `${progress}%` }}
          />
        </div>
        <span
          className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink opacity-0 shadow-[0_1px_6px_rgba(0,0,0,0.55)] transition-opacity duration-200 group-hover:opacity-100"
          style={{ left: `${progress}%`, opacity: dragging ? 1 : undefined }}
        />
      </div>
      <span className="w-10 shrink-0 text-[11px] tabular-nums text-secondary">{formatTime(duration)}</span>
    </div>
  )
}

export default function PlayerBar() {
  const navigate = useNavigate()
  const location = useLocation()
  const track = usePlayerStore(selectCurrentTrack)
  const isPlaying = usePlayerStore((state) => state.isPlaying)
  const isLoading = usePlayerStore((state) => state.isLoading)
  const loadingPhase = usePlayerStore((state) => state.loadingPhase)
  const loadingStalled = usePlayerStore((state) => state.loadingStalled)
  const playbackError = usePlayerStore((state) => state.playbackError)
  const duration = usePlayerStore((state) => state.duration)
  const volume = usePlayerStore((state) => state.volume)
  const muted = usePlayerStore((state) => state.muted)
  const shuffle = usePlayerStore((state) => state.shuffle)
  const repeat = usePlayerStore((state) => state.repeat)
  const panelMode = usePlayerStore((state) => state.panelMode)
  const panelOpen = usePlayerStore((state) => state.panelOpen)
  const liked = usePlayerStore((state) => state.liked)
  const sleepMode = usePlayerStore((state) => state.sleepTimerMode)
  const setSleepTimer = usePlayerStore((state) => state.setSleepTimer)
  const clearSleepTimer = usePlayerStore((state) => state.clearSleepTimer)

  const togglePlay = usePlayerStore((state) => state.togglePlay)
  const previous = usePlayerStore((state) => state.previous)
  const next = usePlayerStore((state) => state.next)
  const setVolume = usePlayerStore((state) => state.setVolume)
  const toggleMute = usePlayerStore((state) => state.toggleMute)
  const toggleShuffle = usePlayerStore((state) => state.toggleShuffle)
  const cycleRepeat = usePlayerStore((state) => state.cycleRepeat)
  const toggleLike = usePlayerStore((state) => state.toggleLike)
  const setPanel = usePlayerStore((state) => state.setPanel)
  const closePanel = usePlayerStore((state) => state.closePanel)

  const optionsTriggerRef = useRef<HTMLButtonElement>(null)
  const [fullscreen, setFullscreen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [pipOpen, setPipOpen] = useState(false)
  const sleep = useSleepCountdown()
  const overlayOpen = useLyricsOverlayOpen()
  const total = Math.max(duration || 0, track?.duration || 0)
  const isLiked = track ? liked.some((item) => item.id === track.id) : false
  const level = volumeLevel(muted, volume)
  const panelIs = (mode: PanelMode) => panelOpen && panelMode === mode
  const timerActive = sleepMode !== 'off'

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  const togglePanelMode = (mode: PanelMode) => {
    if (panelIs(mode)) closePanel()
    else setPanel(mode)
  }

  const openArtist = () => {
    if (!track) return
    const target = track.channelId || track.artist
    navigate(`/app/artist/${encodeURIComponent(target)}?name=${encodeURIComponent(track.artist)}`)
  }

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void document.documentElement.requestFullscreen?.()
  }

  const lyricsOpen = location.pathname.startsWith('/app/lyrics')

  const toggleLyricsView = () => {
    if (lyricsOpen) {
      const index = window.history.state?.idx
      if (typeof index === 'number' && index > 0) navigate(-1)
      else navigate('/app')
    } else {
      navigate('/app/lyrics')
    }
  }

  const openLyricsFullscreen = () => navigate('/app/lyrics/layar-penuh')

  const toggleFloatingLyrics = () => {
    void toggleLyricsOverlay().catch(() => {})
  }

  const retryCurrentLoad = () => {
    const state = usePlayerStore.getState()
    state.setLoadingStalled(false)
    state.setPlaybackError(null)
    audioEngine.retryCurrentLoad()
  }

  const skipStalledTrack = () => {
    usePlayerStore.getState().setLoadingStalled(false)
    next(false)
  }

  return (
    <>
      {pipOpen && <PiPWindow onClose={() => setPipOpen(false)} />}
      <footer className="relative z-30 flex h-[84px] shrink-0 items-center justify-between gap-6 bg-canvas px-4">
        {playbackError && (
          <div
            role="alert"
            className="absolute -top-10 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-elevated px-3 py-1.5 text-[11px] font-semibold text-secondary shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
          >
            <span>{playbackError}</span>
            <button
              type="button"
              onClick={retryCurrentLoad}
              className="rounded-full bg-ink px-2.5 py-1 text-[11px] font-bold text-canvas transition-transform duration-200 hover:scale-[1.03] active:scale-95"
            >
              Coba Lagi
            </button>
            <button
              type="button"
              aria-label="Tutup pesan"
              onClick={() => usePlayerStore.getState().setPlaybackError(null)}
              className="flex h-5 w-5 items-center justify-center rounded-full text-secondary transition-colors duration-200 hover:bg-hover hover:text-ink"
            >
              <CloseIcon className="h-3 w-3" />
            </button>
          </div>
        )}
        {!playbackError && isLoading && !loadingStalled && (
          <div
            role="status"
            className="absolute -top-10 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-elevated px-3 py-1.5 text-[11px] font-semibold text-secondary shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
          >
            <span>{loadingPhase === 'resolving' ? 'Menyiapkan sumber...' : 'Memuat audio...'}</span>
          </div>
        )}
        {!playbackError && isLoading && loadingStalled && (
          <div
            role="status"
            className="absolute -top-10 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-elevated px-3 py-1.5 text-[11px] font-semibold text-secondary shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
          >
            <span>Streaming lambat…</span>
            <button
              type="button"
              onClick={retryCurrentLoad}
              className="rounded-full bg-ink px-2.5 py-1 text-[11px] font-bold text-canvas transition-transform duration-200 hover:scale-[1.03] active:scale-95"
            >
              Coba Lagi
            </button>
            <button
              type="button"
              onClick={skipStalledTrack}
              className="rounded-full bg-hover px-2.5 py-1 text-[11px] font-bold text-ink transition-colors duration-200 hover:bg-ink/10"
            >
              Lewati
            </button>
          </div>
        )}
        <div className="flex w-[26%] min-w-[180px] max-w-[280px] items-center gap-3">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={track?.id || 'empty'}
              variants={trackSwapVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              className="flex min-w-0 items-center gap-3 overflow-hidden"
            >
              <Tooltip label="Tampilan lagu saat ini" side="top">
                <motion.button
                  type="button"
                  aria-label="Buka tampilan lagu saat ini"
                  onClick={() => setPanel('info')}
                  className="rounded-md"
                  {...controlTap}
                >
                  <Cover src={track?.coverUrl || track?.thumbnail} videoId={track?.videoId} alt="" className="h-12 w-12 rounded-md 2xl:h-14 2xl:w-14" logoClassName="h-7 w-7" />
                </motion.button>
              </Tooltip>
              <div className="min-w-0">
                <div className="flex min-w-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPanel('info')}
                    className="block max-w-full cursor-pointer truncate text-left text-sm font-medium text-ink hover:underline"
                  >
                    {track?.title || 'Belum ada lagu'}
                  </button>
                  {track?.hiRes && (
                    <span className="shrink-0 rounded-full bg-accent/15 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.08em] text-accent">Hi-Res</span>
                  )}
                  {!track?.hiRes && track?.lossless && (
                    <span className="shrink-0 rounded-full bg-white/10 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.08em] text-secondary">Lossless</span>
                  )}
                  {track?.localId && !track.lossless && (
                    <span className="shrink-0 rounded-full bg-white/10 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.08em] text-secondary">Lokal</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={openArtist}
                  className="mt-0.5 block max-w-full cursor-pointer truncate text-left text-xs text-secondary transition-colors duration-200 hover:text-ink hover:underline"
                >
                  {track?.artist || 'Pilih lagu untuk mulai mendengar'}
                </button>
              </div>
            </motion.div>
          </AnimatePresence>
          {track && (
            <>
              <Tooltip label={isLiked ? 'Tersimpan di Disukai' : 'Tambah ke Disukai'} side="top">
                <motion.button
                  type="button"
                  aria-label={isLiked ? 'Hapus dari Disukai' : 'Tambah ke Disukai'}
                  onClick={() => toggleLike(track)}
                  className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors duration-200 ${
                    isLiked ? 'text-accent' : 'text-secondary hover:text-ink'
                  }`}
                  {...controlTap}
                >
                  {isLiked ? <CheckIcon className="h-4 w-4" /> : <PlusIcon className="h-4 w-4" />}
                </motion.button>
              </Tooltip>
              <TrackMenu track={track} label={`Opsi lagu: ${track.title}`} />
            </>
          )}
        </div>

        <div className="mx-auto flex w-full min-w-0 max-w-[540px] flex-1 flex-col items-center gap-1.5 px-2">
          <div className="flex items-center justify-center gap-2 2xl:gap-4">
            <div className="relative flex h-8 w-8 items-center justify-center">
              <Tooltip label={shuffle ? 'Matikan urutan acak' : 'Aktifkan urutan acak'} side="top">
                <motion.button
                  type="button"
                  aria-label={shuffle ? 'Matikan urutan acak' : 'Aktifkan urutan acak'}
                  onClick={toggleShuffle}
                  className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-200 hover:bg-ink/[0.08] ${
                    shuffle ? 'text-accent' : 'text-secondary hover:text-ink'
                  }`}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.9 }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                >
                  <ShuffleIcon className="kinetic-icon kinetic-shuffle h-[17px] w-[17px]" />
                </motion.button>
              </Tooltip>
              {shuffle && <span className="absolute -bottom-0.5 h-1 w-1 rounded-full bg-accent" />}
            </div>
            <Tooltip label="Lagu sebelumnya" side="top">
              <motion.button
                type="button"
                aria-label="Lagu sebelumnya"
                onClick={previous}
                className="flex h-8 w-8 items-center justify-center rounded-full text-secondary transition-colors duration-200 hover:text-ink"
                {...controlTap}
              >
                <PrevIcon className="kinetic-icon kinetic-skip-back h-[18px] w-[18px]" />
              </motion.button>
            </Tooltip>
            <Tooltip label={isPlaying ? 'Jeda' : 'Putar'} side="top">
              <motion.button
                type="button"
                aria-label={isPlaying ? 'Jeda' : 'Putar'}
                onClick={togglePlay}
                className="group/play relative flex h-8 w-8 items-center justify-center rounded-full bg-ink text-canvas"
                {...primaryControl}
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-1 rounded-full bg-white/25 opacity-0 blur-md transition-opacity duration-200 group-hover/play:opacity-100"
                />
                {isLoading ? (
                  <SpinnerIcon className="relative h-[18px] w-[18px] animate-spin" />
                ) : isPlaying ? (
                  <PauseIcon className="relative h-4 w-4" />
                ) : (
                  <PlayIcon className="relative h-4 w-4 translate-x-[1px]" />
                )}
              </motion.button>
            </Tooltip>
            <Tooltip label="Lagu berikutnya" side="top">
              <motion.button
                type="button"
                aria-label="Lagu berikutnya"
                onClick={() => next()}
                className="flex h-8 w-8 items-center justify-center rounded-full text-secondary transition-colors duration-200 hover:text-ink"
                {...controlTap}
              >
                <NextIcon className="kinetic-icon kinetic-skip-forward h-[18px] w-[18px]" />
              </motion.button>
            </Tooltip>
            <div className="relative flex h-8 w-8 items-center justify-center">
              <Tooltip label={`Ulangi: ${repeat === 'off' ? 'mati' : repeat === 'all' ? 'semua' : 'satu lagu'}`} side="top">
                <motion.button
                  type="button"
                  aria-label={`Ulangi: ${repeat === 'off' ? 'mati' : repeat === 'all' ? 'semua' : 'satu lagu'}`}
                  onClick={cycleRepeat}
                  className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-200 hover:bg-ink/[0.08] ${
                    repeat !== 'off' ? 'text-accent' : 'text-secondary hover:text-ink'
                  }`}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.9 }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                >
                  {repeat === 'one' ? <RepeatOneIcon className="kinetic-icon kinetic-repeat h-[17px] w-[17px]" /> : <RepeatIcon className="kinetic-icon kinetic-repeat h-[17px] w-[17px]" />}
                </motion.button>
              </Tooltip>
              {repeat !== 'off' && <span className="absolute -bottom-0.5 h-1 w-1 rounded-full bg-accent" />}
            </div>
          </div>

          <SeekBar duration={total} />
        </div>

        <div className="flex w-[26%] min-w-[280px] max-w-[290px] shrink-0 items-center justify-end gap-2 text-secondary">
          <Tooltip label={lyricsOpen ? 'Tutup lirik' : 'Buka lirik'} side="top">
            <motion.button
              type="button"
              aria-label={lyricsOpen ? 'Tutup lirik' : 'Buka lirik'}
              onClick={toggleLyricsView}
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors duration-200 hover:bg-ink/[0.08] hover:text-ink ${
                lyricsOpen ? 'text-accent' : ''
              }`}
              {...iconNudge}
            >
              <MicIcon className="h-[17px] w-[17px]" />
            </motion.button>
          </Tooltip>

          <div className="relative flex h-8 w-8 shrink-0 items-center justify-center">
            <Tooltip label="Antrean" side="top">
              <motion.button
                type="button"
                aria-label="Antrean"
                onClick={() => togglePanelMode('queue')}
                className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-200 hover:bg-ink/[0.08] ${
                  panelIs('queue') ? 'text-accent' : 'hover:text-ink'
                }`}
                {...controlTap}
              >
                <QueueIcon className="h-[17px] w-[17px]" />
              </motion.button>
            </Tooltip>
            {panelIs('queue') && <span className="absolute -bottom-0.5 h-1 w-1 rounded-full bg-accent" />}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <Tooltip label={volumeLabels[level]} side="top">
              <button
                type="button"
                aria-label={muted ? 'Nyalakan suara' : 'Matikan suara'}
                onClick={toggleMute}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors duration-200 hover:bg-ink/[0.08] hover:text-ink"
              >
                {level === 0 ? (
                  <VolumeOffIcon className="h-[17px] w-[17px]" />
                ) : (
                  <VolumeLevelIcon className="h-[17px] w-[17px]" level={level} />
                )}
              </button>
            </Tooltip>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={muted ? 0 : volume}
              onChange={(event) => setVolume(Number(event.target.value))}
              aria-label="Volume"
              style={{ '--soniv-fill': `${muted ? 0 : volume * 100}%` } as CSSProperties}
              className="soniv-range w-20 shrink-0"
            />
          </div>

          <div className="relative flex h-8 w-8 shrink-0 items-center justify-center">
            <Tooltip label="Opsi pemutar" side="top" disabled={menuOpen}>
              <button
                ref={optionsTriggerRef}
                type="button"
                aria-label="Opsi pemutar"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((value) => !value)}
                className={`group/menu relative flex h-8 w-8 items-center justify-center rounded-full transition-[color,scale] duration-200 ${
                  menuOpen ? 'text-ink shadow-[0_0_0_1px_rgba(255,255,255,0.08)]' : 'hover:text-ink'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 rounded-full bg-ink/[0.08] transition-[opacity,scale] duration-200 ${
                    menuOpen ? 'scale-100 opacity-100' : 'scale-90 opacity-0 group-hover/menu:scale-100 group-hover/menu:opacity-100'
                  }`}
                />
                <MoreIcon className="kinetic-icon kinetic-more relative h-[18px] w-[18px]" />
              </button>
            </Tooltip>
            {(timerActive || overlayOpen) && (
              <span className="pointer-events-none absolute -bottom-0.5 h-1 w-1 rounded-full bg-accent" aria-hidden="true" />
            )}
            <PortalMenu
              open={menuOpen}
              anchorRef={optionsTriggerRef}
              onClose={() => setMenuOpen(false)}
              label="Opsi pemutar"
              width={256}
              align="end"
              className="max-h-[calc(100dvh-140px)]"
            >
                <div className="flex items-center justify-between gap-2 px-3 py-2">
                  <p className="soniv-text-eyebrow text-muted">Timer Tidur</p>
                  {timerActive && (
                    <span className="text-[10px] font-bold tabular-nums text-accent">{sleep.label || 'Akhir lagu'}</span>
                  )}
                </div>
                {SLEEP_MENU.map((option) => {
                  const active = sleepMode === option.id
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => {
                        if (option.id === 'off') clearSleepTimer()
                        else setSleepTimer(option.id)
                        setMenuOpen(false)
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors duration-200 hover:bg-ink/10 ${
                        active ? 'text-accent' : 'text-secondary hover:text-ink'
                      }`}
                    >
                      <span>{option.label}</span>
                      {active && <CheckIcon className="h-3.5 w-3.5" />}
                    </button>
                  )
                })}
                <div className="my-1 h-[1px] w-full bg-ink/10" />
                {isDesktopApp && (
                  <button
                    type="button"
                    onClick={() => { setMenuOpen(false); toggleFloatingLyrics() }}
                    className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors duration-200 hover:bg-ink/10 hover:text-ink ${
                      overlayOpen ? 'text-accent' : 'text-secondary'
                    }`}
                  >
                    <LyricsIcon className="h-4 w-4" />
                    <span className="flex-1">Lirik mengambang</span>
                    {overlayOpen && <CheckIcon className="h-3.5 w-3.5" />}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => { setMenuOpen(false); toggleFullscreen() }}
                  className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors duration-200 hover:bg-ink/10 hover:text-ink ${
                    fullscreen ? 'text-accent' : 'text-secondary'
                  }`}
                >
                  {fullscreen ? <MinimizeIcon className="h-4 w-4" /> : <MaximizeIcon className="h-4 w-4" />}
                  <span className="flex-1">{fullscreen ? 'Keluar layar penuh jendela' : 'Layar penuh jendela'}</span>
                  {fullscreen && <CheckIcon className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => { setMenuOpen(false); setPipOpen((value) => !value) }}
                  className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors duration-200 hover:bg-ink/10 hover:text-ink ${
                    pipOpen ? 'text-accent' : 'text-secondary'
                  }`}
                >
                  <MiniplayerIcon className="h-4 w-4" />
                  <span className="flex-1">{pipOpen ? 'Tutup mini player' : 'Mini player'}</span>
                  {pipOpen && <CheckIcon className="h-3.5 w-3.5" />}
                </button>
                <div className="my-1 h-[1px] w-full bg-ink/10" />
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    if (isDesktopApp) openSettingsModal('equalizer')
                    else navigate('/app/settings#audio')
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-secondary transition-colors duration-200 hover:bg-ink/10 hover:text-ink"
                >
                  <SettingsIcon className="h-4 w-4" />
                  <span className="flex-1">Equalizer</span>
                </button>
            </PortalMenu>
          </div>

          <Tooltip label="Lirik layar penuh" side="top">
            <button
              type="button"
              aria-label="Lirik layar penuh"
              onClick={openLyricsFullscreen}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors duration-200 hover:bg-ink/[0.08] hover:text-ink"
            >
              <MaximizeIcon className="h-[17px] w-[17px]" />
            </button>
          </Tooltip>
        </div>
      </footer>
    </>
  )
}
