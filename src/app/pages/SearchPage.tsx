import { useEffect, useState, type MouseEvent } from 'react'
import { motion } from 'framer-motion'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { cardVariants, staggerContainer } from '../lib/motion'
import type {
  ApiArtist,
  ApiTrack,
  BrowseCategory,
  SearchResponse,
  YtmPlaylistResponse,
  YtmPlaylistSummary,
} from '../../../shared/types'
import { BROWSE_CATEGORIES } from '../../../shared/browseCategories'
import { fetchBrowseCategories, fetchYtmPlaylist, searchMusic, type SearchType } from '../lib/api'
import { categoryArtworkFallback, safeArtworkUrl, squareCropClass } from '../lib/artwork'
import { formatTime } from '../lib/format'
import { usePlayerStore } from '../store/playerStore'
import { Cover, IconAction, PlayCircle, ShelfScroller } from '../components/Media'
import { CloseIcon, HeartIcon } from '../components/AppIcons'
import TrackMenu from '../components/TrackMenu'
import Tooltip from '../components/Tooltip'

const RECENT_KEY = 'dengerin-recent-searches'
const BROWSE_CACHE_KEY = 'dengerin-browse-categories-v3'
const BATCH_SIZE = 12

type Filter = 'all' | 'songs' | 'artists' | 'playlists'

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'songs', label: 'Lagu' },
  { id: 'artists', label: 'Artis' },
  { id: 'playlists', label: 'Playlist' },
]

interface BrowseCache {
  expiresAt: number
  categories: BrowseCategory[]
}

function catalogCard(id: string): BrowseCategory {
  const def = BROWSE_CATEGORIES.find((item) => item.id === id)
  return { id, title: def?.title ?? id, color: def?.color ?? '#1E3264', coverUrl: '', coverFallbackUrl: '' }
}

function readBrowseCache(): BrowseCategory[] {
  try {
    const raw = window.localStorage.getItem(BROWSE_CACHE_KEY)
    const parsed = raw ? JSON.parse(raw) as Partial<BrowseCache> : null
    if (parsed && Array.isArray(parsed.categories) && typeof parsed.expiresAt === 'number' && parsed.expiresAt > Date.now()) {
      return parsed.categories.filter((item): item is BrowseCategory =>
        Boolean(item && typeof item.id === 'string' && typeof item.coverUrl === 'string' && item.coverUrl))
    }
  } catch {
    // Cache rusak diabaikan; endpoint akan dimuat ulang.
  }
  return []
}

function writeBrowseCache(incoming: BrowseCategory[], expiresAt: number): void {
  try {
    const merged = new Map(readBrowseCache().map((item) => [item.id, item]))
    for (const item of incoming) merged.set(item.id, item)
    const cache: BrowseCache = { expiresAt, categories: [...merged.values()] }
    window.localStorage.setItem(BROWSE_CACHE_KEY, JSON.stringify(cache))
  } catch {
    // Penyimpanan penuh tidak boleh menggagalkan tampilan kategori.
  }
}

function initialCategories(): BrowseCategory[] {
  const cached = new Map(readBrowseCache().map((item) => [item.id, item]))
  return BROWSE_CATEGORIES.map((def) => cached.get(def.id) ?? catalogCard(def.id))
}

function isArtist(value: SearchResponse['topResult']): value is ApiArtist {
  return Boolean(value && 'name' in value)
}

function playableYtmTracks(playlist: YtmPlaylistResponse): ApiTrack[] {
  return playlist.tracks.map((track) => ({
    id: track.videoId,
    videoId: track.videoId,
    title: track.title,
    artist: track.artist,
    artists: [track.artist],
    duration: track.duration,
    thumbnail: track.coverUrl,
    coverUrl: track.coverUrl,
    source: 'ytm',
  }))
}

function readRecent(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_KEY)
    const parsed = raw ? JSON.parse(raw) as unknown : []
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string').slice(0, 8) : []
  } catch {
    return []
  }
}

function PlayIconSmall() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4 text-white" aria-hidden="true">
      <path d="M8 5.5v13L19 12 8 5.5Z" />
    </svg>
  )
}

