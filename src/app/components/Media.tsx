import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Link, useNavigate } from 'react-router-dom'
import { cardVariants, primaryControl, staggerContainer } from '../lib/motion'
import type { ApiTrack as Track } from '../../../shared/types'
import SonivLogo from '../../components/SonivLogo'
import { artworkFallbackChain, playlistCollageCovers, squareCropClass, youtubeArtwork } from '../lib/artwork'
import { formatTime } from '../lib/format'
import { setDraggedTrack } from '../lib/dragTrack'
import { useVirtualRows } from '../hooks/useVirtualRows'
import { queueResolveTrackCover, trackHasResolvedCover } from '../player/resolveTrack'
import { selectCurrentTrack, usePlayerStore, type LocalPlaylist } from '../store/playerStore'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  HeartIcon,
  PauseIcon,
  PlayIcon,
  SpinnerIcon,
  TrashIcon,
} from './AppIcons'
import { openTrackContextMenu } from './ContextMenu'
import TrackMenu from './TrackMenu'
import Tooltip from './Tooltip'

type CoverProps = {
  src?: string
  alt: string
  className?: string
  logoClassName?: string
  fallbackSrc?: string
  videoId?: string
}

export function Cover({
  src,
  alt,
  className = 'h-12 w-12',
  logoClassName = 'h-6 w-6',
  fallbackSrc,
  videoId,
}: CoverProps) {
  const chain = useMemo(
    () => artworkFallbackChain(src, videoId, fallbackSrc),
    [src, videoId, fallbackSrc],
  )
  const [step, setStep] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const chainKey = chain.join('|')
  const previousChain = useRef(chainKey)
  if (previousChain.current !== chainKey) {
    previousChain.current = chainKey
    setStep(0)
    setLoaded(false)
  }

  const shown = chain[step] ?? ''
  const failed = step >= chain.length
  const previousShown = useRef(shown)
  if (previousShown.current !== shown) {
    previousShown.current = shown
    setLoaded(false)
  }
  const logo = <SonivLogo size={undefined} className={logoClassName} />

  return (
    <div className={`relative shrink-0 overflow-hidden bg-elevated ${className}`}>
      {shown && !failed ? (
        <>
          <span className="absolute inset-0 flex items-center justify-center text-accent/50" aria-hidden="true">{logo}</span>
          <img
            key={shown}
            src={shown}
            alt={alt}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={() => setLoaded(true)}
            onError={() => setStep((value) => value + 1)}
            className={`relative h-full w-full object-cover transition-opacity duration-300 ${squareCropClass(shown)} ${loaded ? 'opacity-100' : 'opacity-0'}`}
          />
        </>
      ) : (
        <div className="flex h-full w-full items-center justify-center text-accent/80">{logo}</div>
      )}
    </div>
  )
}

type PlaylistArtworkProps = {
  playlist: LocalPlaylist
  className?: string
  logoClassName?: string
}

/**
 * Sampul playlist: pakai artwork resmi bila tersedia. Playlist impor tanpa
 * artwork resmi memakai kolase empat sampul lagu; jumlah sampul yang kurang
 * tetap ditampilkan sebagai satu sampul utama agar tidak ada kotak kosong.
 */
export function PlaylistArtwork({ playlist, className = 'h-12 w-12 rounded-md', logoClassName }: PlaylistArtworkProps) {
  const covers = useMemo(
    () => playlistCollageCovers(
      playlist.tracks.map((track) => track.coverUrl || track.thumbnail || ''),
      playlist.coverUrl || '',
    ),
    [playlist.coverUrl, playlist.tracks],
  )

  if (playlist.coverUrl) {
    return (
      <Cover
        src={playlist.coverUrl}
        alt=""
        className={className}
        logoClassName={logoClassName}
      />
    )
  }

  if (covers.length >= 4) {
    return (
      <div className={`grid shrink-0 grid-cols-2 grid-rows-2 gap-px overflow-hidden bg-elevated ${className}`} aria-hidden="true">
        {covers.map((cover) => (
          <Cover key={cover} src={cover} alt="" className="h-full w-full" logoClassName="h-3 w-3" />
        ))}
      </div>
    )
  }

  return (
    <Cover
      src={covers[0] || playlist.tracks[0]?.coverUrl || playlist.tracks[0]?.thumbnail}
      videoId={playlist.tracks[0]?.videoId}
      alt=""
      className={className}
      logoClassName={logoClassName}
    />
  )
}

