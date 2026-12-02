import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { selectCurrentTrack, usePlayerStore, type PanelMode } from '../store/playerStore'
import { useProgressBuffered, useProgressTime } from '../player/playbackProgress'
import { isDesktopApp } from '../lib/api'
import { formatTime } from '../lib/format'
import { openSettingsModal } from '../lib/modalEvents'
import { controlTap, trackSwapVariants } from '../lib/motion'
import type { SleepTimerMode } from '../../../shared/types'
import {
  CheckIcon,
  ClockIcon,
  CloseIcon,
  ConnectDeviceIcon,
  LockIcon,
  LyricsIcon,
  MaximizeIcon,
  MicIcon,
  MiniplayerIcon,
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
import {
  setLyricsOverlayClickthrough,
  toggleLyricsOverlay,
  useLyricsOverlaySettings,
} from '../lib/lyricsOverlay'
import { Cover } from './Media'
import { useSleepCountdown } from './AudioControls'
import Tooltip from './Tooltip'
import TrackMenu from './TrackMenu'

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
    <div className="animate-pop-in fixed bottom-[96px] right-4 z-50 w-64 rounded-xl bg-[#282828] p-3 shadow-[0_16px_40px_rgba(0,0,0,0.7)]">
      <div className="flex items-center justify-between gap-2">
        <span className="soniv-text-eyebrow text-[#B3B3B3]">Mini player</span>
        <Tooltip label="Tutup mini player" side="top">
          <button
            type="button"
            aria-label="Tutup mini player"
            onClick={onClose}
            className="flex h-6 w-6 items-center justify-center rounded-full text-[#B3B3B3] transition-colors duration-200 hover:bg-white/10 hover:text-white"
          >
            <CloseIcon className="h-3 w-3" />
          </button>
        </Tooltip>
      </div>
      <div className="mt-2 flex items-center gap-2.5">
        <Cover src={track?.coverUrl || track?.thumbnail} videoId={track?.videoId} alt="" className="h-11 w-11 rounded-md" logoClassName="h-5 w-5" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-bold text-white">{track?.title || 'Belum ada lagu'}</span>
          <span className="block truncate text-[11px] text-[#B3B3B3]">{track?.artist || '—'}</span>
        </span>
      </div>
      <div className="mt-2 flex items-center justify-center gap-5">
        <Tooltip label={isPlaying ? 'Jeda' : 'Putar'} side="top">
          <button
            type="button"
            aria-label={isPlaying ? 'Jeda' : 'Putar'}
            onClick={togglePlay}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-black transition-transform duration-200 hover:scale-105 active:scale-95"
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
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#B3B3B3] transition-colors duration-200 hover:text-white"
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
      <span className="w-10 text-right text-[11px] tabular-nums text-[#A7A7A7]">{formatTime(current)}</span>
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
        className="group relative h-4 flex-1 cursor-pointer touch-none"
      >
        <div className="absolute left-0 right-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white/15">
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-white/30 transition-[width] duration-300"
            style={{ width: `${buffered}%` }}
          />
          <div
            className={`absolute inset-y-0 left-0 rounded-full transition-colors duration-200 group-hover:bg-[#25F16B] ${dragging ? 'bg-[#25F16B]' : 'bg-white'}`}
            style={{ width: `${progress}%` }}
          />
        </div>
        <span
          className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white opacity-0 shadow-[0_1px_6px_rgba(0,0,0,0.55)] transition-opacity duration-200 group-hover:opacity-100"
          style={{ left: `${progress}%`, opacity: dragging ? 1 : undefined }}
        />
      </div>
      <span className="w-10 text-[11px] tabular-nums text-[#A7A7A7]">{formatTime(duration)}</span>
    </div>
  )
}

