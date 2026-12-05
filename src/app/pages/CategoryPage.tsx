import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import type { ApiTrack } from '../../../shared/types'
import { findBrowseCategory } from '../../../shared/browseCategories'
import { fetchCategoryTracks } from '../lib/api'
import { usePlayerStore } from '../store/playerStore'
import { TrackTable } from '../components/Media'
import { PlayIcon, PlusIcon } from '../components/AppIcons'

/** Kunci stabil antarhalaman: videoId asli, lalu id, lalu judul+artis. */
function pageTrackKey(track: ApiTrack): string {
  return track.videoId || track.id || `${track.title.toLowerCase()}::${track.artist.toLowerCase()}`
}

function appendUnique(current: ApiTrack[], incoming: ApiTrack[]): ApiTrack[] {
  const seen = new Set(current.map(pageTrackKey))
  const next = [...current]
  for (const track of incoming) {
    const key = pageTrackKey(track)
    if (seen.has(key)) continue
    seen.add(key)
    next.push(track)
  }
  return next
}

export default function CategoryPage() {
  const { id = '' } = useParams()
  const def = findBrowseCategory(id)
  const [tracks, setTracks] = useState<ApiTrack[]>([])
  const [totalTracks, setTotalTracks] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const playQueue = usePlayerStore((state) => state.playQueue)
  const requestRef = useRef(0)

  useEffect(() => {
    const controller = new AbortController()
    const requestId = requestRef.current + 1
    requestRef.current = requestId
    setLoading(true)
    setLoadingMore(false)
    setError('')
    setTracks([])
    setTotalTracks(0)
    setHasMore(false)
    setNextCursor(null)

    fetchCategoryTracks(id, { signal: controller.signal })
      .then((data) => {
        if (requestRef.current !== requestId) return
        setTracks(appendUnique([], data.tracks))
        setTotalTracks(data.totalTracks)
        setHasMore(data.hasMore)
        setNextCursor(data.nextCursor)
        setLoading(false)
      })
      .catch((reason: unknown) => {
        if (requestRef.current !== requestId) return
        if (reason instanceof DOMException && reason.name === 'AbortError') return
        setError(reason instanceof Error ? reason.message : 'Kategori tidak dapat dimuat')
        setLoading(false)
      })
    return () => {
      requestRef.current += 1
      controller.abort()
    }
  }, [id])

  const loadMore = useCallback(() => {
    if (!nextCursor || loadingMore) return
    const requestId = requestRef.current
    setLoadingMore(true)
    fetchCategoryTracks(id, { cursor: nextCursor })
      .then((data) => {
        if (requestRef.current !== requestId) return
        // Snapshot TTL bisa kedaluwarsa di tengah penjelajahan; buang duplikat.
        setTracks((current) => appendUnique(current, data.tracks))
        setTotalTracks(data.totalTracks)
        setHasMore(data.hasMore)
        setNextCursor(data.nextCursor)
        setLoadingMore(false)
      })
      .catch((reason: unknown) => {
        if (requestRef.current !== requestId) return
        setError(reason instanceof Error ? reason.message : 'Gagal memuat lagu berikutnya')
        setLoadingMore(false)
      })
  }, [id, loadingMore, nextCursor])

  if (!def) {
    return <div className="px-6 py-12 text-sm text-secondary">Kategori tidak ditemukan.</div>
  }

  const total = totalTracks || tracks.length
  const remaining = Math.max(0, total - tracks.length)

  return (
    <div className="pb-12">
      <header
        className="relative overflow-hidden px-6 pb-6 pt-8"
        style={{ background: `linear-gradient(180deg, ${def.color} 0%, rgba(18,18,18,0) 320px)` }}
      >
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/70">Jelajahi Semua</p>
        <h1 className="mt-2 text-4xl font-extrabold tracking-[-0.05em] text-white md:text-5xl">
          {def.title}
        </h1>
        <p className="mt-3 text-sm text-white/75">
          {loading ? 'Menyiapkan lagu…' : `${total} lagu • ${def.title}`}
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => { if (tracks.length) playQueue(tracks, 0) }}
            className="flex items-center gap-2 rounded-full bg-[#25F16B] px-5 py-2.5 text-sm font-extrabold text-black shadow-[0_8px_20px_rgba(0,0,0,0.35)] transition-transform duration-200 hover:scale-[1.03] active:scale-95"
          >
            <PlayIcon className="h-4 w-4" />
            Putar Semua
          </button>
        </div>
      </header>

      <div className="px-6 pt-2">
        {loading && (
          <div className="space-y-2">
            {Array.from({ length: 8 }, (_, index) => (
              <div key={index} className="h-14 animate-pulse rounded-lg bg-white/[0.05]" />
            ))}
          </div>
        )}
        {!loading && error && <p className="px-3 py-10 text-center text-sm text-secondary">{error}</p>}
        {!loading && !error && (
          <>
            <TrackTable tracks={tracks} context={tracks} emptyLabel="Belum ada lagu yang lolos filter genre." />
            {hasMore && (
              <div className="mt-6 flex justify-center">
                <button
                  type="button"
                  onClick={loadMore}
                  disabled={loadingMore}
                  className="group flex items-center gap-2 rounded-full bg-elevated px-6 py-3 text-sm font-bold text-ink transition-all duration-200 hover:-translate-y-0.5 hover:bg-elevated-2 hover:shadow-[0_14px_34px_rgba(0,0,0,0.4)] active:translate-y-0 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loadingMore
                    ? <Loader2 className="h-4 w-4 animate-spin" />
                    : <PlusIcon className="h-4 w-4 transition-transform duration-200 group-hover:rotate-90" />}
                  {loadingMore ? 'Memuat…' : `Muat Lebih Banyak${remaining ? ` (${remaining})` : ''}`}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