type PlayCircleProps = {
  playing?: boolean
  onClick: () => void
  label: string
  className?: string
  size?: 'sm' | 'md' | 'lg'
}

const PLAY_SIZES: Record<NonNullable<PlayCircleProps['size']>, string> = {
  sm: 'h-9 w-9',
  md: 'h-11 w-11',
  lg: 'h-12 w-12',
}

export function PlayCircle({ playing, onClick, label, className = '', size = 'lg' }: PlayCircleProps) {
  const isLoading = usePlayerStore((state) => state.isLoading)
  return (
    <Tooltip label={label} side="top">
      <motion.button
        type="button"
        aria-label={label}
        onClick={(event) => {
          event.stopPropagation()
          onClick()
        }}
        className={`group/play relative flex shrink-0 items-center justify-center rounded-full bg-[#25F16B] text-black shadow-[0_8px_20px_rgba(0,0,0,0.5)] ${PLAY_SIZES[size]} ${className}`}
        {...primaryControl}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1 rounded-full bg-[#25F16B]/35 opacity-0 blur-md transition-opacity duration-200 group-hover/play:opacity-100"
        />
        {playing && isLoading ? (
          <SpinnerIcon className="relative h-5 w-5 animate-spin" />
        ) : playing ? (
          <PauseIcon className="relative h-4 w-4" />
        ) : (
          <PlayIcon className="relative h-5 w-5 translate-x-[1px]" />
        )}
      </motion.button>
    </Tooltip>
  )
}

/** Batang equalizer hijau untuk lagu yang sedang diputar. */
export function Equalizer({ className = '', bars = 4 }: { className?: string; bars?: number }) {
  const heights = [8, 13, 10, 15]
  return (
    <span className={`flex h-4 items-end justify-center gap-[2px] ${className}`} aria-hidden="true">
      {Array.from({ length: bars }).map((_, index) => (
        <i
          key={index}
          className="w-[3px] origin-bottom animate-eq-bounce rounded-sm bg-accent"
          style={{ height: `${heights[index % heights.length]}px`, animationDelay: `${index * 130}ms` }}
        />
      ))}
    </span>
  )
}

type IconActionProps = {
  label: string
  onClick: () => void
  children: ReactNode
  active?: boolean
  className?: string
}

export function IconAction({ label, onClick, children, active = false, className = '' }: IconActionProps) {
  return (
    <Tooltip label={label} side="top">
      <motion.button
        type="button"
        aria-label={label}
        onClick={(event) => {
          event.stopPropagation()
          onClick()
        }}
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.88 }}
        animate={active ? { scale: [1, 1.16, 1] } : { scale: 1 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className={`flex h-8 w-8 items-center justify-center rounded-full transition-[background-color,color] duration-200 ease-soft hover:bg-white/10 ${
          active ? 'text-[#25F16B]' : 'text-secondary hover:text-ink'
        } ${className}`}
      >
        {children}
      </motion.button>
    </Tooltip>
  )
}

/** Tinggi tetap satu baris tabel; dipakai oleh windowing dan posisi absolut. */
const ROW_HEIGHT = 56

type TrackTableProps = {
  tracks: Track[]
  context?: Track[]
  playlistId?: string
  playlistCover?: string
  showAlbum?: boolean
  removable?: boolean
  onRemove?: (track: Track) => void
  emptyLabel?: string
}

function TrackRow({
  track,
  position,
  source,
  showAlbum,
  removable,
  onRemove,
  playlistId,
  playlistCover,
}: {
  track: Track
  position: number
  source: Track[]
  showAlbum: boolean
  removable: boolean
  onRemove?: (track: Track) => void
  playlistId?: string
  playlistCover?: string
}) {
  const navigate = useNavigate()
  const rowRef = useRef<HTMLDivElement>(null)
  const liked = usePlayerStore((state) => state.liked)
  const currentTrack = usePlayerStore(selectCurrentTrack)
  const isPlaying = usePlayerStore((state) => state.isPlaying)
  const isLoading = usePlayerStore((state) => state.isLoading)
  const playTrack = usePlayerStore((state) => state.playTrack)
  const toggleLike = usePlayerStore((state) => state.toggleLike)
  const active = currentTrack?.id === track.id
  const isLiked = liked.some((item) => item.id === track.id)
  const needsCover = !trackHasResolvedCover(track, playlistCover)

  useEffect(() => {
    if (!needsCover) return
    const node = rowRef.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        queueResolveTrackCover(track, playlistCover)
        observer.disconnect()
      }
    }, { rootMargin: '250px 0px' })
    observer.observe(node)
    return () => observer.disconnect()
  }, [needsCover, playlistCover, track])

  return (
    <div
      ref={rowRef}
      draggable
      onDragStart={(event) => setDraggedTrack(event, track)}
      onContextMenu={(event) => openTrackContextMenu(event, track, source, playlistId)}
      className="group relative grid h-14 grid-cols-[28px_minmax(0,5fr)_minmax(0,3fr)_76px_84px] items-center gap-3 rounded-lg px-3 py-2 before:pointer-events-none before:absolute before:inset-0 before:rounded-lg before:bg-white/[0.07] before:opacity-0 before:transition-opacity before:duration-200 before:content-[''] hover:before:opacity-100 active:cursor-grabbing max-lg:grid-cols-[28px_minmax(0,5fr)_76px_84px]"
    >
      <button
        type="button"
        aria-label={`Putar ${track.title}`}
        onClick={() => playTrack(track, source)}
        className="flex h-7 w-7 items-center justify-center rounded-full text-sm text-secondary hover:bg-white/10 hover:text-ink"
      >
        {active && isPlaying ? (
          isLoading ? (
            <SpinnerIcon className="h-4 w-4 animate-spin text-accent" />
          ) : (
            <Equalizer />
          )
        ) : (
          <>
            <span className="tabular-nums group-hover:hidden">{position + 1}</span>
            <span className="hidden group-hover:block"><PlayIcon className="h-3.5 w-3.5" /></span>
          </>
        )}
      </button>

      <div className="flex min-w-0 items-center gap-3">
        <Cover
          src={track.coverUrl || track.thumbnail}
          fallbackSrc={youtubeArtwork(track.videoId)}
          videoId={track.videoId}
          alt=""
          className="h-10 w-10 rounded-md"
          logoClassName="h-5 w-5"
        />
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            <p className={`truncate text-sm font-semibold ${active ? 'text-accent' : 'text-ink'}`}>{track.title}</p>
            {track.localId && (
              <span className="shrink-0 rounded-full bg-accent/15 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.08em] text-accent">Lokal</span>
            )}
            {track.lossless && !track.localId && (
              <span className="shrink-0 rounded-full bg-white/10 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.08em] text-secondary">Lossless</span>
            )}
            {track.offlineReady && (
              <span className="shrink-0 rounded-full bg-white/10 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.08em] text-secondary">Offline</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => navigate(`/app/artist/${encodeURIComponent(track.channelId || track.artist)}?name=${encodeURIComponent(track.artist)}`)}
            className="block max-w-full truncate text-xs text-secondary hover:text-ink hover:underline"
          >
            {track.artist}
          </button>
        </div>
      </div>

      {showAlbum && (
        <span className="max-lg:hidden truncate text-xs text-secondary">{track.album || track.artist}</span>
      )}

      <div className="flex items-center justify-center gap-0.5">
        <IconAction label={isLiked ? 'Hapus dari Disukai' : 'Tambah ke Disukai'} onClick={() => toggleLike(track)} active={isLiked}>
          <HeartIcon className="kinetic-icon kinetic-heart h-4 w-4" filled={isLiked} />
        </IconAction>
        {removable && onRemove && (
          <IconAction label="Hapus dari daftar" onClick={() => onRemove(track)}>
            <TrashIcon className="h-4 w-4" />
          </IconAction>
        )}
      </div>

      <div className="flex items-center justify-end gap-1">
        <span className="tabular-nums text-xs text-secondary">{formatTime(track.duration)}</span>
        <TrackMenu track={track} triggerClassName="opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-within:opacity-100" />
      </div>
    </div>
  )
}