function CategoryCard({
  category,
  revealed,
  onSelect,
  onRefresh,
}: {
  category: BrowseCategory
  revealed: boolean
  onSelect: (id: string) => void
  onRefresh: (id: string) => void
}) {
  const [src, setSrc] = useState(() => safeArtworkUrl(category.coverUrl))
  const [loaded, setLoaded] = useState(false)
  const [usedFallback, setUsedFallback] = useState(false)
  const [retried, setRetried] = useState(false)

  useEffect(() => {
    setSrc(safeArtworkUrl(category.coverUrl))
    setLoaded(false)
    setUsedFallback(false)
    setRetried(false)
  }, [category.coverUrl])

  const handleError = () => {
    if (!usedFallback && category.coverFallbackUrl && category.coverFallbackUrl !== src) {
      setUsedFallback(true)
      setSrc(safeArtworkUrl(category.coverFallbackUrl))
      return
    }
    if (!retried && !usedFallback) {
      setRetried(true)
      onRefresh(category.id)
      return
    }
    setSrc('')
  }

  const showShimmer = Boolean(src) && !loaded
  const showFallback = !src
  const fallbackArt = categoryArtworkFallback(category.color)

  return (
    <motion.button
      type="button"
      onClick={() => onSelect(category.id)}
      style={{ backgroundColor: category.color }}
      variants={cardVariants}
      whileHover="hover"
      className="group relative aspect-[16/10] min-h-[145px] w-full min-w-0 cursor-pointer overflow-hidden rounded-lg p-4 text-left hover:brightness-110"
    >
      <span className="pointer-events-none absolute inset-0 bg-gradient-to-br from-black/10 via-transparent to-black/25" aria-hidden="true" />

      {showShimmer && (
        <span className="pointer-events-none absolute -bottom-2 -right-4 h-[100px] w-[100px] rotate-[25deg] overflow-hidden rounded-md bg-white/10 xl:h-[112px] xl:w-[112px]" aria-hidden="true">
          <span className="animate-shimmer absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent" />
        </span>
      )}

      {!showFallback && revealed && (
        <span className="absolute -bottom-2 -right-4 h-[100px] w-[100px] rotate-[25deg] overflow-hidden rounded-md shadow-[0_6px_20px_rgba(0,0,0,0.45)] transition-transform duration-300 ease-out group-hover:rotate-[22deg] group-hover:scale-105 xl:h-[112px] xl:w-[112px]">
          <img
            key={src}
            src={src}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={() => setLoaded(true)}
            onError={handleError}
            className={`h-full w-full object-cover transition-opacity duration-300 ${squareCropClass(src)} ${loaded ? 'opacity-100' : 'opacity-0'}`}
          />
        </span>
      )}

      {showFallback && (
        <span className="absolute -bottom-2 -right-4 h-[100px] w-[100px] rotate-[25deg] overflow-hidden rounded-md shadow-[0_6px_20px_rgba(0,0,0,0.45)] xl:h-[112px] xl:w-[112px]" aria-hidden="true">
          <img
            src={fallbackArt}
            alt=""
            decoding="async"
            className="h-full w-full object-cover"
          />
        </span>
      )}

      <span className="relative z-10 block max-w-[68%] text-[18px] font-extrabold leading-snug tracking-[-0.03em] text-white [overflow-wrap:break-word] [word-break:normal] sm:max-w-[70%] sm:text-[20px] xl:max-w-[72%] xl:text-[22px]">
        {category.title}
      </span>
    </motion.button>
  )
}

