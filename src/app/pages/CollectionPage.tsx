import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import type { ApiTrack as Track } from '../../../shared/types'
import { searchMusic } from '../lib/api'
import { isYtimgArtwork, lookupItunesArtwork } from '../lib/artwork'
import { themeColorFor } from '../lib/format'
import { filterAndSortTracks, type PlaylistSort } from '../lib/playlistFilter'
import { hydratedTracks } from '../lib/spotify'
import { usePlayerStore } from '../store/playerStore'
import { Cover, IconAction, PlayCircle, TrackTable } from '../components/Media'
import PlaylistToolbar from '../components/PlaylistToolbar'
import Tooltip from '../components/Tooltip'
import { ArrowLeftIcon, HeartIcon, PencilIcon, PinIcon, ShuffleIcon, TrashIcon } from '../components/AppIcons'

type CollectionState = { title?: string; context?: Track[] } | null

const HYDRATION_CONCURRENCY = 3
const HYDRATION_LIMIT = 200

/** Lagu impor tanpa sampul asli: kosong, masih sampul playlist, atau thumbnail 4:3. */
function needsImportedArtwork(track: Track, playlistCover: string): boolean {
  const cover = track.coverUrl || track.thumbnail || ''
  if (!cover) return true
  if (playlistCover && cover === playlistCover) return true
  return isYtimgArtwork(cover)
}