export function TrackTable({
  tracks,
  context,
  playlistId,
  playlistCover,
  showAlbum = true,
  removable = false,
  onRemove,
  emptyLabel = 'Belum ada lagu di sini.',
}: TrackTableProps) {
  const source = context ?? tracks
  const { anchorRef, range } = useVirtualRows(tracks.length, ROW_HEIGHT)

  if (!tracks.length) {
    return <p className="px-3 py-10 text-center text-sm text-secondary">{emptyLabel}</p>
  }

  return (
    <div className="w-full">
      <div className="grid grid-cols-[28px_minmax(0,5fr)_minmax(0,3fr)_76px_84px] items-center gap-3 px-3 pb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-muted max-lg:grid-cols-[28px_minmax(0,5fr)_76px_84px]">
        <span className="text-center">#</span>
        <span>Judul</span>
        {showAlbum && <span className="max-lg:hidden">Artis</span>}
        <span className="hidden sm:block">Suka</span>
        <span className="text-right">Waktu</span>
      </div>

      <div ref={anchorRef} className="relative w-full" style={{ height: tracks.length * ROW_HEIGHT }}>
        {tracks.slice(range.start, Math.min(range.end, tracks.length)).map((track, offset) => {
          const position = range.start + offset
          return (
            <div
              key={`${track.id}-${position}`}
              className="absolute left-0 right-0"
              style={{ height: ROW_HEIGHT, transform: `translateY(${position * ROW_HEIGHT}px)` }}
            >
              <TrackRow
                track={track}
                position={position}
                source={source}
                showAlbum={showAlbum}
                removable={removable}
                onRemove={onRemove}
                playlistId={playlistId}
                playlistCover={playlistCover}
              />
            </div>
          )
        })}
      </div>
    </div>
  )
}

