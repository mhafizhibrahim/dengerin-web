import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { ApiTrack as Track } from '../../../shared/types'
import { deleteOfflineEntry, downloadOffline, fetchOfflineState, isDesktopApp, lookupOffline } from '../lib/api'
import { SPRING_SNAPPY } from '../lib/motion'
import { usePlayerStore } from '../store/playerStore'
import {
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  HeartIcon,
  LibraryIcon,
  MoreIcon,
  PlusIcon,
  QueueIcon,
  SpinnerIcon,
  TrashIcon,
  UserIcon,
} from './AppIcons'
import PortalMenu from './PortalMenu'
import Tooltip from './Tooltip'
import { motion } from 'framer-motion'

type TrackMenuProps = {
  track: Track
  label?: string
  triggerClassName?: string
}

const ITEM_CLASS =
  'group/item flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold text-secondary transition-colors duration-200 hover:bg-white/10 hover:text-ink disabled:pointer-events-none disabled:opacity-45'

const ICON_CLASS = 'h-4 w-4 transition-transform duration-200 group-hover/item:scale-110'

function offlineId(track: Track): string {
  return track.videoId || (/^[A-Za-z0-9_-]{11}$/.test(track.id) ? track.id : '')
}

export default function TrackMenu({ track, label, triggerClassName = '' }: TrackMenuProps) {
  const navigate = useNavigate()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const requestRef = useRef(0)
  const copiedTimerRef = useRef<number | null>(null)
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<'root' | 'playlist'>('root')
  const [newName, setNewName] = useState('')
  const [copied, setCopied] = useState(false)
  const [offlineMessage, setOfflineMessage] = useState('')
  const [offlineBusy, setOfflineBusy] = useState(false)
  const [offlineProgress, setOfflineProgress] = useState<number | null>(null)
  const [offlineSaved, setOfflineSaved] = useState(Boolean(track.offlineReady))

  const liked = usePlayerStore((state) => state.liked)
  const playlists = usePlayerStore((state) => state.playlists)
  const toggleLike = usePlayerStore((state) => state.toggleLike)
  const addToQueue = usePlayerStore((state) => state.addToQueue)
  const addToPlaylist = usePlayerStore((state) => state.addToPlaylist)
  const createPlaylist = usePlayerStore((state) => state.createPlaylist)
  const markOfflineTracks = usePlayerStore((state) => state.markOfflineTracks)
  const isLiked = liked.some((item) => item.id === track.id)
  const targetId = offlineId(track)
  const canDownload = isDesktopApp && !track.localId && Boolean(targetId)
  const menuLabel = label ?? `Opsi lagu: ${track.title}`

  useEffect(() => {
    requestRef.current += 1
    setOpen(false)
    setView('root')
    setCopied(false)
    setOfflineMessage('')
    setOfflineBusy(false)
    setOfflineProgress(null)
    setOfflineSaved(Boolean(track.offlineReady))
    if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current)
    copiedTimerRef.current = null
  }, [track.id])

  useEffect(() => {
    if (offlineBusy || !track.offlineReady) return
    setOfflineSaved(true)
  }, [track.offlineReady, offlineBusy])

  useEffect(() => () => {
    requestRef.current += 1
    if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current)
  }, [])

  useEffect(() => {
    if (!open || !canDownload || !targetId) return
    let cancelled = false
    void lookupOffline(targetId)
      .then((result) => {
        if (cancelled) return
        setOfflineSaved(result.cached)
        if (result.cached) markOfflineTracks([targetId])
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [open, canDownload, targetId, markOfflineTracks])

  const close = () => {
    setOpen(false)
    setView('root')
  }

  const copyInfo = async () => {
    try {
      await navigator.clipboard.writeText(`${track.title} — ${track.artist}`)
      setCopied(true)
      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current)
      copiedTimerRef.current = window.setTimeout(() => setCopied(false), 1600)
    } catch {
      setCopied(false)
    }
  }

  const startOfflineDownload = async () => {
    if (!targetId || offlineBusy) return
    const request = requestRef.current + 1
    requestRef.current = request
    setOfflineBusy(true)
    setOfflineProgress(0)
    setOfflineMessage('')
    let completed = false
    try {
      const job = await downloadOffline({
        id: targetId,
        title: track.title,
        artist: track.artist,
        duration: track.duration,
      })
      if (requestRef.current !== request) return
      if (job.status === 'done' || job.progress === 1) {
        setOfflineSaved(true)
        setOfflineProgress(100)
        setOfflineMessage('Tersedia offline')
        markOfflineTracks([targetId])
        completed = true
      }
      for (let attempt = 0; attempt < 90 && !completed; attempt += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 700))
        if (requestRef.current !== request) return
        const state = await fetchOfflineState()
        if (requestRef.current !== request) return
        const entry = state.entries.find((item) => item.id === targetId)
        if (entry) {
          setOfflineSaved(true)
          setOfflineProgress(100)
          setOfflineMessage('Tersedia offline')
          markOfflineTracks(state.entries.map((item) => item.id))
          completed = true
          break
        }
        const current = state.jobs.find((item) => item.id === job.id || item.trackId === targetId)
        if (current?.status === 'error') throw new Error(current.error || 'Unduhan gagal')
        if (current) setOfflineProgress(Math.round(current.progress * 100))
      }
      if (!completed && requestRef.current === request) throw new Error('Unduhan melebihi batas waktu')
    } catch (error) {
      if (requestRef.current === request) {
        setOfflineMessage(error instanceof Error ? error.message : 'Unduhan gagal')
      }
    } finally {
      if (requestRef.current === request) setOfflineBusy(false)
    }
  }

  const removeOfflineDownload = async () => {
    if (!targetId || offlineBusy) return
    const request = requestRef.current + 1
    requestRef.current = request
    setOfflineBusy(true)
    setOfflineMessage('')
    try {
      const state = await deleteOfflineEntry(targetId)
      if (requestRef.current !== request) return
      setOfflineSaved(false)
      setOfflineProgress(null)
      markOfflineTracks(state.entries.map((item) => item.id))
      setOfflineMessage('Unduhan dihapus')
    } catch (error) {
      if (requestRef.current === request) {
        setOfflineMessage(error instanceof Error ? error.message : 'Gagal menghapus unduhan')
      }
    } finally {
      if (requestRef.current === request) setOfflineBusy(false)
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

  return (
    <div className={`relative shrink-0 ${open ? 'opacity-100' : triggerClassName}`}>
      <Tooltip label={menuLabel} side="top" disabled={open}>
        <button
          ref={triggerRef}
          type="button"
          aria-label={menuLabel}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={(event) => {
            event.stopPropagation()
            if (open) close()
            else setOpen(true)
          }}
          className={`group/menu flex h-8 w-8 items-center justify-center rounded-full transition-[background-color,color,box-shadow] duration-200 hover:bg-white/10 ${
            open ? 'text-ink shadow-[0_0_0_1px_rgba(255,255,255,0.08)]' : 'text-secondary hover:text-ink'
          }`}
        >
          <MoreIcon className="h-4 w-4 transition-transform duration-200 group-hover/menu:scale-110" />
        </button>
      </Tooltip>

      <PortalMenu
        open={open}
        anchorRef={triggerRef}
        onClose={close}
        label={menuLabel}
        width={248}
        align="end"
      >
        {view === 'root' ? (
          <>
            <button
              type="button"
              role="menuitem"
              onClick={() => { toggleLike(track); close() }}
              className={ITEM_CLASS}
            >
              <motion.span
                key={isLiked ? 'liked' : 'not-liked'}
                initial={isLiked ? { scale: 0.82 } : false}
                animate={{ scale: 1 }}
                transition={SPRING_SNAPPY}
                className={isLiked ? 'text-[#25F16B]' : ''}
              >
                <HeartIcon className="h-4 w-4" filled={isLiked} />
              </motion.span>
              {isLiked ? 'Hapus dari Lagu Disukai' : 'Tambah ke Lagu Disukai'}
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => setView('playlist')}
              className={ITEM_CLASS}
            >
              <PlusIcon className={ICON_CLASS} />
              Tambah ke Playlist...
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => { addToQueue(track); close() }}
              className={ITEM_CLASS}
            >
              <QueueIcon className={ICON_CLASS} />
              Tambah ke Antrean
            </button>
            {track.localId ? (
              <button type="button" role="menuitem" disabled className={ITEM_CLASS}>
                <LibraryIcon className={ICON_CLASS} />
                File Lokal
              </button>
            ) : canDownload ? (
              <button
                type="button"
                role="menuitem"
                disabled={offlineBusy}
                onClick={() => offlineSaved ? void removeOfflineDownload() : void startOfflineDownload()}
                className={ITEM_CLASS}
              >
                {offlineSaved ? (
                  <TrashIcon className={ICON_CLASS} />
                ) : offlineBusy ? (
                  <SpinnerIcon className="h-4 w-4 animate-spin" />
                ) : (
                  <DownloadIcon className="h-4 w-4 transition-transform duration-200 group-hover/item:-translate-y-0.5" />
                )}
                {offlineSaved ? 'Hapus Unduhan Offline' : offlineBusy ? 'Mengunduh...' : 'Unduh untuk Offline'}
              </button>
            ) : null}
            {(offlineBusy || offlineMessage) && (
              <p className="px-3 pb-1 pt-0.5 text-[10px] font-semibold text-accent" aria-live="polite">
                {offlineBusy
                  ? offlineProgress !== null ? `Mengunduh ${offlineProgress}%` : 'Menyiapkan unduhan...'
                  : offlineMessage}
              </p>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                navigate(`/app/artist/${encodeURIComponent(track.channelId || track.artist)}?name=${encodeURIComponent(track.artist)}`)
                close()
              }}
              className={ITEM_CLASS}
            >
              <UserIcon className={ICON_CLASS} />
              Buka Halaman Artis
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => void copyInfo()}
              className={ITEM_CLASS}
            >
              {copied ? <CheckIcon className={ICON_CLASS} /> : <CopyIcon className={ICON_CLASS} />}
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
                className="text-[11px] font-bold text-secondary transition-colors duration-200 hover:text-ink"
              >
                Kembali
              </button>
            </div>
            <div className="soniv-scroll max-h-52 space-y-0.5 overflow-y-auto">
              {playlists.map((playlist) => (
                <button
                  key={playlist.id}
                  type="button"
                  role="menuitem"
                  onClick={() => { addToPlaylist(playlist.id, track); close() }}
                  className="group/item flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-secondary transition-colors duration-200 hover:bg-white/10 hover:text-ink"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-elevated text-[10px] font-bold transition-transform duration-200 group-hover/item:scale-110">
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
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-canvas transition-transform duration-200 hover:scale-105 active:scale-95"
              >
                <CheckIcon className="h-4 w-4" />
              </button>
            </div>
          </>
        )}
      </PortalMenu>
    </div>
  )
}