function PlaylistCard({ playlist, className = 'w-[152px] shrink-0' }: { playlist: YtmPlaylistSummary; className?: string }) {
  const navigate = useNavigate()
  const playTrack = usePlayerStore((state) => state.playTrack)
  const [loading, setLoading] = useState(false)

  const open = () => navigate(`/app/ytm-playlist/${encodeURIComponent(playlist.id)}`)

  const playFirst = async (event: MouseEvent) => {
    event.stopPropagation()
    if (loading) return
    setLoading(true)
    try {
      const detail = await fetchYtmPlaylist(playlist.id)
      const tracks = playableYtmTracks(detail)
      const first = tracks[0]
      if (!first) return
      playTrack(first, tracks, {
        name: detail.title,
        path: `/app/ytm-playlist/${encodeURIComponent(playlist.id)}`,
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <motion.article
      role="button"
      tabIndex={0}
      onClick={open}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          open()
        }
      }}
      variants={cardVariants}
      whileHover="hover"
      className={`group relative min-w-0 cursor-pointer overflow-hidden rounded-xl bg-panel p-3 text-left transition-colors duration-200 hover:bg-elevated ${className}`}
    >
      <div className="relative aspect-square w-full overflow-hidden rounded-lg">
        <Cover src={playlist.coverUrl} alt="" className="h-full w-full rounded-lg transition-transform duration-300 ease-soft group-hover:scale-[1.04]" logoClassName="h-10 w-10" />
        <Tooltip label={`Putar ${playlist.title}`} side="top" wrapperClassName="absolute bottom-2 right-2 translate-y-2 opacity-0 transition-[opacity,translate] duration-200 group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100">
          <button
            type="button"
            aria-label={`Putar ${playlist.title}`}
            onClick={(event) => void playFirst(event)}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-accent text-canvas shadow-[0_8px_18px_rgba(0,0,0,0.5)] transition-transform duration-200 hover:scale-105 active:scale-95 disabled:opacity-60"
            disabled={loading}
          >
            <PlayIconSmall />
          </button>
        </Tooltip>
      </div>
      <Tooltip label={playlist.title} side="top" wrapperClassName="mt-3 block min-w-0">
        <p className="truncate text-sm font-bold">{playlist.title}</p>
      </Tooltip>
      <p className="truncate text-xs text-secondary">{playlist.author || 'YouTube Music'}</p>
      <p className="mt-0.5 text-[11px] text-muted">
        Playlist{playlist.trackCount ? ` • ${playlist.trackCount} lagu` : ''}
      </p>
    </motion.article>
  )
}

function SongRows({ tracks }: { tracks: ApiTrack[] }) {
  const navigate = useNavigate()
  const liked = usePlayerStore((state) => state.liked)
  const currentTrack = usePlayerStore((state) => state.queue[state.index] ?? null)
  const isPlaying = usePlayerStore((state) => state.isPlaying)
  const playTrack = usePlayerStore((state) => state.playTrack)
  const toggleLike = usePlayerStore((state) => state.toggleLike)

  return (
    <div className="space-y-1">
      {tracks.map((track) => {
        const active = currentTrack?.id === track.id
        const isLiked = liked.some((item) => item.id === track.id)
        return (
          <div key={track.id} className="group flex items-center gap-3 rounded-lg p-2 transition-colors duration-200 hover:bg-ink/[0.07]">
            <button
              type="button"
              aria-label={`Putar ${track.title}`}
              onClick={() => playTrack(track, tracks)}
              className="relative h-11 w-11 shrink-0"
            >
              <Cover src={track.thumbnail} videoId={track.videoId} alt="" className="h-11 w-11 rounded-md" logoClassName="h-5 w-5" />
              <span className="absolute inset-0 flex items-center justify-center rounded-md bg-black/50 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                {active && isPlaying ? <span className="h-2 w-2 rounded-full bg-accent" /> : <PlayIconSmall />}
              </span>
            </button>
            <div className="min-w-0 flex-1">
              <p className={`truncate text-[13px] font-bold ${active ? 'text-accent' : 'text-ink'}`}>{track.title}</p>
              <button
                type="button"
                onClick={() => navigate(`/app/artist/${encodeURIComponent(track.channelId || track.artist)}?name=${encodeURIComponent(track.artist)}`)}
                className="block max-w-full truncate text-xs text-secondary hover:text-ink hover:underline"
              >
                {track.artist}
              </button>
            </div>
            <IconAction label={isLiked ? 'Hapus dari Disukai' : 'Tambah ke Disukai'} onClick={() => toggleLike(track)} active={isLiked}>
              <HeartIcon className="kinetic-icon kinetic-heart h-4 w-4" filled={isLiked} />
            </IconAction>
            <span className="w-10 text-right text-xs tabular-nums text-secondary">{formatTime(track.duration)}</span>
            <TrackMenu track={track} />
          </div>
        )
      })}
    </div>
  )
}

