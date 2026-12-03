import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import type { ApiTrack } from '../../../shared/types'
import { findBrowseCategory } from '../../../shared/browseCategories'
import { fetchCategoryTracks } from '../lib/api'
import { usePlayerStore } from '../store/playerStore'
import { TrackTable } from '../components/Media'
import { PlayIcon } from '../components/AppIcons'

export default function CategoryPage() {
  const { id = '' } = useParams()
  const def = findBrowseCategory(id)
  const [tracks, setTracks] = useState<ApiTrack[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const playQueue = usePlayerStore((state) => state.playQueue)

  useEffect(() => {
    const controller = new AbortController()
    let cancelled = false
    setLoading(true)
    setError('')
    setTracks([])
    fetchCategoryTracks(id, controller.signal)
      .then((data) => {
        if (cancelled) return
        setTracks(data.tracks)
        setLoading(false)
      })
      .catch((reason: unknown) => {
        if (cancelled) return
        if (reason instanceof DOMException && reason.name === 'AbortError') return
        setError(reason instanceof Error ? reason.message : 'Kategori tidak dapat dimuat')
        setLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [id])

  if (!def) {
    return <div className="px-6 py-12 text-sm text-secondary">Kategori tidak ditemukan.</div>
  }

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
          {loading ? 'Menyiapkan lagu…' : `${tracks.length} lagu terfilter sesuai genre`}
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
          <TrackTable tracks={tracks} context={tracks} emptyLabel="Belum ada lagu yang lolos filter genre." />
        )}
      </div>
    </div>
  )
}
