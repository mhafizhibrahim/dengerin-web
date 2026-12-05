import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import type { ApiTrack as Track } from '../../../shared/types'
import { fetchYtmPlaylist } from '../lib/api'
import { useArtworkColor } from '../lib/color'
import { filterAndSortTracks, type PlaylistSort } from '../lib/playlistFilter'
import { usePlayerStore } from '../store/playerStore'
import { CheckIcon, PlusIcon, ShuffleIcon } from '../components/AppIcons'
import { Cover, PlayCircle, TrackTable } from '../components/Media'
import PlaylistToolbar from '../components/PlaylistToolbar'

export default function YtmPlaylistPage() {
  const { id = '' } = useParams()
  const [playlist, setPlaylist] = useState<Awaited<ReturnType<typeof fetchYtmPlaylist>> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<PlaylistSort>('original')
  const playlists = usePlayerStore((state) => state.playlists)
  const playQueue = usePlayerStore((state) => state.playQueue)
  const shuffle = usePlayerStore((state) => state.shuffle)
  const toggleShuffle = usePlayerStore((state) => state.toggleShuffle)
  const saveYtmPlaylist = usePlayerStore((state) => state.saveYtmPlaylist)
  const gradient = useArtworkColor(playlist?.coverUrl, playlist?.tracks[0]?.videoId)

  useEffect(() => {
    if (!id) {
      setError('Playlist tidak ditemukan.')
      setLoading(false)
      return
    }
    const controller = new AbortController()
    let cancelled = false
    setLoading(true)
    setError('')
    fetchYtmPlaylist(id, controller.signal)
      .then((value) => {
        if (cancelled) return
        setPlaylist(value)
        setLoading(false)
      })
      .catch((reason: unknown) => {
        if (cancelled) return
        if (reason instanceof DOMException && reason.name === 'AbortError') return
        setError(reason instanceof Error ? reason.message : 'Playlist gagal dimuat')
        setLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [id])

  useEffect(() => {
    setQuery('')
    setSort('original')
  }, [id])

  const tracks = useMemo<Track[]>(() => (playlist?.tracks ?? []).map((track) => ({
    id: track.videoId,
    videoId: track.videoId,
    title: track.title,
    artist: track.artist,
    artists: [track.artist],
    duration: track.duration,
    thumbnail: track.coverUrl,
    coverUrl: track.coverUrl,
    source: 'ytm',
  })), [playlist])

  const visibleTracks = useMemo(
    () => filterAndSortTracks(tracks, query, sort),
    [tracks, query, sort],
  )
  const saved = Boolean(playlist && playlists.some((item) => item.ytmPlaylistId === playlist.playlistId))
  const playbackContext = {
    name: playlist?.title ?? 'Playlist YouTube Music',
    path: `/app/ytm-playlist/${encodeURIComponent(id)}`,
  }

  const playAll = () => {
    if (visibleTracks.length) playQueue(visibleTracks, 0, playbackContext)
  }
  const shuffleAll = () => {
    if (!visibleTracks.length) return
    // Shuffle yang sudah aktif tidak boleh dimatikan oleh tombol ini; cukup
    // pilih lagu pertama acak lalu biarkan playQueue membangun order baru.
    if (!shuffle) toggleShuffle()
    playQueue(visibleTracks, Math.floor(Math.random() * visibleTracks.length), playbackContext)
  }

  if (loading) {
    return (
      <div className="px-6 pb-12 pt-8">
        <div className="h-64 animate-pulse rounded-2xl bg-white/[0.04]" />
        <div className="mt-6 h-8 w-1/3 animate-pulse rounded bg-white/[0.04]" />
        <div className="mt-6 space-y-3">
          {[0, 1, 2, 3, 4].map((item) => (
            <div key={item} className="h-12 animate-pulse rounded-lg bg-white/[0.03]" />
          ))}
        </div>
      </div>
    )
  }

  if (error || !playlist) {
    return (
      <div className="px-6 py-20 text-center">
        <p className="text-sm text-secondary">{error || 'Playlist tidak ditemukan.'}</p>
      </div>
    )
  }

  return (
    <div className="px-6 pb-12">
      <div className="pointer-events-none relative -mx-6 -mt-5 h-72 overflow-hidden" aria-hidden="true">
        <div
          className="h-full w-full scale-125 opacity-30 blur-3xl"
          style={{ backgroundImage: `url(${playlist.coverUrl})`, backgroundPosition: 'center', backgroundSize: 'cover' }}
        />
        <div
          className="absolute inset-0 h-full w-full"
          style={{ background: `linear-gradient(180deg, ${gradient} 0%, rgba(18,18,18,0) 100%)` }}
        />
      </div>

      <div className="relative -mt-56 flex flex-col gap-6 md:flex-row md:items-end">
        <Cover
          src={playlist.coverUrl}
          videoId={playlist.tracks[0]?.videoId}
          alt=""
          className="h-48 w-48 rounded-lg shadow-[0_18px_50px_rgba(0,0,0,0.55)] md:h-60 md:w-60"
          logoClassName="h-16 w-16"
        />
        <div className="min-w-0 pb-1">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-secondary">Playlist YouTube Music</p>
          <h1 className="mt-2 text-4xl font-extrabold leading-[1.05] tracking-[-0.05em] md:text-5xl">{playlist.title}</h1>
          <p className="mt-3 text-sm text-secondary">
            {playlist.author} • {playlist.trackCount || tracks.length} lagu
          </p>
          {playlist.description && (
            <p className="mt-3 line-clamp-3 max-w-2xl text-sm leading-relaxed text-secondary">{playlist.description}</p>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <PlayCircle
              size="md"
              label="Putar Semua"
              playing={false}
              onClick={playAll}
              className="!h-14 !w-14"
            />
            <span className="text-sm font-bold text-ink">Putar Semua</span>
            <button
              type="button"
              onClick={shuffleAll}
              className="flex h-10 items-center gap-2 rounded-full bg-elevated px-4 text-xs font-bold text-secondary transition-colors duration-200 hover:bg-hover hover:text-ink"
            >
              <ShuffleIcon className="h-4 w-4" />
              Shuffle
            </button>
            <button
              type="button"
              onClick={() => saveYtmPlaylist(playlist)}
              disabled={saved}
              className={`flex h-10 items-center gap-2 rounded-full px-4 text-xs font-bold transition-colors duration-200 ${
                saved
                  ? 'bg-accent/15 text-accent'
                  : 'bg-elevated text-secondary hover:bg-hover hover:text-ink'
              }`}
            >
              {saved ? <CheckIcon className="h-4 w-4" /> : <PlusIcon className="h-4 w-4" />}
              {saved ? 'Tersimpan' : 'Simpan ke Koleksi'}
            </button>
          </div>
        </div>
      </div>

      <section className="mt-9 rounded-2xl bg-panel p-4">
        <h2 className="mb-3 px-2 text-lg font-bold tracking-[-0.03em]">Daftar Lagu</h2>
        {tracks.length > 0 && (
          <PlaylistToolbar
            query={query}
            onQuery={setQuery}
            sort={sort}
            onSort={setSort}
            count={visibleTracks.length}
            total={tracks.length}
          />
        )}
        <TrackTable
          tracks={visibleTracks}
          context={visibleTracks}
          playlistId={playlist.id}
          playlistCover={playlist.coverUrl}
          showAlbum={false}
          emptyLabel={query.trim()
            ? 'Tidak ada lagu yang cocok dengan pencarian ini.'
            : 'Playlist ini belum memiliki lagu yang dapat diputar.'}
        />
      </section>
    </div>
  )
}