export default function SearchPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const query = params.get('q')?.trim() ?? ''
  const [result, setResult] = useState<SearchResponse | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [recent, setRecent] = useState<string[]>(readRecent)
  const [browseCategories, setBrowseCategories] = useState<BrowseCategory[]>(initialCategories)
  const [browseLoading, setBrowseLoading] = useState(() => readBrowseCache().length < BROWSE_CATEGORIES.length)
  const [visibleCount, setVisibleCount] = useState(BATCH_SIZE)
  const currentTrack = usePlayerStore((state) => state.queue[state.index] ?? null)
  const isPlaying = usePlayerStore((state) => state.isPlaying)
  const playTrack = usePlayerStore((state) => state.playTrack)

  useEffect(() => setFilter('all'), [query])

  useEffect(() => {
    if (!query) {
      setResult(null)
      setError('')
      setLoading(false)
      return
    }
    const controller = new AbortController()
    let cancelled = false
    setLoading(true)
    setError('')
    searchMusic(query, filter as SearchType, controller.signal)
      .then((data) => {
        if (cancelled) return
        setResult(data)
        setLoading(false)
      })
      .catch((reason: unknown) => {
        if (cancelled) return
        if (reason instanceof DOMException && reason.name === 'AbortError') return
        setError(reason instanceof Error ? reason.message : 'Pencarian gagal')
        setLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [query, filter])

  useEffect(() => {
    if (!query) return
    setRecent((previous) => {
      const next = [query, ...previous.filter((item) => item.toLowerCase() !== query.toLowerCase())].slice(0, 8)
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(next))
      return next
    })
  }, [query])

  // Gambar dimuat bertahap 12 → 12 → 12 di latar belakang agar tidak memicu rate-limit.
  useEffect(() => {
    if (query) return
    const cachedIds = new Set(readBrowseCache().map((item) => item.id))
    const missing = BROWSE_CATEGORIES.map((item) => item.id).filter((id) => !cachedIds.has(id))
    if (!missing.length) {
      setBrowseLoading(false)
      return
    }
    const controller = new AbortController()
    let cancelled = false
    const loadBatches = async () => {
      setBrowseLoading(true)
      for (let offset = 0; offset < missing.length; offset += BATCH_SIZE) {
        const batch = missing.slice(offset, offset + BATCH_SIZE)
        try {
          const data = await fetchBrowseCategories(`ids=${batch.join(',')}`, controller.signal)
          if (cancelled) return
          const loaded = new Map(data.categories.map((item) => [item.id, item]))
          setBrowseCategories((previous) => previous.map((item) => loaded.get(item.id) ?? item))
          writeBrowseCache(data.categories, data.expiresAt)
        } catch (reason) {
          if (cancelled || (reason instanceof DOMException && reason.name === 'AbortError')) return
          break
        }
        if (offset + BATCH_SIZE < missing.length) {
          await new Promise<void>((resolve) => window.setTimeout(resolve, 250))
        }
      }
      if (!cancelled) setBrowseLoading(false)
    }
    void loadBatches()
    return () => { cancelled = true; controller.abort() }
  }, [query])

  // Buka gambar 12 kartu per langkah supaya koneksi tidak dibanjiri sekaligus.
  useEffect(() => {
    if (query) {
      setVisibleCount(BATCH_SIZE)
      return
    }
    let count = BATCH_SIZE
    const timer = window.setInterval(() => {
      count = Math.min(count + BATCH_SIZE, BROWSE_CATEGORIES.length)
      setVisibleCount(count)
      if (count >= BROWSE_CATEGORIES.length) window.clearInterval(timer)
    }, 250)
    return () => window.clearInterval(timer)
  }, [query])

  const applyQuery = (value: string) => {
    const trimmed = value.trim()
    if (trimmed) navigate(`/app/search?q=${encodeURIComponent(trimmed)}`)
  }

  const refreshCover = (id: string) => {
    const stamp = Date.now()
    void fetchBrowseCategories(`ids=${id}&refresh=1&t=${stamp}`)
      .then((data) => {
        const fresh = data.categories[0]
        if (!fresh?.coverUrl) return
        setBrowseCategories((previous) => previous.map((item) => item.id === id ? fresh : item))
        writeBrowseCache([fresh], data.expiresAt)
      })
      .catch(() => {
        // Kegagalan retry tetap memakai warna solid + judul kategori.
      })
  }

  const removeRecent = (value: string) => {
    setRecent((previous) => {
      const next = previous.filter((item) => item !== value)
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(next))
      return next
    })
  }

  const clearRecent = () => {
    setRecent([])
    window.localStorage.removeItem(RECENT_KEY)
  }

  const top = result?.topResult ?? null
  const topActive = Boolean(top && currentTrack?.id === top.id)

  return (
    <div className="px-6 pb-12 pt-5">
      {query && (
        <h1 className="mb-5 truncate text-2xl font-extrabold tracking-[-0.04em]">
          Hasil untuk “{query}”
        </h1>
      )}

      {!query && (
        <>
          {recent.length > 0 && (
            <section>
              <div className="mb-3 flex items-center justify-between gap-3 px-1">
                <h2 className="text-xl font-bold tracking-[-0.03em]">Pencarian Terakhir</h2>
                <button
                  type="button"
                  onClick={clearRecent}
                  className="text-xs font-semibold text-secondary transition-colors duration-200 hover:text-ink hover:underline"
                >
                  Bersihkan semua
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {recent.map((item) => (
                  <div key={item} className="flex items-center gap-1 rounded-lg bg-panel pl-4 pr-1.5 text-sm font-semibold text-secondary transition-colors duration-200 hover:bg-elevated hover:text-ink">
                    <button type="button" onClick={() => applyQuery(item)} className="py-2.5">{item}</button>
                    <button
                      type="button"
                      onClick={() => removeRecent(item)}
                      aria-label={`Hapus ${item} dari riwayat`}
                      className="flex h-6 w-6 items-center justify-center rounded-full bg-ink/[0.06] transition-colors duration-200 hover:bg-ink/[0.12]"
                    >
                      <CloseIcon className="kinetic-icon kinetic-close h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className={recent.length ? 'mt-8' : ''}>
            <h2 className="mb-4 text-2xl font-bold tracking-[-0.02em] text-ink">Jelajahi Semua</h2>
            <motion.div variants={staggerContainer} initial="hidden" animate="show" className="grid grid-cols-2 gap-5 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
              {browseCategories.map((category, index) => (
                <CategoryCard
                  key={category.id}
                  category={category}
                  revealed={index < visibleCount}
                  onSelect={(id) => navigate(`/app/category/${id}`)}
                  onRefresh={refreshCover}
                />
              ))}
            </motion.div>
            {browseLoading && (
              <p className="mt-3 text-xs text-secondary">Menyiapkan sampul kategori…</p>
            )}
          </section>
        </>
      )}

      {query && (
        <>
          <div className="mb-5 flex flex-wrap gap-2">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`rounded-full px-4 py-2 text-xs font-bold transition-colors duration-200 ${
                  filter === item.id ? 'bg-ink text-canvas' : 'bg-elevated text-secondary hover:bg-hover hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {loading && (
            <div className="grid grid-cols-2 gap-3 max-xl:grid-cols-1">
              <div className="h-64 animate-pulse rounded-xl bg-ink/[0.04]" />
              <div className="h-64 animate-pulse rounded-xl bg-ink/[0.04]" />
            </div>
          )}
          {!loading && error && <p className="text-sm text-secondary">{error}</p>}

          {!loading && !error && result && filter === 'all' && (
            <>
              <div className="grid grid-cols-2 gap-3 max-xl:grid-cols-1">
                <article className="group relative flex min-h-[248px] min-w-0 flex-col overflow-hidden rounded-2xl bg-panel p-5">
                  <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted">Hasil Teratas</p>
                  {top ? (
                    <>
                      <Cover
                        src={top.thumbnail}
                        alt=""
                        className={`mt-5 h-32 w-32 rounded-lg ${isArtist(top) ? '!rounded-full' : ''}`}
                        logoClassName="h-12 w-12"
                      />
                      <div className="mt-4 flex items-end justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xl font-extrabold tracking-[-0.04em]">
                            {isArtist(top) ? top.name : top.title}
                          </p>
                          <p className="mt-1 truncate text-sm text-secondary">{isArtist(top) ? 'Artis' : top.artist}</p>
                          <button
                            type="button"
                            onClick={() => isArtist(top)
                              ? navigate(`/app/artist/${top.id}?name=${encodeURIComponent(top.name)}`)
                              : playTrack(top, result.songs)}
                            className="mt-4 max-w-full truncate text-xs font-bold text-secondary hover:text-ink hover:underline"
                          >
                            {isArtist(top) ? 'Lihat profil artis' : 'Putar sekarang'}
                          </button>
                        </div>
                        {!isArtist(top) && (
                          <PlayCircle
                            label={`Putar ${top.title}`}
                            playing={topActive && isPlaying}
                            onClick={() => playTrack(top, result.songs)}
                            className="shrink-0"
                          />
                        )}
                      </div>
                    </>
                  ) : (
                    <p className="mt-8 text-sm text-secondary">Tidak ada hasil teratas untuk pencarian ini.</p>
                  )}
                </article>

                <section className="rounded-2xl bg-panel p-4">
                  <div className="mb-2 flex items-center justify-between px-2">
                    <h2 className="text-lg font-bold tracking-[-0.03em]">Lagu</h2>
                    {result.songs.length > 4 && <span className="text-[11px] text-muted">{result.songs.length} hasil</span>}
                  </div>
                  {result.songs.length ? (
                    <SongRows tracks={result.songs.slice(0, 4)} />
                  ) : (
                    <p className="px-2 py-8 text-center text-sm text-secondary">Belum ada lagu yang cocok.</p>
                  )}
                </section>
              </div>

              {result.artists.length > 0 && (
                <section className="mt-8">
                  <h2 className="mb-3 px-1 text-xl font-bold tracking-[-0.03em]">Artis</h2>
                  <ShelfScroller>
                    {result.artists.map((artist) => (
                      <motion.button
                        key={artist.id}
                        type="button"
                        onClick={() => navigate(`/app/artist/${artist.id}?name=${encodeURIComponent(artist.name)}`)}
                        variants={cardVariants}
                        whileHover="hover"
                        className="group w-[152px] min-w-0 shrink-0 overflow-hidden rounded-xl bg-panel p-4 text-left transition-colors duration-200 hover:bg-elevated"
                      >
                        <span className="block overflow-hidden rounded-full">
                          <Cover src={artist.thumbnail} alt="" className="aspect-square w-full rounded-full transition-transform duration-300 ease-soft group-hover:scale-[1.04]" logoClassName="h-10 w-10" />
                        </span>
                        <p className="mt-3 truncate text-sm font-bold">{artist.name}</p>
                        <p className="text-xs text-secondary">Artis</p>
                      </motion.button>
                    ))}
                  </ShelfScroller>
                </section>
              )}

              {result.collections.length > 0 && (
                <section className="mt-8">
                  <h2 className="mb-3 px-1 text-xl font-bold tracking-[-0.03em]">Playlist YouTube Music</h2>
                  <ShelfScroller>
                    {result.collections.map((collection) => (
                      <PlaylistCard key={collection.id} playlist={collection} />
                    ))}
                  </ShelfScroller>
                </section>
              )}

              {!result.songs.length && !result.artists.length && !result.collections.length && (
                <p className="py-12 text-center text-sm text-secondary">Coba kata kunci lain untuk menemukan lagu.</p>
              )}
            </>
          )}

          {!loading && !error && result && filter === 'songs' && (
            <section className="rounded-2xl bg-panel p-4">
              <h2 className="mb-3 px-2 text-lg font-bold tracking-[-0.03em]">Lagu</h2>
              {result.songs.length ? <SongRows tracks={result.songs} /> : <p className="py-10 text-center text-sm text-secondary">Belum ada lagu yang cocok.</p>}
            </section>
          )}

          {!loading && !error && result && filter === 'artists' && (
            <section>
              <h2 className="mb-3 px-1 text-xl font-bold tracking-[-0.03em]">Artis</h2>
              {result.artists.length ? (
                <motion.div variants={staggerContainer} initial="hidden" animate="show" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                  {result.artists.map((artist) => (
                    <motion.button
                      key={artist.id}
                      type="button"
                      onClick={() => navigate(`/app/artist/${artist.id}?name=${encodeURIComponent(artist.name)}`)}
                      variants={cardVariants}
                      whileHover="hover"
                      className="min-w-0 overflow-hidden rounded-xl bg-panel p-4 text-left transition-colors duration-200 hover:bg-elevated"
                    >
                      <span className="block overflow-hidden rounded-full">
                        <Cover src={artist.thumbnail} alt="" className="aspect-square w-full rounded-full transition-transform duration-300 ease-soft group-hover:scale-[1.04]" logoClassName="h-10 w-10" />
                      </span>
                      <p className="mt-3 truncate text-sm font-bold">{artist.name}</p>
                      <p className="text-xs text-secondary">Artis</p>
                    </motion.button>
                  ))}
                </motion.div>
              ) : <p className="py-10 text-center text-sm text-secondary">Belum ada artis yang cocok.</p>}
            </section>
          )}

          {!loading && !error && result && filter === 'playlists' && (
            <section>
              <h2 className="mb-3 px-1 text-xl font-bold tracking-[-0.03em]">Playlist</h2>
              {result.collections.length ? (
                <motion.div variants={staggerContainer} initial="hidden" animate="show" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                  {result.collections.map((collection) => (
                    <PlaylistCard key={collection.id} playlist={collection} className="w-full" />
                  ))}
                </motion.div>
              ) : <p className="py-10 text-center text-sm text-secondary">Belum ada playlist yang cocok.</p>}
            </section>
          )}
        </>
      )}
    </div>
  )
}