export default function CollectionPage({ variant = 'local' }: { variant?: 'local' | 'liked' }) {
  const { id = '' } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const state = location.state as CollectionState
  const liked = usePlayerStore((state) => state.liked)
  const history = usePlayerStore((state) => state.history)
  const playlists = usePlayerStore((state) => state.playlists)
  const playQueue = usePlayerStore((state) => state.playQueue)
  const shuffle = usePlayerStore((state) => state.shuffle)
  const toggleShuffle = usePlayerStore((state) => state.toggleShuffle)
  const toggleLike = usePlayerStore((state) => state.toggleLike)
  const removeFromPlaylist = usePlayerStore((state) => state.removeFromPlaylist)
  const renamePlaylist = usePlayerStore((state) => state.renamePlaylist)
  const togglePinPlaylist = usePlayerStore((state) => state.togglePinPlaylist)
  const deletePlaylist = usePlayerStore((state) => state.deletePlaylist)
  const clearHistory = usePlayerStore((state) => state.clearHistory)
  const currentTrack = usePlayerStore((state) => state.queue[state.index] ?? null)
  const isPlaying = usePlayerStore((state) => state.isPlaying)
  const spotifyCache = usePlayerStore((state) => state.spotifyCache)
  const coverCache = usePlayerStore((state) => state.coverCache)

  const [remoteTracks, setRemoteTracks] = useState<Track[]>([])
  const [loadingRemote, setLoadingRemote] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<PlaylistSort>('original')

  const local = playlists.find((playlist) => playlist.id === id)
  const baseTracks = useMemo(() => {
    if (variant === 'liked') return liked
    if (id === 'history') return history
    if (local) return hydratedTracks(local.tracks)
    if (state?.context?.length) return state.context
    return remoteTracks
  }, [variant, id, liked, history, local, state, remoteTracks, spotifyCache, coverCache])

  const importedPlaylist = local?.source === 'spotify_import'
  const importedCovers = useMemo(() => {
    if (!importedPlaylist) return []
    const playlistCover = local?.coverUrl || ''
    const seen = new Set<string>()
    return baseTracks
      .map((track) => track.coverUrl || track.thumbnail || '')
      .filter((cover) => {
        if (!cover || cover === playlistCover || seen.has(cover)) return false
        seen.add(cover)
        return true
      })
      .slice(0, 4)
  }, [baseTracks, importedPlaylist, local?.coverUrl])

  useEffect(() => {
    setQuery('')
    setSort('original')
  }, [id, variant])

  // Hidrasi sampul playlist impor di latar belakang: urutan atas dulu,
  // maksimal tiga lookup bersamaan, dan berhenti begitu halaman ditinggalkan.
  useEffect(() => {
    if (variant !== 'local' || !importedPlaylist || !local?.id) return
    const current = usePlayerStore.getState().playlists.find((playlist) => playlist.id === local.id)
    if (!current) return
    const playlistCover = current.coverUrl || ''
    const targets = current.tracks
      .filter((track) => track.source === 'spotify_import'
        && track.title && track.artist
        && needsImportedArtwork(track, playlistCover))
      .slice(0, HYDRATION_LIMIT)
    if (!targets.length) return

    const controller = new AbortController()
    let cursor = 0
    let active = 0
    const pump = () => {
      while (!controller.signal.aborted && active < HYDRATION_CONCURRENCY && cursor < targets.length) {
        const track = targets[cursor]
        cursor += 1
        active += 1
        void lookupItunesArtwork(track, controller.signal)
          .then((coverUrl) => {
            if (!coverUrl || controller.signal.aborted) return
            usePlayerStore.getState().setTrackArtwork(track.id, coverUrl)
          })
          .catch(() => undefined)
          .finally(() => {
            active -= 1
            pump()
          })
      }
    }
    pump()
    return () => controller.abort()
  }, [variant, importedPlaylist, local?.id])

  const visibleTracks = useMemo(
    () => filterAndSortTracks(baseTracks, query, sort),
    [baseTracks, query, sort],
  )

  const title = variant === 'liked'
    ? 'Lagu Disukai'
    : id === 'history'
      ? 'Riwayat Putar'
      : local?.name || state?.title || 'Koleksi'

  useEffect(() => {
    if (variant === 'liked' || !state?.title || local || id === 'history' || state.context?.length) return
    const controller = new AbortController()
    let cancelled = false
    setLoadingRemote(true)
    searchMusic(state.title, 'all', controller.signal)
      .then((result) => {
        if (cancelled) return
        setRemoteTracks(result.songs)
        setLoadingRemote(false)
      })
      .catch((reason: unknown) => {
        if (cancelled) return
        if (!(reason instanceof DOMException && reason.name === 'AbortError')) setLoadingRemote(false)
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [id, variant, state, local])

  const playAll = () => {
    if (visibleTracks.length) playQueue(visibleTracks, 0)
  }
  const playShuffled = () => {
    if (!visibleTracks.length) return
    if (!shuffle) toggleShuffle()
    playQueue(visibleTracks, Math.floor(Math.random() * visibleTracks.length))
  }
  const removeTrack = (track: Track) => {
    if (variant === 'liked') toggleLike(track)
    else if (local) removeFromPlaylist(local.id, track.id)
  }
  const removable = variant === 'liked' || Boolean(local)

  return (
    <div className="pb-12">
      <header
        className="relative overflow-hidden px-6 pb-6 pt-8"
        style={{ background: `linear-gradient(180deg, ${themeColorFor(title)} 0%, rgba(18,18,18,0) 280px)` }}
      >
        <div className="flex items-end gap-5">
          {variant === 'liked' ? (
            <div className="flex h-44 w-44 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#4A7BFF] to-[#9B5CFF] shadow-[0_18px_40px_rgba(0,0,0,0.45)]">
              <HeartIcon className="h-16 w-16 text-white" filled />
            </div>
          ) : importedPlaylist && local?.coverUrl ? (
            <Cover
              src={local.coverUrl}
              videoId={baseTracks[0]?.videoId}
              alt=""
              className="h-44 w-44 rounded-lg shadow-[0_18px_40px_rgba(0,0,0,0.45)]"
              logoClassName="h-16 w-16"
            />
          ) : importedPlaylist && importedCovers.length > 0 ? (
            importedCovers.length >= 4 ? (
              <div className="grid h-44 w-44 shrink-0 grid-cols-2 gap-[2px] overflow-hidden rounded-lg shadow-[0_18px_40px_rgba(0,0,0,0.45)]">
                {importedCovers.map((cover, index) => (
                  <Cover
                    key={`${cover}-${index}`}
                    src={cover}
                    alt=""
                    className="h-full w-full"
                    logoClassName="h-5 w-5"
                  />
                ))}
              </div>
            ) : (
              <Cover
                src={importedCovers[0]}
                videoId={baseTracks[0]?.videoId}
                alt=""
                className="h-44 w-44 rounded-lg shadow-[0_18px_40px_rgba(0,0,0,0.45)]"
                logoClassName="h-16 w-16"
              />
            )
          ) : (
            <Cover src={local?.coverUrl || baseTracks[0]?.thumbnail} videoId={baseTracks[0]?.videoId} alt="" className="h-44 w-44 rounded-lg shadow-[0_18px_40px_rgba(0,0,0,0.45)]" logoClassName="h-16 w-16" />
          )}
          <div className="min-w-0 pb-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/70">
              {variant === 'liked' ? 'Playlist' : id === 'history' ? 'Riwayat' : local?.source === 'spotify_import' ? 'Playlist Impor' : local ? 'Playlist lokal' : 'Koleksi'}
            </p>
            {renaming && local ? (
              <input
                autoFocus
                value={draftName}
                onChange={(event) => setDraftName(event.target.value)}
                onBlur={() => { renamePlaylist(local.id, draftName); setRenaming(false) }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') { renamePlaylist(local.id, draftName); setRenaming(false) }
                  if (event.key === 'Escape') setRenaming(false)
                }}
                aria-label="Ubah nama playlist"
                className="mt-2 h-12 w-full max-w-lg rounded-lg bg-elevated px-4 text-3xl font-extrabold tracking-[-0.05em] text-ink focus:outline-none md:text-5xl"
              />
            ) : (
              <h1 className="mt-2 flex items-center gap-2 truncate text-4xl font-extrabold tracking-[-0.05em] md:text-5xl">
                <span className="truncate">{title}</span>
                {local?.source === 'spotify_import' && (
                  <span className="shrink-0 rounded-full bg-accent/15 px-2 py-1 text-[10px] font-bold uppercase tracking-[0.1em] text-accent">Impor</span>
                )}
              </h1>
            )}
            <p className="mt-3 text-sm text-white/75">
              {baseTracks.length} lagu
              {local && ' • Tersimpan di perangkat ini'}
              {local?.source === 'spotify_import' && ' • Sumber lagu dicocokkan otomatis saat diputar'}
              {id === 'history' && ' • 50 putaran terakhir'}
            </p>
            {local?.description && <p className="mt-1 max-w-lg truncate text-xs text-white/60">{local.description}</p>}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <PlayCircle
            label={`Putar ${title}`}
            playing={Boolean(visibleTracks.length && currentTrack && visibleTracks.some((track) => track.id === currentTrack.id) && isPlaying)}
            onClick={playAll}
          />
          <Tooltip label="Putar dengan urutan acak" side="top">
            <button
              type="button"
              onClick={playShuffled}
              aria-label="Putar dengan urutan acak"
              className="flex h-10 w-10 items-center justify-center rounded-full text-secondary transition-colors duration-200 hover:bg-white/10 hover:text-ink"
            >
              <ShuffleIcon className="h-5 w-5" />
            </button>
          </Tooltip>
          {local && (
            <>
              <IconAction
                label="Ubah nama playlist"
                onClick={() => { setDraftName(local.name); setRenaming(true) }}
              >
                <PencilIcon className="h-5 w-5" />
              </IconAction>
              <IconAction
                label={local.pinned ? 'Lepaskan sematan' : 'Sematkan playlist'}
                onClick={() => togglePinPlaylist(local.id)}
                active={Boolean(local.pinned)}
              >
                <PinIcon className="h-5 w-5" />
              </IconAction>
              <IconAction
                label="Hapus playlist"
                onClick={() => { deletePlaylist(local.id); navigate('/app') }}
              >
                <TrashIcon className="h-5 w-5" />
              </IconAction>
            </>
          )}
          {!local && id === 'history' && baseTracks.length > 0 && (
            <IconAction label="Bersihkan riwayat" onClick={clearHistory}>
              <TrashIcon className="h-5 w-5" />
            </IconAction>
          )}
        </div>
      </header>

      <div className="px-6">
        {loadingRemote && <p className="py-8 text-sm text-secondary">Menyiapkan koleksi…</p>}
        {!loadingRemote && (
          <>
            {baseTracks.length > 0 && (
              <PlaylistToolbar
                query={query}
                onQuery={setQuery}
                sort={sort}
                onSort={setSort}
                count={visibleTracks.length}
                total={baseTracks.length}
              />
            )}
            <TrackTable
              tracks={visibleTracks}
              context={visibleTracks}
              playlistId={local?.id}
              playlistCover={local?.coverUrl}
              removable={removable}
              onRemove={removable ? removeTrack : undefined}
              emptyLabel={query.trim()
                ? 'Tidak ada lagu yang cocok dengan pencarian ini.'
                : variant === 'liked' ? 'Belum ada lagu yang disukai.' : 'Belum ada lagu di koleksi ini.'}
            />
          </>
        )}
        <button
          type="button"
          onClick={() => window.history.back()}
          className="mt-8 inline-flex items-center gap-2 rounded-full bg-elevated px-4 py-2 text-xs font-bold text-secondary hover:bg-hover hover:text-ink"
        >
          <ArrowLeftIcon className="h-3.5 w-3.5" />
          Kembali
        </button>
      </div>
    </div>
  )
}
