import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { motion } from 'framer-motion'
import { Link, useNavigate } from 'react-router-dom'
import { SPRING_SNAPPY } from '../lib/motion'
import type { LocalPlaylist } from '../store/playerStore'
import { usePlayerStore } from '../store/playerStore'
import { importSpotifyPlaylist, isDesktopApp } from '../lib/api'
import { hasDraggedTrack, readDraggedTrack } from '../lib/dragTrack'
import { importedTracks } from '../lib/spotify'
import {
  ChartIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  DownloadIcon,
  HeartIcon,
  HistoryIcon,
  ImportIcon,
  LibraryIcon,
  MoreIcon,
  PencilIcon,
  SearchIcon,
  PinIcon,
  PlusIcon,
  TrashIcon,
} from './AppIcons'
import { openTrackContextMenu } from './ContextMenu'
import { Cover, PlaylistArtwork } from './Media'
import PortalMenu from './PortalMenu'
import Tooltip from './Tooltip'

type Filter = 'playlist' | 'liked' | 'artist'

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'playlist', label: 'Playlist' },
  { id: 'liked', label: 'Lagu Disukai' },
  { id: 'artist', label: 'Artis' },
]

function playlistTarget(playlist: LocalPlaylist): string {
  return playlist.source === 'ytm' && playlist.ytmPlaylistId
    ? `/app/ytm-playlist/${encodeURIComponent(playlist.ytmPlaylistId)}`
    : `/app/playlist/${playlist.id}`
}

/** Menerima baris lagu yang diseret dari tabel playlist mana pun. */
function usePlaylistDrop(playlistId: string) {
  const addToPlaylist = usePlayerStore((state) => state.addToPlaylist)
  const [active, setActive] = useState(false)
  const handlers = {
    onDragEnter: (event: DragEvent) => {
      if (!hasDraggedTrack(event)) return
      event.preventDefault()
      setActive(true)
    },
    onDragOver: (event: DragEvent) => {
      if (!hasDraggedTrack(event)) return
      event.preventDefault()
      event.dataTransfer.dropEffect = 'copy'
      if (!active) setActive(true)
    },
    onDragLeave: (event: DragEvent) => {
      if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
      setActive(false)
    },
    onDrop: (event: DragEvent) => {
      if (!hasDraggedTrack(event)) return
      event.preventDefault()
      event.stopPropagation()
      setActive(false)
      const track = readDraggedTrack(event)
      if (track) addToPlaylist(playlistId, track)
    },
  }
  return { active, handlers }
}

function CollapsedPlaylistLink({ playlist }: { playlist: LocalPlaylist }) {
  const { active, handlers } = usePlaylistDrop(playlist.id)
  return (
    <Tooltip label={playlist.name} side="right" wrapperClassName="w-full">
      <div {...handlers} className="rounded-md">
        <Link
          to={playlistTarget(playlist)}
          className={`flex h-10 w-10 items-center justify-center rounded-md text-xs font-bold transition-colors duration-200 ${
            active ? 'bg-accent/20 text-accent' : 'bg-elevated text-secondary hover:bg-hover hover:text-ink'
          }`}
        >
          {playlist.name.slice(0, 1).toUpperCase()}
        </Link>
      </div>
    </Tooltip>
  )
}