type ShelfScrollerProps = {
  children: ReactNode
  className?: string
}

/**
 * Rak horizontal dengan scrollbar tersembunyi. Panah kaca mengambang hanya
 * muncul saat area di-hover dan menghormati preferensi gerak pengguna.
 */
export function ShelfScroller({ children, className = '' }: ShelfScrollerProps) {
  const ref = useRef<HTMLDivElement>(null)
  const reduceMotion = useReducedMotion() ?? false
  const [canLeft, setCanLeft] = useState(false)
  const [canRight, setCanRight] = useState(false)

  const update = useCallback(() => {
    const node = ref.current
    if (!node) return
    setCanLeft(node.scrollLeft > 4)
    setCanRight(node.scrollLeft + node.clientWidth < node.scrollWidth - 4)
  }, [])

  useEffect(() => {
    update()
    const node = ref.current
    if (!node) return
    node.addEventListener('scroll', update, { passive: true })
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => {
      node.removeEventListener('scroll', update)
      observer.disconnect()
    }
  }, [update])

  useEffect(() => { update() })

  const scroll = (direction: -1 | 1) => {
    const node = ref.current
    if (!node) return
    node.scrollBy({
      left: direction * Math.max(260, node.clientWidth * 0.8),
      behavior: reduceMotion ? 'auto' : 'smooth',
    })
  }

  return (
    <div className="group/shelf relative">
      <motion.div
        ref={ref}
        variants={staggerContainer}
        initial="hidden"
        animate="show"
        className={`soniv-no-scroll flex gap-3 overflow-x-auto overscroll-x-contain px-1 pb-2 ${className}`}
      >
        {children}
      </motion.div>

      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-canvas to-transparent transition-opacity duration-200 ${canLeft ? 'opacity-100' : 'opacity-0'}`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-canvas to-transparent transition-opacity duration-200 ${canRight ? 'opacity-100' : 'opacity-0'}`}
      />

      <button
        type="button"
        aria-label="Geser rak ke kiri"
        onClick={() => scroll(-1)}
        className={`absolute left-1 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white shadow-[0_10px_28px_rgba(0,0,0,0.45)] backdrop-blur-md transition-[opacity,transform,background-color] duration-200 ease-soft hover:scale-105 hover:bg-black/70 ${canLeft ? 'opacity-0 group-hover/shelf:opacity-100' : 'pointer-events-none opacity-0'}`}
      >
        <ChevronLeftIcon className="h-4 w-4" />
      </button>
      <button
        type="button"
        aria-label="Geser rak ke kanan"
        onClick={() => scroll(1)}
        className={`absolute right-1 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white shadow-[0_10px_28px_rgba(0,0,0,0.45)] backdrop-blur-md transition-[opacity,transform,background-color] duration-200 ease-soft hover:scale-105 hover:bg-black/70 ${canRight ? 'opacity-0 group-hover/shelf:opacity-100' : 'pointer-events-none opacity-0'}`}
      >
        <ChevronRightIcon className="h-4 w-4" />
      </button>
    </div>
  )
}

