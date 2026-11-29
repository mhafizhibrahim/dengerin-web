import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { ApiTrack as Track } from '../../../shared/types'
import { usePlayerStore } from '../store/playerStore'
import {
  CheckIcon,
  CopyIcon,
  HeartIcon,
  MoreIcon,
  PlusIcon,
  QueueIcon,
  UserIcon,
} from './AppIcons'
import Tooltip from './Tooltip'

type TrackMenuProps = {
  track: Track
  label?: string
}

export default function TrackMenu({ track, label }: TrackMenuProps) {
  const navigate = useNavigate()
  const rootRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<'root' | 'playlist'>('root')
  const [newName, setNewName] = useState('')
  const [copied, setCopied] = useState(false)

  const liked = usePlayerStore((state) => state.liked)
  const playlists = usePlayerStore((state) => state.playlists)
  const toggleLike = usePlayerStore((state) => state.toggleLike)
  const addToQueue = usePlayerStore((state) => state.addToQueue)
  const addToPlaylist = usePlayerStore((state) => state.addToPlaylist)
  const createPlaylist = usePlayerStore((state) => state.createPlaylist)
  const isLiked = liked.some((item) => item.id === track.id)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  useEffect(() => {
    setOpen(false)
    setView('root')
    setCopied(false)
  }, [track.id])

  const close = () => {
    setOpen(false)
    setView('root')
  }

  const copyInfo = async () => {
    try {
      await navigator.clipboard.writeText(`${track.title} — ${track.artist}`)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      setCopied(false)
    }
  }

  const createAndAdd = () => {
    const name = newName.trim()
    if (!name) return
    const id = createPlaylist(name)
    addToPlaylist(id, track)
    setNewName('')
    close()
  }

  const menuLabel = label ?? `Opsi lagu: ${track.title}`

  return (
    <div ref={rootRef} className="relative shrink-0">
      <Tooltip label={menuLabel} side="top">
        <button
          type="button"
          aria-label={menuLabel}
          aria-expanded={open}
          onClick={(event) => {
            event.stopPropagation()
            setOpen((value) => !value)
          }}
          className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-200 hover:bg-white/10 ${
            open ? 'text-ink' : 'text-secondary hover:text-ink'
          }`}
        >
          <MoreIcon className="h-4 w-4" />
        </button>
      </Tooltip>

      {open && (
        <div
          role="menu"
          data-overlay="true"
          onClick={(event) => event.stopPropagation()}
          className="absolute right-0 top-9 z-40 w-60 rounded-xl bg-[#282828] p-2 shadow-[0_18px_48px_rgba(0,0,0,0.7)]"
        >
          {view === 'root' ? (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => { toggleLike(track); close() }}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold text-secondary transition-colors duration-200 hover:bg-white/10 hover:text-ink"
              >
                <HeartIcon className="h-4 w-4" filled={isLiked} />
                {isLiked ? 'Hapus dari Lagu Disukai' : 'Tambah ke Lagu Disukai'}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => setView('playlist')}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold text-secondary transition-colors duration-200 hover:bg-white/10 hover:text-ink"
              >
                <PlusIcon className="h-4 w-4" />
                Tambah ke Playlist...
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => { addToQueue(track); close() }}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold text-secondary transition-colors duration-200 hover:bg-white/10 hover:text-ink"
              >
                <QueueIcon className="h-4 w-4" />
                Tambah ke Antrean
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  navigate(`/app/artist/${encodeURIComponent(track.channelId || track.artist)}?name=${encodeURIComponent(track.artist)}`)
                  close()
                }}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold text-secondary transition-colors duration-200 hover:bg-white/10 hover:text-ink"
              >
                <UserIcon className="h-4 w-4" />
                Buka Halaman Artis
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => void copyInfo()}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold text-secondary transition-colors duration-200 hover:bg-white/10 hover:text-ink"
              >
                {copied ? <CheckIcon className="h-4 w-4" /> : <CopyIcon className="h-4 w-4" />}
                {copied ? 'Info lagu tersalin' : 'Salin Info Lagu'}
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between px-3 pb-2 pt-1">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Pilih playlist</p>
                <button
                  type="button"
                  onClick={() => setView('root')}
                  className="text-[11px] font-bold text-secondary hover:text-ink"
                >
                  Kembali
                </button>
              </div>
              <div className="dengerin-scroll max-h-52 space-y-0.5 overflow-y-auto">
                {playlists.map((playlist) => (
                  <button
                    key={playlist.id}
                    type="button"
                    onClick={() => { addToPlaylist(playlist.id, track); close() }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-secondary transition-colors duration-200 hover:bg-white/10 hover:text-ink"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-elevated text-[10px] font-bold">
                      {playlist.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="truncate">{playlist.name}</span>
                  </button>
                ))}
              </div>
              <div className="mt-2 h-px bg-white/[0.06]" />
              <div className="flex items-center gap-2 px-2 pt-2">
                <input
                  value={newName}
                  onChange={(event) => setNewName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') createAndAdd()
                  }}
                  placeholder="Nama playlist baru"
                  aria-label="Nama playlist baru"
                  className="h-8 min-w-0 flex-1 rounded-full bg-elevated px-3 text-xs text-ink placeholder:text-secondary focus:outline-none"
                />
                <button
                  type="button"
                  onClick={createAndAdd}
                  aria-label="Buat playlist dan tambahkan"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-canvas transition-transform duration-200 hover:scale-105"
                >
                  <CheckIcon className="h-4 w-4" />
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
