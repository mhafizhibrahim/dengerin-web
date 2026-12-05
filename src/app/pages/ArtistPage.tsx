import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { useParams, useSearchParams } from 'react-router-dom'
import { cardVariants, staggerContainer } from '../lib/motion'
import type { ApiArtistDetail, ApiTrack as Track } from '../../../shared/types'
import { fetchArtist } from '../lib/api'
import { themeColorFor } from '../lib/format'
import { usePlayerStore } from '../store/playerStore'
import { Cover, PlayCircle, TrackTable } from '../components/Media'
import { CheckIcon, ShuffleIcon, VerifiedIcon } from '../components/AppIcons'
import Tooltip from '../components/Tooltip'

export default function ArtistPage() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const name = params.get('name')?.trim() || ''
  const [artist, setArtist] = useState<ApiArtistDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [expanded, setExpanded] = useState(false)
  const playQueue = usePlayerStore((state) => state.playQueue)
  const shuffle = usePlayerStore((state) => state.shuffle)
  const toggleShuffle = usePlayerStore((state) => state.toggleShuffle)
  const following = usePlayerStore((state) => state.following)
  const toggleFollow = usePlayerStore((state) => state.toggleFollow)
  const currentTrack = usePlayerStore((state) => state.queue[state.index] ?? null)
  const isPlaying = usePlayerStore((state) => state.isPlaying)

  useEffect(() => {
    const controller = new AbortController()
    let cancelled = false
    setLoading(true)
    setError('')
    fetchArtist(id, name, controller.signal)
      .then((value) => {
        if (cancelled) return
        setArtist(value)
        setLoading(false)
      })
      .catch((reason: unknown) => {
        if (cancelled) return
        if (reason instanceof DOMException && reason.name === 'AbortError') return
        setError(reason instanceof Error ? reason.message : 'Artis gagal dimuat')
        setLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [id, name])

  const title = artist?.name || name || 'Artis'
  const tracks = useMemo(() => artist?.topTracks ?? [], [artist])
  const visible = expanded ? tracks : tracks.slice(0, 5)
  const artistId = artist?.id || id || name
  const isFollowing = following.includes(artistId)
  const tint = themeColorFor(title)
  const activeInList = Boolean(currentTrack && tracks.some((track) => track.id === currentTrack.id))
  const banner = artist?.banner
  const cards = artist?.albums?.length
    ? artist.albums.map((item) => ({
        key: item.id,
        title: item.title,
        subtitle: item.subtitle || 'Rilisan',
        thumbnail: item.thumbnail,
        videoId: '',
      }))
    : tracks.slice(0, 8).map((track: Track) => ({
        key: track.id,
        title: track.title,
        subtitle: track.artist,
        thumbnail: track.thumbnail,
        videoId: track.videoId,
      }))

  const playAll = () => {
    if (tracks.length) playQueue(tracks, 0)
  }
  const playShuffled = () => {
    if (!tracks.length) return
    if (!shuffle) toggleShuffle()
    playQueue(tracks, Math.floor(Math.random() * tracks.length))
  }

  return (
    <div className="pb-12">
      <header className="relative flex min-h-[300px] items-end overflow-hidden p-6">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-cover bg-center"
          style={{
            backgroundImage: banner
              ? `linear-gradient(180deg, rgba(18,18,18,0.25) 0%, rgba(18,18,18,0.45) 45%, #121212 100%), url("${banner}")`
              : `linear-gradient(180deg, ${tint} 0%, rgba(18,18,18,0) 100%)`,
          }}
        />
        <div className="relative w-full">
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-white/80">
            <VerifiedIcon className="h-4 w-4 text-accent" /> Verified Artist
          </p>
          <h1 className="mt-3 truncate text-5xl font-black tracking-tight text-white xl:text-7xl">{title}</h1>
          <p className="mt-3 text-sm text-white/70">
            {artist?.audience || 'Artis di YouTube Music'} • {tracks.length || '—'} lagu populer tersedia
          </p>

          <div className="mt-6 flex items-center gap-3">
            <button
              type="button"
              aria-label={`Putar lagu ${title}`}
              onClick={playAll}
              className="flex h-14 w-14 items-center justify-center rounded-full bg-accent text-black transition-transform duration-200 hover:scale-105 active:scale-95"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-6 w-6 translate-x-[1px]" aria-hidden="true">
                <path d="M8 5.4v13.2L19 12 8 5.4Z" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => toggleFollow(artistId)}
              className={`rounded-full px-5 py-2.5 text-xs font-bold transition-colors duration-200 ${
                isFollowing ? 'bg-white/10 text-white hover:bg-white/20' : 'bg-white text-black hover:bg-white/90'
              }`}
            >
              {isFollowing ? 'Following' : 'Follow'}
            </button>
            <Tooltip label="Putar dengan urutan acak" side="top">
              <button
                type="button"
                aria-label="Putar dengan urutan acak"
                onClick={playShuffled}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-black/25 text-white transition-colors duration-200 hover:bg-black/45"
              >
                <ShuffleIcon className="h-5 w-5" />
              </button>
            </Tooltip>
            {activeInList && isPlaying && <span className="ml-1 text-[11px] font-bold text-accent">Sedang diputar</span>}
          </div>
        </div>
      </header>

      <div className="px-6">
        {loading && <p className="py-10 text-sm text-secondary">Memuat profil artis…</p>}
        {!loading && error && <p className="py-10 text-sm text-secondary">{error}</p>}

        {!loading && !error && (
          <>
            <section className="mt-2">
              <div className="mb-2 flex items-end justify-between gap-3">
                <h2 className="text-2xl font-bold tracking-[-0.03em] text-white">Populer</h2>
                {tracks.length > 5 && (
                  <button
                    type="button"
                    onClick={() => setExpanded((value) => !value)}
                    className="text-xs font-bold text-secondary transition-colors duration-200 hover:text-white hover:underline"
                  >
                    {expanded ? 'Lihat lebih sedikit' : 'Lihat lainnya'}
                  </button>
                )}
              </div>
              <TrackTable
                tracks={visible}
                context={tracks}
                emptyLabel="Lagu artis ini belum tersedia untuk diputar."
              />
            </section>

            <section className="mt-8">
              <h2 className="mb-3 text-2xl font-bold tracking-[-0.03em] text-white">Diskografi</h2>
              {cards.length ? (
                <motion.div variants={staggerContainer} initial="hidden" animate="show" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                  {cards.map((card) => (
                    <motion.article
                      key={card.key}
                      variants={cardVariants}
                      whileHover="hover"
                      className="group relative min-w-0 overflow-hidden rounded-xl bg-panel p-3 transition-colors duration-200 hover:bg-elevated"
                    >
                      <div className="relative aspect-square w-full overflow-hidden rounded-lg">
                        <Cover src={card.thumbnail} videoId={card.videoId} alt="" className="h-full w-full rounded-lg transition-transform duration-300 ease-soft group-hover:scale-[1.04]" logoClassName="h-10 w-10" />
                        <span className="absolute bottom-2 right-2 translate-y-2 opacity-0 transition-[opacity,translate] duration-200 group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100">
                          <PlayCircle
                            size="md"
                            label={`Putar ${card.title}`}
                            playing={activeInList && isPlaying}
                            onClick={playAll}
                          />
                        </span>
                      </div>
                      <p className="mt-3 truncate text-sm font-bold text-white">{card.title}</p>
                      <p className="mt-0.5 truncate text-xs text-secondary">{card.subtitle}</p>
                    </motion.article>
                  ))}
                </motion.div>
              ) : (
                <p className="text-sm text-secondary">Rilisan artis ini belum tersedia.</p>
              )}
            </section>

            <section className="mt-8">
              <div className="rounded-2xl bg-panel p-6">
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted">Tentang</p>
                <h2 className="mt-2 text-xl font-bold text-white">{title}</h2>
                <p className="mt-3 text-sm leading-relaxed text-secondary">
                  {artist?.bio || `Profil dan katalog lagu ${title} tersedia untuk diputar langsung di soniv.`}
                </p>
                {artist?.audience && (
                  <p className="mt-4 flex items-center gap-2 text-xs font-semibold text-white">
                    <CheckIcon className="h-4 w-4 text-accent" /> {artist.audience}
                  </p>
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  )
}