type SectionRowProps = {
  title: string
  subtitle?: string
  tracks: Track[]
  onSeeAll?: () => void
}

export function SectionRow({ title, subtitle, tracks, onSeeAll }: SectionRowProps) {
  const navigate = useNavigate()
  const currentTrack = usePlayerStore(selectCurrentTrack)
  const isPlaying = usePlayerStore((state) => state.isPlaying)
  const playQueue = usePlayerStore((state) => state.playQueue)

  if (!tracks.length) return null

  return (
    <section className="mt-8">
      <div className="mb-3 flex items-end justify-between gap-3 px-1">
        <div>
          <h2 className="truncate text-xl font-bold tracking-[-0.03em] text-ink">{title}</h2>
          {subtitle && <p className="mt-0.5 truncate text-xs text-secondary">{subtitle}</p>}
        </div>
        {onSeeAll && (
          <button type="button" onClick={onSeeAll} className="text-xs font-bold text-secondary hover:text-ink hover:underline">
            Lihat semua
          </button>
        )}
      </div>

      <ShelfScroller>
        {tracks.map((track) => {
          const active = currentTrack?.id === track.id
          const showPlay = active && isPlaying
          return (
            <motion.article
              key={`${track.id}-${title}`}
              variants={cardVariants}
              whileHover="hover"
              className="group relative w-[168px] min-w-0 shrink-0 cursor-pointer overflow-hidden rounded-xl bg-panel p-3 shadow-[0_10px_28px_rgba(0,0,0,0.26)] transition-[background-color,box-shadow] duration-200 ease-soft hover:bg-elevated hover:shadow-[0_20px_46px_rgba(0,0,0,0.42)]"
              onClick={() => playQueue(tracks, tracks.indexOf(track))}
              onDoubleClick={() => navigate(`/app/artist/${encodeURIComponent(track.channelId || track.artist)}?name=${encodeURIComponent(track.artist)}`)}
              onContextMenu={(event) => openTrackContextMenu(event, track, tracks)}
            >
              <div className="relative aspect-square w-full overflow-hidden rounded-lg">
                <Cover src={track.coverUrl || track.thumbnail} videoId={track.videoId} alt="" className="h-full w-full rounded-lg transition-transform duration-300 ease-soft group-hover:scale-[1.04]" logoClassName="h-10 w-10" />
                <span className={`absolute bottom-2 right-2 transition-[opacity,translate] duration-200 ${showPlay ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100'}`}>
                  <PlayCircle
                    size="md"
                    label={`Putar ${track.title}`}
                    playing={showPlay}
                    onClick={() => playQueue(tracks, tracks.indexOf(track))}
                  />
                </span>
              </div>
              <p className={`mt-3 truncate text-sm font-bold ${active ? 'text-accent' : 'text-ink'}`}>{track.title}</p>
              <p className="mt-0.5 truncate text-xs text-secondary">{track.artist}</p>
            </motion.article>
          )
        })}
      </ShelfScroller>
    </section>
  )
}

type PlaylistCardRowProps = {
  playlists: LocalPlaylist[]
  title: string
  subtitle?: string
}