export default function PlayerBar() {
  const navigate = useNavigate()
  const track = usePlayerStore(selectCurrentTrack)
  const isPlaying = usePlayerStore((state) => state.isPlaying)
  const isLoading = usePlayerStore((state) => state.isLoading)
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

  const menuRef = useRef<HTMLDivElement>(null)
  const [fullscreen, setFullscreen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [pipOpen, setPipOpen] = useState(false)
  const sleep = useSleepCountdown()
  const { settings: overlaySettings, update: updateOverlaySettings } = useLyricsOverlaySettings()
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

  useEffect(() => {
    if (!menuOpen) return
    const onPointerDown = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen])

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

  const toggleFloatingLyrics = () => {
    void toggleLyricsOverlay().catch(() => {})
  }

  const unlockFloatingLyrics = () => {
    updateOverlaySettings({ locked: false })
    void setLyricsOverlayClickthrough(false).catch(() => {})
  }

  return (
    <>
      {pipOpen && <PiPWindow onClose={() => setPipOpen(false)} />}
      <footer className="relative z-30 grid h-[84px] shrink-0 grid-cols-[minmax(180px,1fr)_minmax(280px,1.4fr)_minmax(180px,1fr)] items-center gap-3 bg-black px-3 2xl:px-4">
        <div className="flex min-w-0 items-center gap-3 overflow-hidden">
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
                <button
                  type="button"
                  onClick={() => setPanel('info')}
                  className="block max-w-full cursor-pointer truncate text-left text-sm font-medium text-white hover:underline"
                >
                  {track?.title || 'Belum ada lagu'}
                </button>
                <button
                  type="button"
                  onClick={openArtist}
                  className="mt-0.5 block max-w-full cursor-pointer truncate text-left text-xs text-[#B3B3B3] transition-colors duration-200 hover:text-white hover:underline"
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
                    isLiked ? 'text-accent' : 'text-[#B3B3B3] hover:text-white'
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

        <div className="mx-auto flex w-full min-w-0 max-w-[620px] flex-col items-center gap-1.5 overflow-hidden">
          <div className="flex items-center justify-center gap-2 2xl:gap-4">
            <div className="relative flex h-8 w-8 items-center justify-center">
              <Tooltip label={shuffle ? 'Matikan urutan acak' : 'Aktifkan urutan acak'} side="top">
                <motion.button
                  type="button"
                  aria-label={shuffle ? 'Matikan urutan acak' : 'Aktifkan urutan acak'}
                  onClick={toggleShuffle}
                  className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-200 hover:bg-white/[0.08] ${
                    shuffle ? 'text-accent' : 'text-[#B3B3B3] hover:text-white'
                  }`}
                  {...controlTap}
                >
                  <ShuffleIcon className="h-[17px] w-[17px]" />
                </motion.button>
              </Tooltip>
              {shuffle && <span className="absolute -bottom-0.5 h-1 w-1 rounded-full bg-accent" />}
            </div>
            <Tooltip label="Lagu sebelumnya" side="top">
              <motion.button
                type="button"
                aria-label="Lagu sebelumnya"
                onClick={previous}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#B3B3B3] transition-colors duration-200 hover:text-white"
                {...controlTap}
              >
                <PrevIcon className="h-[18px] w-[18px]" />
              </motion.button>
            </Tooltip>
            <Tooltip label={isPlaying ? 'Jeda' : 'Putar'} side="top">
              <motion.button
                type="button"
                aria-label={isPlaying ? 'Jeda' : 'Putar'}
                onClick={togglePlay}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-black"
                {...controlTap}
              >
                {isLoading ? (
                  <SpinnerIcon className="h-[18px] w-[18px] animate-spin" />
                ) : isPlaying ? (
                  <PauseIcon className="h-4 w-4" />
                ) : (
                  <PlayIcon className="h-4 w-4 translate-x-[1px]" />
                )}
              </motion.button>
            </Tooltip>
            <Tooltip label="Lagu berikutnya" side="top">
              <motion.button
                type="button"
                aria-label="Lagu berikutnya"
                onClick={() => next()}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#B3B3B3] transition-colors duration-200 hover:text-white"
                {...controlTap}
              >
                <NextIcon className="h-[18px] w-[18px]" />
              </motion.button>
            </Tooltip>
            <div className="relative flex h-8 w-8 items-center justify-center">
              <Tooltip label={`Ulangi: ${repeat === 'off' ? 'mati' : repeat === 'all' ? 'semua' : 'satu lagu'}`} side="top">
                <motion.button
                  type="button"
                  aria-label={`Ulangi: ${repeat === 'off' ? 'mati' : repeat === 'all' ? 'semua' : 'satu lagu'}`}
                  onClick={cycleRepeat}
                  className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-200 hover:bg-white/[0.08] ${
                    repeat !== 'off' ? 'text-accent' : 'text-[#B3B3B3] hover:text-white'
                  }`}
                  {...controlTap}
                >
                  {repeat === 'one' ? <RepeatOneIcon className="h-[17px] w-[17px]" /> : <RepeatIcon className="h-[17px] w-[17px]" />}
                </motion.button>
              </Tooltip>
              {repeat !== 'off' && <span className="absolute -bottom-0.5 h-1 w-1 rounded-full bg-accent" />}
            </div>
          </div>

          <SeekBar duration={total} />
        </div>

        <div className="relative flex min-w-0 items-center justify-end gap-1.5 text-[#B3B3B3] 2xl:gap-2">
          <div className="flex min-w-0 items-center justify-end gap-1.5 overflow-hidden 2xl:gap-2">
          <div className="relative hidden h-8 w-8 shrink-0 items-center justify-center lg:flex">
            <Tooltip label="Tampilan lagu saat ini" side="top">
              <motion.button
                type="button"
                aria-label="Tampilan lagu saat ini"
                onClick={() => togglePanelMode('info')}
                className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-200 hover:bg-white/[0.08] ${
                  panelIs('info') ? 'text-accent' : 'hover:text-white'
                }`}
                {...controlTap}
              >
                <svg viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="currentColor" aria-hidden="true">
                  <rect x="3.5" y="4" width="17" height="16" rx="2" />
                  <rect x="5.5" y="6" width="9" height="12" rx="1" fill="#121212" />
                </svg>
              </motion.button>
            </Tooltip>
            {panelIs('info') && <span className="absolute -bottom-0.5 h-1 w-1 rounded-full bg-accent" />}
          </div>
          <Tooltip label="Lirik layar penuh" side="top" wrapperClassName="hidden xl:inline-flex">
            <motion.button
              type="button"
              aria-label="Lirik layar penuh"
              onClick={() => navigate('/app/lyrics')}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors duration-200 hover:bg-white/[0.08] hover:text-white"
              {...controlTap}
            >
              <MicIcon className="h-[17px] w-[17px]" />
            </motion.button>
          </Tooltip>
          {isDesktopApp && (
            <Tooltip label="Lirik mengambang" side="top" wrapperClassName="hidden xl:inline-flex">
              <motion.button
                type="button"
                aria-label="Lirik mengambang"
                onClick={toggleFloatingLyrics}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors duration-200 hover:bg-white/[0.08] hover:text-white"
                {...controlTap}
              >
                <LyricsIcon className="h-[17px] w-[17px]" />
              </motion.button>
            </Tooltip>
          )}
          <div className="relative hidden h-8 w-8 shrink-0 items-center justify-center lg:flex">
            <Tooltip label="Antrean" side="top">
              <motion.button
                type="button"
                aria-label="Antrean"
                onClick={() => togglePanelMode('queue')}
                className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-200 hover:bg-white/[0.08] ${
                  panelIs('queue') ? 'text-accent' : 'hover:text-white'
                }`}
                {...controlTap}
              >
                <QueueIcon className="h-[17px] w-[17px]" />
              </motion.button>
            </Tooltip>
            {panelIs('queue') && <span className="absolute -bottom-0.5 h-1 w-1 rounded-full bg-accent" />}
          </div>
          <div className="relative hidden h-8 w-8 shrink-0 items-center justify-center xl:flex">
            <Tooltip label="Hubungkan ke perangkat" side="top">
              <motion.button
                type="button"
                aria-label="Hubungkan ke perangkat"
                aria-expanded={panelIs('connect')}
                onClick={() => togglePanelMode('connect')}
                className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-200 hover:bg-white/[0.08] ${
                  panelIs('connect') ? 'text-[#25F16B]' : 'hover:text-white'
                }`}
                {...controlTap}
              >
                <ConnectDeviceIcon className="h-[18px] w-[18px]" />
              </motion.button>
            </Tooltip>
            {panelIs('connect') && <span className="absolute -bottom-0.5 w-1 h-1 rounded-full bg-[#25F16B]" />}
          </div>

          {isDesktopApp && overlaySettings.locked && (
            <Tooltip label="Buka kunci Floating Lyrics (Ctrl+Alt+L)" side="top">
              <button
                type="button"
                aria-label="Buka kunci Floating Lyrics (Ctrl+Alt+L)"
                onClick={unlockFloatingLyrics}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent/15 text-[#25F16B] transition-colors duration-200 hover:bg-accent hover:text-canvas"
              >
                <LockIcon className="h-4 w-4" />
              </button>
            </Tooltip>
          )}

          {timerActive && (
            <Tooltip label="Buka pengaturan timer" side="top" wrapperClassName="hidden lg:inline-flex">
              <button
                type="button"
                aria-label="Buka pengaturan timer"
                onClick={() =>
                  isDesktopApp
                    ? openSettingsModal('timer')
                    : navigate('/app/settings#timer')
                }
                className="flex shrink-0 items-center gap-1.5 rounded-full bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-semibold text-secondary transition-colors duration-200 hover:bg-white/[0.1] hover:text-white"
              >
                <ClockIcon className="h-3.5 w-3.5" />
                <span className="tabular-nums">{sleep.label || 'Akhir lagu'}</span>
              </button>
            </Tooltip>
          )}

          <div className="flex shrink-0 items-center gap-1">
            <Tooltip label={volumeLabels[level]} side="top">
              <button
                type="button"
                aria-label={muted ? 'Nyalakan suara' : 'Matikan suara'}
                onClick={toggleMute}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors duration-200 hover:bg-white/[0.08] hover:text-white"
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
              className="soniv-range w-20 shrink-0 2xl:w-24"
            />
          </div>
          <Tooltip label={pipOpen ? 'Tutup mini player' : 'Mini player'} side="top" wrapperClassName="hidden xl:inline-flex">
            <button
              type="button"
              aria-label={pipOpen ? 'Tutup mini player' : 'Buka mini player'}
              onClick={() => setPipOpen((value) => !value)}
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors duration-200 hover:bg-white/[0.08] ${
                pipOpen ? 'text-accent' : 'hover:text-white'
              }`}
            >
              <MiniplayerIcon className="h-[17px] w-[17px]" />
            </button>
          </Tooltip>
          </div>

          <div ref={menuRef} className="relative flex h-8 w-8 shrink-0 items-center justify-center">
            <Tooltip label="Opsi pemutar" side="top">
              <button
                type="button"
                aria-label="Opsi pemutar"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((value) => !value)}
                className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-200 hover:bg-white/[0.08] ${
                  menuOpen ? 'text-white' : 'hover:text-white'
                }`}
              >
                <MoreIcon className="h-[18px] w-[18px]" />
              </button>
            </Tooltip>
            {menuOpen && (
              <div data-overlay="true" className="animate-pop-in absolute bottom-11 right-0 z-50 w-60 rounded-xl bg-[#282828] p-2 shadow-[0_18px_44px_rgba(0,0,0,0.65)]">
                <p className="soniv-text-eyebrow px-3 py-2 text-muted">Timer Tidur</p>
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
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors duration-200 hover:bg-white/10 ${
                        active ? 'text-accent' : 'text-secondary hover:text-white'
                      }`}
                    >
                      <span>{option.label}</span>
                      {active && <CheckIcon className="h-3.5 w-3.5" />}
                    </button>
                  )
                })}
                <div className="my-1 h-[1px] w-full bg-white/10" />
                <p className="soniv-text-eyebrow px-3 py-2 text-muted xl:hidden">Pemutar</p>
                <button
                  type="button"
                  onClick={() => { setMenuOpen(false); togglePanelMode('info') }}
                  className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors duration-200 hover:bg-white/10 hover:text-white lg:hidden ${
                    panelIs('info') ? 'text-accent' : 'text-secondary'
                  }`}
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
                    <rect x="3.5" y="4" width="17" height="16" rx="2" />
                    <rect x="5.5" y="6" width="9" height="12" rx="1" fill="#121212" />
                  </svg>
                  Tampilan lagu
                </button>
                <button
                  type="button"
                  onClick={() => { setMenuOpen(false); togglePanelMode('queue') }}
                  className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors duration-200 hover:bg-white/10 hover:text-white lg:hidden ${
                    panelIs('queue') ? 'text-accent' : 'text-secondary'
                  }`}
                >
                  <QueueIcon className="h-4 w-4" /> Antrean
                </button>
                <button
                  type="button"
                  onClick={() => { setMenuOpen(false); navigate('/app/lyrics') }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-secondary transition-colors duration-200 hover:bg-white/10 hover:text-white xl:hidden"
                >
                  <MicIcon className="h-4 w-4" /> Lirik layar penuh
                </button>
                {isDesktopApp && (
                  <button
                    type="button"
                    onClick={() => { setMenuOpen(false); toggleFloatingLyrics() }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-secondary transition-colors duration-200 hover:bg-white/10 hover:text-white xl:hidden"
                  >
                    <LyricsIcon className="h-4 w-4" /> Lirik mengambang
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => { setMenuOpen(false); togglePanelMode('connect') }}
                  className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors duration-200 hover:bg-white/10 hover:text-white xl:hidden ${
                    panelIs('connect') ? 'text-accent' : 'text-secondary'
                  }`}
                >
                  <ConnectDeviceIcon className="h-4 w-4" /> Hubungkan ke perangkat
                </button>
                <button
                  type="button"
                  onClick={() => { setMenuOpen(false); setPipOpen((value) => !value) }}
                  className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors duration-200 hover:bg-white/10 hover:text-white xl:hidden ${
                    pipOpen ? 'text-accent' : 'text-secondary'
                  }`}
                >
                  <MiniplayerIcon className="h-4 w-4" /> {pipOpen ? 'Tutup mini player' : 'Mini player'}
                </button>
                <button
                  type="button"
                  onClick={() => { setMenuOpen(false); toggleFullscreen() }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-secondary transition-colors duration-200 hover:bg-white/10 hover:text-white xl:hidden"
                >
                  <MaximizeIcon className="h-4 w-4" /> {fullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
                </button>
                <div className="my-1 h-[1px] w-full bg-white/10" />
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    if (isDesktopApp) openSettingsModal('equalizer')
                    else navigate('/app/settings#audio')
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-secondary transition-colors duration-200 hover:bg-white/10 hover:text-white"
                >
                  <SettingsIcon className="h-4 w-4" /> Pengaturan Audio &amp; EQ
                </button>
              </div>
            )}
          </div>

          <Tooltip label={fullscreen ? 'Keluar layar penuh' : 'Layar penuh'} side="top" wrapperClassName="hidden xl:inline-flex">
            <button
              type="button"
              aria-label={fullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
              onClick={toggleFullscreen}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors duration-200 hover:bg-white/[0.08] hover:text-white"
            >
              <MaximizeIcon className="h-[17px] w-[17px]" />
            </button>
          </Tooltip>
        </div>
      </footer>
    </>
  )
}
