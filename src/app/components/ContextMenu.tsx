import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { ApiTrack as Track } from '../../../shared/types'
import { usePlayerStore, type LocalPlaylist } from '../store/playerStore'
import { CheckIcon, ChevronRightIcon, CopyIcon, HeartIcon, PlayIcon, PlusIcon, QueueIcon, TrashIcon, UserIcon } from './AppIcons'

export type ContextMenuTarget =
  | { kind: 'track'; track: Track; context?: Track[]; playlistId?: string }

type MenuState = { x: number; y: number; target: ContextMenuTarget } | null

const EVENT_NAME = 'dengerin:context-menu'

export function openTrackContextMenu(event: React.MouseEvent, track: Track, context?: Track[], playlistId?: string) {
  if (event.shiftKey) return
  event.preventDefault()
  event.stopPropagation()
  window.dispatchEvent(new CustomEvent<MenuState>(EVENT_NAME, {
    detail: { x: event.clientX, y: event.clientY, target: { kind: 'track', track, context, playlistId } },
  }))
}

function MenuItem({
  icon,
  label,
  onClick,
  danger = false,
}: {
  icon: React.ReactNode
  label: string
  onClick: () => void
  danger?: boolean
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-[4px] px-3 py-2.5 text-left text-[13px] font-medium transition-colors duration-150 hover:bg-white/10 ${
        danger ? 'text-[#FF6B6B] hover:text-[#FF8080]' : 'text-[#EAEAEA]'
      }`}
    >
      <span className="flex h-4 w-4 shrink-0 items-center justify-center text-[#B3B3B3]">{icon}</span>
      <span className="truncate">{label}</span>
    </button>
  )
}

function PlaylistSubmenu({
  track,
  playlists,
  onAdd,
  onCreate,
}: {
  track: Track
  playlists: LocalPlaylist[]
  onAdd: (playlistId: string) => void
  onCreate: () => void
}) {
  const [open, setOpen] = useState(false)
  const timer = useRef<number | null>(null)

  const clearTimer = () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
  }
  const openDelayed = () => {
    clearTimer()
    timer.current = window.setTimeout(() => setOpen(true), 60)
  }
  const closeDelayed = () => {
    clearTimer()
    timer.current = window.setTimeout(() => setOpen(false), 120)
  }

  useEffect(() => () => clearTimer(), [])

  return (
    <div className="relative" onMouseEnter={openDelayed} onMouseLeave={closeDelayed}>
      <button
        type="button"
        role="menuitem"
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex w-full items-center gap-3 rounded-[4px] px-3 py-2.5 text-left text-[13px] font-medium text-[#EAEAEA] transition-colors duration-150 hover:bg-white/10"
      >
        <span className="flex h-4 w-4 shrink-0 items-center justify-center text-[#B3B3B3]"><PlusIcon className="h-4 w-4" /></span>
        <span className="flex-1 truncate">Tambah ke Playlist</span>
        <ChevronRightIcon className="h-3.5 w-3.5 text-[#B3B3B3]" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute left-full top-0 ml-1 min-w-[210px] max-w-[280px] rounded-md bg-[#282828] p-1 shadow-[0_16px_40px_rgba(0,0,0,0.75)]"
          onMouseEnter={openDelayed}
          onMouseLeave={closeDelayed}
        >
          <button
            type="button"
            role="menuitem"
            onClick={onCreate}
            className="flex w-full items-center gap-3 rounded-[4px] px-3 py-2.5 text-left text-[13px] font-medium text-[#EAEAEA] transition-colors duration-150 hover:bg-white/10"
          >
            <span className="flex h-4 w-4 shrink-0 items-center justify-center text-[#B3B3B3]"><PlusIcon className="h-4 w-4" /></span>
            <span className="truncate">Buat Playlist Baru</span>
          </button>
          {playlists.length > 0 && <div className="my-1 h-px bg-white/10" />}
          <div className="dengerin-scroll max-h-64 overflow-y-auto">
            {playlists.map((playlist) => {
              const exists = playlist.tracks.some((item) => item.id === track.id)
              return (
                <button
                  key={playlist.id}
                  type="button"
                  role="menuitem"
                  onClick={() => onAdd(playlist.id)}
                  className="flex w-full items-center gap-3 rounded-[4px] px-3 py-2 text-left text-[13px] font-medium text-[#EAEAEA] transition-colors duration-150 hover:bg-white/10"
                >
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center text-accent">
                    {exists ? <CheckIcon className="h-3.5 w-3.5" /> : null}
                  </span>
                  <span className="truncate">{playlist.name}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

export default function ContextMenuLayer() {
  const navigate = useNavigate()
  const [menu, setMenu] = useState<MenuState>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ left: 0, top: 0 })

  const liked = usePlayerStore((state) => state.liked)
  const playlists = usePlayerStore((state) => state.playlists)
  const playTrack = usePlayerStore((state) => state.playTrack)
  const addToQueue = usePlayerStore((state) => state.addToQueue)
  const toggleLike = usePlayerStore((state) => state.toggleLike)
  const addToPlaylist = usePlayerStore((state) => state.addToPlaylist)
  const createPlaylist = usePlayerStore((state) => state.createPlaylist)
  const removeFromPlaylist = usePlayerStore((state) => state.removeFromPlaylist)

  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<MenuState>).detail
      if (!detail) return
      setMenu(detail)
    }
    window.addEventListener(EVENT_NAME, onOpen as EventListener)
    return () => window.removeEventListener(EVENT_NAME, onOpen as EventListener)
  }, [])

  useEffect(() => {
    if (!menu) return
    const close = () => setMenu(null)
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        close()
      }
    }
    const onScroll = () => close()
    window.addEventListener('pointerdown', close)
    window.addEventListener('resize', close)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [menu])

  useLayoutEffect(() => {
    if (!menu || !menuRef.current) return
    const rect = menuRef.current.getBoundingClientRect()
    const margin = 8
    const left = Math.max(margin, Math.min(menu.x, window.innerWidth - rect.width - margin))
    const top = Math.max(margin, Math.min(menu.y, window.innerHeight - rect.height - margin))
    setPos({ left, top })
  }, [menu])

  if (!menu || menu.target.kind !== 'track') return null
  const { track, context, playlistId } = menu.target
  const isLiked = liked.some((item) => item.id === track.id)
  const close = () => setMenu(null)

  const copyInfo = async () => {
    try {
      await navigator.clipboard.writeText(`${track.title} — ${track.artist}`)
    } catch {
      // abaikan kegagalan clipboard
    }
    close()
  }

  return (
    <div
      ref={menuRef}
      role="menu"
      data-overlay="true"
      aria-label={`Opsi untuk ${track.title}`}
      style={{ left: pos.left, top: pos.top }}
      className="animate-pop-in fixed z-[120] min-w-[210px] rounded-md bg-[#282828] p-1 shadow-[0_16px_40px_rgba(0,0,0,0.75)]"
      onPointerDown={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.preventDefault()}
    >
      <MenuItem
        icon={<PlayIcon className="h-4 w-4" />}
        label="Putar Sekarang"
        onClick={() => { playTrack(track, context); close() }}
      />
      <MenuItem
        icon={<QueueIcon className="h-4 w-4" />}
        label="Tambah ke Antrean"
        onClick={() => { addToQueue(track); close() }}
      />
      <MenuItem
        icon={<HeartIcon className="h-4 w-4" filled={isLiked} />}
        label={isLiked ? 'Hapus dari Lagu Disukai' : 'Simpan ke Lagu Disukai'}
        onClick={() => { toggleLike(track); close() }}
      />
      <PlaylistSubmenu
        track={track}
        playlists={playlists}
        onAdd={(id) => { addToPlaylist(id, track); close() }}
        onCreate={() => {
          const name = `Playlist Baru ${playlists.length + 1}`
          const id = createPlaylist(name)
          addToPlaylist(id, track)
          close()
        }}
      />
      <div className="my-1 h-px bg-white/10" />
      <MenuItem
        icon={<UserIcon className="h-4 w-4" />}
        label="Buka Halaman Artis"
        onClick={() => {
          navigate(`/app/artist/${encodeURIComponent(track.channelId || track.artist)}?name=${encodeURIComponent(track.artist)}`)
          close()
        }}
      />
      <MenuItem
        icon={<CopyIcon className="h-4 w-4" />}
        label="Salin Info Lagu"
        onClick={() => { void copyInfo() }}
      />
      {playlistId && (
        <>
          <div className="my-1 h-px bg-white/10" />
          <MenuItem
            icon={<TrashIcon className="h-4 w-4" />}
            label="Hapus dari Playlist ini"
            danger
            onClick={() => { removeFromPlaylist(playlistId, track.id); close() }}
          />
        </>
      )}
    </div>
  )
}