/** Kartu playlist unik — satu entri untuk satu playlist yang benar-benar tersimpan. */
export function PlaylistCardRow({ playlists, title, subtitle }: PlaylistCardRowProps) {
  const currentTrack = usePlayerStore(selectCurrentTrack)
  const isPlaying = usePlayerStore((state) => state.isPlaying)
  const playQueue = usePlayerStore((state) => state.playQueue)

  if (!playlists.length) return null

  return (
    <section className="mt-8">
      <div className="mb-3 px-1">
        <h2 className="truncate text-xl font-bold tracking-[-0.03em] text-ink">{title}</h2>
        {subtitle && <p className="mt-0.5 truncate text-xs text-secondary">{subtitle}</p>}
      </div>
      <ShelfScroller>
        {playlists.map((playlist) => {
          const active = Boolean(currentTrack && playlist.tracks.some((track) => track.id === currentTrack.id))
          const showPlay = active && isPlaying
          const target = playlist.source === 'ytm' && playlist.ytmPlaylistId
            ? `/app/ytm-playlist/${encodeURIComponent(playlist.ytmPlaylistId)}`
            : `/app/playlist/${playlist.id}`
          return (
            <motion.article
              key={playlist.id}
              variants={cardVariants}
              whileHover="hover"
              className="group relative w-[180px] min-w-0 shrink-0 overflow-hidden rounded-xl bg-panel p-3 shadow-[0_10px_28px_rgba(0,0,0,0.26)] transition-[background-color,box-shadow] duration-200 ease-soft hover:bg-elevated hover:shadow-[0_20px_46px_rgba(0,0,0,0.42)]"
              onContextMenu={(event) => {
                const first = playlist.tracks[0]
                if (first) openTrackContextMenu(event, first, playlist.tracks, playlist.id)
              }}
            >
              <div className="relative aspect-square w-full overflow-hidden rounded-lg">
                <Link to={target} className="block h-full w-full overflow-hidden rounded-lg">
                  <PlaylistArtwork
                    playlist={playlist}
                    className="h-full w-full rounded-lg transition-transform duration-300 ease-soft group-hover:scale-[1.04]"
                    logoClassName="h-10 w-10"
                  />
                </Link>
                <span className={`absolute bottom-2 right-2 transition-[opacity,translate] duration-200 ${showPlay ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100'}`}>
                  <PlayCircle
                    size="md"
                    label={`Putar ${playlist.name}`}
                    playing={showPlay}
                    onClick={() => playQueue(playlist.tracks, 0)}
                  />
                </span>
              </div>
              <Link to={target} className={`mt-3 block truncate text-sm font-bold hover:underline ${active ? 'text-accent' : 'text-ink'}`}>
                {playlist.name}
              </Link>
              <p className="mt-0.5 truncate text-xs text-secondary">Playlist • {playlist.tracks.length} lagu</p>
            </motion.article>
          )
        })}
      </ShelfScroller>
    </section>
  )
}

type QuickGridProps = {
  tracks: Track[]
  title: string
}

export function QuickGrid({ tracks, title }: QuickGridProps) {
  const currentTrack = usePlayerStore(selectCurrentTrack)
  const isPlaying = usePlayerStore((state) => state.isPlaying)
  const playQueue = usePlayerStore((state) => state.playQueue)

  if (!tracks.length) return null

  return (
    <section className="mt-5">
      <h2 className="mb-3 truncate px-1 text-xl font-bold tracking-[-0.03em]">{title}</h2>
      <motion.div variants={staggerContainer} className="grid grid-cols-1 gap-2 sm:grid-cols-2 2xl:grid-cols-3">
        {tracks.map((track) => {
          const active = currentTrack?.id === track.id
          const showPlay = active && isPlaying
          return (
            <motion.div
              key={`${track.id}-${title}`}
              variants={cardVariants}
              whileHover="hover"
              className="group relative flex min-w-0 items-center gap-3 overflow-hidden rounded-lg bg-panel pr-16 shadow-[0_8px_22px_rgba(0,0,0,0.22)] transition-[background-color,box-shadow] duration-200 ease-soft hover:bg-elevated hover:shadow-[0_16px_36px_rgba(0,0,0,0.36)]"
              onContextMenu={(event) => openTrackContextMenu(event, track, tracks)}
            >
              <Link
                to={`/app/playlist/${track.id}`}
                state={{ title: track.title, context: tracks }}
                className="flex min-w-0 flex-1 items-center gap-3 p-2"
              >
                <Cover src={track.coverUrl || track.thumbnail} videoId={track.videoId} alt="" className="h-14 w-14 rounded-md transition-transform duration-300 ease-soft group-hover:scale-[1.04]" logoClassName="h-6 w-6" />
                <span className="min-w-0">
                  <span className={`block truncate text-sm font-bold ${active ? 'text-accent' : 'text-ink'}`}>{track.title}</span>
                  <span className="mt-0.5 block truncate text-xs text-secondary">{track.artist}</span>
                </span>
              </Link>
              <span className={`absolute right-3 top-1/2 -translate-y-1/2 transition-[opacity,scale] duration-200 ${showPlay ? 'scale-100 opacity-100' : 'scale-95 opacity-0 group-hover:scale-100 group-hover:opacity-100 group-focus-within:scale-100 group-focus-within:opacity-100'}`}>
                <PlayCircle
                  size="md"
                  label={`Putar ${track.title}`}
                  playing={showPlay}
                  onClick={() => playQueue(tracks, tracks.indexOf(track))}
                />
              </span>
            </motion.div>
          )
        })}
      </motion.div>
    </section>
  )
}