function PlaylistRow({ playlist }: { playlist: LocalPlaylist }) {
  const navigate = useNavigate()
  const rename = usePlayerStore((state) => state.renamePlaylist)
  const togglePin = usePlayerStore((state) => state.togglePinPlaylist)
  const remove = usePlayerStore((state) => state.deletePlaylist)
  const [menuOpen, setMenuOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(playlist.name)
  const menuTriggerRef = useRef<HTMLButtonElement>(null)
  const { active, handlers } = usePlaylistDrop(playlist.id)

  const commitName = () => {
    rename(playlist.id, name)
    setEditing(false)
  }

  return (
    <div {...handlers} className={`group relative rounded-lg transition-colors duration-200 ${active ? 'bg-accent/[0.12] shadow-[inset_0_0_0_1px_rgba(37,241,107,0.35)]' : ''}`}>
      <div
        className="flex items-center gap-1 rounded-lg transition-colors duration-200 hover:bg-ink/[0.07]"
        onContextMenu={(event) => {
          const first = playlist.tracks[0]
          if (first) openTrackContextMenu(event, first, playlist.tracks, playlist.id)
        }}
      >
        <Link
          to={playlistTarget(playlist)}
          className="flex min-w-0 flex-1 items-center gap-3 p-2"
        >
          <PlaylistArtwork playlist={playlist} className="h-10 w-10 rounded-md" logoClassName="h-4 w-4" />
          <span className="min-w-0">
            {editing ? (
              <input
                autoFocus
                value={name}
                onChange={(event) => setName(event.target.value)}
                onClick={(event) => event.preventDefault()}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') commitName()
                  if (event.key === 'Escape') {
                    setName(playlist.name)
                    setEditing(false)
                  }
                }}
                onBlur={commitName}
                aria-label="Ubah nama playlist"
                className="h-6 w-full rounded bg-elevated px-2 text-xs font-semibold text-ink focus:outline-none"
              />
            ) : (
              <span className="flex items-center gap-1.5">
                <span className="block truncate text-sm font-semibold">{playlist.name}</span>
                {playlist.source === 'ytm' && (
                  <span className="shrink-0 rounded-full bg-accent/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] text-accent">YTM</span>
                )}
                {playlist.pinned && <PinIcon className="h-3 w-3 shrink-0 text-accent" />}
              </span>
            )}
            <span className="block truncate text-xs text-secondary">
              {playlist.source === 'spotify_import' ? 'Impor' : playlist.source === 'ytm' ? 'YTM' : 'Playlist'} • {playlist.tracks.length} lagu
            </span>
          </span>
        </Link>
        <button
          ref={menuTriggerRef}
          type="button"
          aria-label={`Opsi playlist ${playlist.name}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((value) => !value)}
          className={`mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-secondary transition-[background-color,color,opacity] duration-200 hover:bg-ink/10 hover:text-ink ${
            menuOpen ? 'bg-ink/10 text-ink' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
          }`}
        >
          <MoreIcon className="kinetic-icon kinetic-more h-4 w-4" />
        </button>
      </div>
      {active && (
        <span className="pointer-events-none absolute -top-1 right-2 rounded-full bg-accent px-2 py-0.5 text-[9px] font-bold text-canvas">
          Lepaskan di sini
        </span>
      )}
      <PortalMenu
        open={menuOpen}
        anchorRef={menuTriggerRef}
        onClose={() => setMenuOpen(false)}
        label={`Opsi playlist ${playlist.name}`}
        width={192}
        align="end"
      >
          <button
            type="button"
            role="menuitem"
            onClick={() => { setEditing(true); setMenuOpen(false) }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-secondary transition-colors duration-200 hover:bg-ink/10 hover:text-ink"
          >
            <PencilIcon className="h-4 w-4" /> Ubah nama
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => { togglePin(playlist.id); setMenuOpen(false) }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-secondary transition-colors duration-200 hover:bg-ink/10 hover:text-ink"
          >
            <PinIcon className="h-4 w-4" /> {playlist.pinned ? 'Lepaskan sematan' : 'Sematkan ke atas'}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => { remove(playlist.id); setMenuOpen(false) }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-secondary transition-colors duration-200 hover:bg-ink/10 hover:text-ink"
          >
            <TrashIcon className="h-4 w-4" /> Hapus playlist
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => { navigate(playlistTarget(playlist)); setMenuOpen(false) }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-secondary transition-colors duration-200 hover:bg-ink/10 hover:text-ink"
          >
            <CheckIcon className="h-4 w-4" /> Buka playlist
          </button>
      </PortalMenu>
    </div>
  )
}

export default function Sidebar({ compact = false, width = 240 }: { compact?: boolean; width?: number }) {
  const navigate = useNavigate()
  const storedCollapsed = usePlayerStore((state) => state.sidebarCollapsed)
  const collapsed = compact || storedCollapsed
  const setCollapsed = usePlayerStore((state) => state.setSidebarCollapsed)
  const liked = usePlayerStore((state) => state.liked)
  const playlists = usePlayerStore((state) => state.playlists)
  const history = usePlayerStore((state) => state.history)
  const createPlaylist = usePlayerStore((state) => state.createPlaylist)
  const addImportedPlaylist = usePlayerStore((state) => state.addImportedPlaylist)
  const [filter, setFilter] = useState<Filter>('playlist')
  const [creating, setCreating] = useState(false)
  const [importMode, setImportMode] = useState(false)
  const [newName, setNewName] = useState('')
  const [importUrl, setImportUrl] = useState('')
  const [importing, setImporting] = useState(false)
  const [importStatus, setImportStatus] = useState('')
  const [importError, setImportError] = useState('')
  const [query, setQuery] = useState('')
  const [sortBy, setSortBy] = useState<'terbaru' | 'nama'>('terbaru')

  // Kartu deteksi tautan di TopBar memakai alur impor yang sama dengan tombol ini.
  useEffect(() => {
    const openImport = (event: Event) => {
      const url = (event as CustomEvent<{ url?: string }>).detail?.url ?? ''
      setCollapsed(false)
      setCreating(true)
      setImportMode(true)
      setImportUrl(url)
      setImportStatus('')
      setImportError('')
    }
    window.addEventListener('soniv:open-spotify-import', openImport)
    return () => window.removeEventListener('soniv:open-spotify-import', openImport)
  }, [setCollapsed])

  const artists = useMemo(() => {
    const map = new Map<string, { id: string; name: string; thumbnail: string }>()
    for (const track of [...liked, ...history]) {
      if (!track.channelId || map.has(track.channelId)) continue
      map.set(track.channelId, {
        id: track.channelId,
        name: track.artist,
        thumbnail: track.thumbnail,
      })
    }
    return [...map.values()].slice(0, 12)
  }, [liked, history])

  const orderedPlaylists = useMemo(
    () => [...playlists].sort((left, right) => Number(Boolean(right.pinned)) - Number(Boolean(left.pinned)) || right.createdAt - left.createdAt),
    [playlists],
  )

  const needle = query.trim().toLowerCase()
  const matches = (value: string) => !needle || value.toLowerCase().includes(needle)
  const shownPlaylists = orderedPlaylists
    .filter((playlist) => matches(playlist.name))
    .sort((left, right) => (sortBy === 'nama'
      ? left.name.localeCompare(right.name)
      : Number(Boolean(right.pinned)) - Number(Boolean(left.pinned)) || right.createdAt - left.createdAt))
  const shownLiked = liked.filter((track) => matches(`${track.title} ${track.artist}`))
  const shownArtists = artists.filter((artist) => matches(artist.name))

  const closeModal = () => {
    setCreating(false)
    setImportMode(false)
    setNewName('')
    setImportUrl('')
    setImportStatus('')
    setImportError('')
  }

  const submitPlaylist = () => {
    const id = createPlaylist(newName)
    closeModal()
    navigate(`/app/playlist/${id}`)
  }

  const submitImport = async () => {
    const url = importUrl.trim()
    if (!url || importing) return
    setImporting(true)
    setImportError('')
    setImportStatus('Mengambil metadata playlist...')
    try {
      const playlist = await importSpotifyPlaylist(url)
      setImportStatus(`${playlist.tracks.length} lagu ditemukan. Menyimpan koleksi...`)
      const id = `spotify-${playlist.id}`
      addImportedPlaylist({
        id,
        name: playlist.name,
        tracks: importedTracks(playlist),
        createdAt: Date.now(),
        source: 'spotify_import',
        spotifyId: playlist.id,
        coverUrl: playlist.coverUrl,
        description: playlist.description,
      })
      closeModal()
      navigate(`/app/playlist/${id}`)
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'Playlist gagal diimpor.')
      setImportStatus('')
    } finally {
      setImporting(false)
    }
  }

  if (collapsed) {
    return (
      <aside className="flex w-[72px] shrink-0 flex-col items-center gap-2 rounded-lg bg-canvas py-3">
        {!compact && (
          <Tooltip label="Perluas koleksi" side="right">
            <button
              type="button"
              aria-label="Perluas koleksi"
              onClick={() => setCollapsed(false)}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-elevated text-secondary hover:bg-hover hover:text-ink"
            >
              <ChevronRightIcon className="h-4 w-4" />
            </button>
          </Tooltip>
        )}
        <Tooltip label="Lagu Disukai" side="right">
          <Link
            to="/app/liked"
            className="flex h-10 w-10 items-center justify-center rounded-md bg-gradient-to-br from-[#4A7BFF] to-[#9B5CFF] text-white"
          >
            <HeartIcon className="h-5 w-5" filled />
          </Link>
        </Tooltip>
        <Tooltip label="Statistik" side="right">
          <Link to="/app/stats" className="flex h-10 w-10 items-center justify-center rounded-md bg-gradient-to-br from-[#1D6A46] to-[#A7FF83] text-black">
            <ChartIcon className="h-5 w-5" />
          </Link>
        </Tooltip>
        {isDesktopApp && (
          <>
            <Tooltip label="Perpustakaan Lokal" side="right">
              <Link
                to="/app/library"
                className="flex h-10 w-10 items-center justify-center rounded-md bg-gradient-to-br from-[#1E7A4A] to-[#25F16B] text-black"
              >
                <LibraryIcon className="h-5 w-5" />
              </Link>
            </Tooltip>
            <Tooltip label="Unduhan Offline" side="right">
              <Link
                to="/app/downloads"
                className="flex h-10 w-10 items-center justify-center rounded-md bg-elevated text-secondary hover:bg-hover hover:text-ink"
              >
                <DownloadIcon className="h-5 w-5" />
              </Link>
            </Tooltip>
          </>
        )}
        <Tooltip label="Impor playlist" side="right">
          <button
            type="button"
            aria-label="Impor playlist"
            onClick={() => {
              if (!compact) setCollapsed(false)
              setCreating(true)
              setImportMode(true)
            }}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-elevated text-secondary hover:bg-hover hover:text-ink"
          >
            <ImportIcon className="h-4 w-4" />
          </button>
        </Tooltip>
        <div className="mt-1 flex w-full flex-1 flex-col items-center gap-1 overflow-y-auto soniv-no-scroll">
          {orderedPlaylists.slice(0, 8).map((playlist) => (
            <CollapsedPlaylistLink key={playlist.id} playlist={playlist} />
          ))}
        </div>
      </aside>
    )
  }

  return (
    <>
      <aside className="flex min-w-0 shrink-0 flex-col overflow-hidden rounded-lg bg-canvas" style={{ width }}>
        <header className="flex h-16 min-w-0 shrink-0 items-center gap-2 px-4">
          <Tooltip label="Buat playlist" side="bottom">
            <button
              type="button"
              aria-label="Buat playlist"
              onClick={() => setCreating(true)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink/[0.08] text-ink transition-colors duration-200 hover:bg-ink/[0.14]"
            >
              <PlusIcon className="h-4 w-4" />
            </button>
          </Tooltip>
          <h2 className="min-w-0 flex-1 truncate text-sm font-extrabold tracking-[-0.02em]">Koleksi Kamu</h2>
          <Tooltip label="Ciutkan koleksi" side="bottom">
            <button
              type="button"
              aria-label="Ciutkan koleksi"
              onClick={() => setCollapsed(true)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-secondary transition-colors duration-200 hover:bg-ink/[0.08] hover:text-ink"
            >
              <ChevronLeftIcon className="h-4 w-4" />
            </button>
          </Tooltip>
        </header>

        <div className="min-w-0 px-4 pb-3">
          <div className="flex min-w-0 flex-wrap gap-1.5">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`relative flex h-7 max-w-full items-center overflow-hidden rounded-full px-3 text-[11px] font-bold transition-colors duration-200 ${
                  filter === item.id ? 'text-canvas' : 'bg-ink/[0.08] text-ink hover:bg-ink/[0.14]'
                }`}
              >
                {filter === item.id && (
                  <motion.span
                    layoutId="sidebar-nav-pill"
                    className="absolute inset-0 rounded-full bg-ink"
                    transition={SPRING_SNAPPY}
                  />
                )}
                <span className="relative z-10 truncate">{item.label}</span>
              </button>
            ))}
          </div>

          <div className="mt-2 flex h-8 min-w-0 items-center gap-2 rounded-md bg-ink/[0.06] px-3">
            <SearchIcon className="h-3.5 w-3.5 shrink-0 text-secondary" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari di koleksi"
              aria-label="Cari di koleksi"
              className="min-w-0 flex-1 bg-transparent text-xs text-ink placeholder:text-secondary focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setSortBy((value) => (value === 'terbaru' ? 'nama' : 'terbaru'))}
            className="mt-2 flex max-w-full items-center gap-1 text-[11px] font-bold text-secondary transition-colors duration-200 hover:text-ink"
          >
            <span className="truncate">{sortBy === 'terbaru' ? 'Terbaru' : 'Nama'}</span>
            <ChevronRightIcon className="h-3 w-3 shrink-0 rotate-90" />
          </button>

          <button
            type="button"
            onClick={() => { setCreating(true); setImportMode(true) }}
            className="mt-2 flex w-full min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-left text-[11px] font-semibold text-secondary transition-colors duration-200 hover:bg-ink/[0.06] hover:text-ink"
          >
            <ImportIcon className="h-3.5 w-3.5 shrink-0" />
            <span className="min-w-0 truncate">Impor Playlist soniv</span>
          </button>
        </div>

        <nav className="soniv-scroll min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden px-2 pb-4">
          <Link
            to="/app/liked"
            className="mb-1 flex min-w-0 items-center gap-3 rounded-lg p-2 transition-colors duration-200 hover:bg-ink/[0.07]"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-[#4A7BFF] to-[#9B5CFF] text-white">
              <HeartIcon className="h-5 w-5" filled />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-bold">Lagu Disukai</span>
              <span className="block text-xs text-secondary">Playlist • {liked.length} lagu</span>
            </span>
          </Link>

          {isDesktopApp && (
            <>
              <Link
                to="/app/library"
                className="mb-1 flex min-w-0 items-center gap-3 rounded-lg p-2 transition-colors duration-200 hover:bg-ink/[0.07]"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-[#1E7A4A] to-[#25F16B] text-black">
                  <LibraryIcon className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-bold">Perpustakaan Lokal</span>
                  <span className="block text-xs text-secondary">FLAC, WAV, ALAC, M4A</span>
                </span>
              </Link>
              <Link
                to="/app/downloads"
                className="mb-1 flex min-w-0 items-center gap-3 rounded-lg p-2 transition-colors duration-200 hover:bg-ink/[0.07]"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-elevated text-secondary">
                  <DownloadIcon className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-bold">Unduhan Offline</span>
                  <span className="block text-xs text-secondary">Putar tanpa jaringan</span>
                </span>
              </Link>
            </>
          )}

          {filter === 'liked' && (
            <div className="mt-1 space-y-0.5">
              {shownLiked.length ? shownLiked.slice(0, 30).map((track) => (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => usePlayerStore.getState().playTrack(track, liked)}
                  className="flex w-full min-w-0 items-center gap-2.5 rounded-lg p-2 text-left hover:bg-ink/[0.07]"
                >
                  <Cover src={track.thumbnail} alt="" className="h-9 w-9 rounded-md" logoClassName="h-4 w-4" />
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold">{track.title}</span>
                    <span className="block truncate text-[11px] text-secondary">{track.artist}</span>
                  </span>
                </button>
              )) : <p className="px-2 py-4 text-xs text-secondary">Belum ada lagu yang cocok di koleksi.</p>}
            </div>
          )}

          {filter === 'artist' && (
            <div className="mt-1 space-y-0.5">
              {shownArtists.length ? shownArtists.map((artist) => (
                <button
                  key={artist.id}
                  type="button"
                  onClick={() => navigate(`/app/artist/${artist.id}?name=${encodeURIComponent(artist.name)}`)}
                  className="flex w-full min-w-0 items-center gap-2.5 rounded-lg p-2 text-left hover:bg-ink/[0.07]"
                >
                  <Cover src={artist.thumbnail} alt="" className="h-9 w-9 rounded-full" logoClassName="h-4 w-4" />
                  <span className="truncate text-xs font-semibold">{artist.name}</span>
                </button>
              )) : <p className="px-2 py-4 text-xs text-secondary">Belum ada artis yang cocok di koleksi.</p>}
            </div>
          )}

          {filter === 'playlist' && (
            <>
              <p className="px-2 pb-1 pt-4 text-[11px] font-bold uppercase tracking-[0.16em] text-muted">Playlist Kamu</p>
              {shownPlaylists.length ? shownPlaylists.map((playlist) => (
                <PlaylistRow key={playlist.id} playlist={playlist} />
              )) : <p className="px-2 py-2 text-xs text-secondary">Belum ada playlist yang cocok di koleksi.</p>}

              <p className="px-2 pb-1 pt-5 text-[11px] font-bold uppercase tracking-[0.16em] text-muted">Riwayat Putar</p>
              <Link
                to="/app/playlist/history"
                className="flex min-w-0 items-center gap-3 rounded-lg p-2 transition-colors duration-200 hover:bg-ink/[0.07]"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-elevated text-secondary">
                  <HistoryIcon className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">Riwayat Putar</span>
                  <span className="block text-xs text-secondary">{history.length} lagu terakhir</span>
                </span>
              </Link>
            </>
          )}
        </nav>
      </aside>

      {creating && (
        <div data-overlay="true" className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 px-5" onMouseDown={closeModal}>
          <div
            className="w-full max-w-md rounded-2xl bg-panel p-6 shadow-[0_28px_70px_rgba(0,0,0,0.75)]"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">Koleksi</p>
                <h2 className="mt-1 text-xl font-extrabold tracking-[-0.03em]">
                  {importMode ? 'Impor Playlist soniv' : 'Buat Playlist'}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Tutup"
                className="flex h-8 w-8 items-center justify-center rounded-full text-secondary transition-colors duration-200 hover:bg-ink/10 hover:text-ink"
              >
                <CloseIcon className="kinetic-icon kinetic-close h-4 w-4" />
              </button>
            </div>

            {importMode ? (
              <>
                <p className="mt-3 text-sm leading-relaxed text-secondary">
                  Tempel tautan playlist dari layanan musik yang didukung atau kode Playlist soniv.
                </p>
                <input
                  autoFocus
                  value={importUrl}
                  onChange={(event) => setImportUrl(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void submitImport()
                  }}
                  placeholder="https://.../playlist/..."
                  aria-label="Tautan Playlist soniv"
                  className="mt-4 h-11 w-full rounded-full bg-elevated px-4 text-sm text-ink placeholder:text-secondary focus:outline-none"
                />
                {importStatus && <p className="mt-3 text-xs font-semibold text-accent">{importStatus}</p>}
                {importError && <p className="mt-3 text-xs text-secondary">{importError}</p>}
                <div className="mt-5 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => { setImportMode(false); setImportError(''); setImportStatus('') }}
                    className="rounded-full bg-elevated px-4 py-2.5 text-xs font-bold text-secondary hover:bg-hover hover:text-ink"
                  >
                    Kembali
                  </button>
                  <button
                    type="button"
                    onClick={() => void submitImport()}
                    disabled={importing || !importUrl.trim()}
                    className="rounded-full bg-accent px-5 py-2.5 text-xs font-bold text-canvas transition-transform duration-200 hover:scale-[1.02] disabled:opacity-50"
                  >
                    {importing ? 'Mengimpor...' : 'Impor playlist'}
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="mt-3 text-sm leading-relaxed text-secondary">Buat playlist kosong untuk mengumpulkan lagu favoritmu.</p>
                <input
                  autoFocus
                  value={newName}
                  onChange={(event) => setNewName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') submitPlaylist()
                  }}
                  placeholder="Nama playlist"
                  aria-label="Nama playlist baru"
                  className="mt-4 h-11 w-full rounded-full bg-elevated px-4 text-sm text-ink placeholder:text-secondary focus:outline-none"
                />
                <div className="mt-5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setImportMode(true)}
                    className="flex items-center gap-2 rounded-full bg-elevated px-4 py-2.5 text-xs font-bold text-secondary hover:bg-hover hover:text-ink"
                  >
                    <ImportIcon className="h-4 w-4" />
                    Impor Playlist soniv
                  </button>
                  <button
                    type="button"
                    onClick={submitPlaylist}
                    className="rounded-full bg-accent px-5 py-2.5 text-xs font-bold text-canvas transition-transform duration-200 hover:scale-[1.02]"
                  >
                    Buat playlist
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}
