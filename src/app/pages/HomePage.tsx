import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { fetchHome } from '../lib/api'
import { SPRING_SNAPPY, staggerContainer, staggerItem } from '../lib/motion'
import { dedupeByIdentity } from '../lib/trackKey'
import { usePlayerStore, type LocalPlaylist } from '../store/playerStore'
import { PlaylistCardRow, QuickGrid, SectionRow } from '../components/Media'
import type { HomeSection } from '../../../shared/types'

type Filter = 'semua' | 'musik' | 'playlist'

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'semua', label: 'Semua' },
  { id: 'musik', label: 'Musik' },
  { id: 'playlist', label: 'Playlist' },
]

function uniquePlaylists(playlists: LocalPlaylist[]): LocalPlaylist[] {
  const seen = new Set<string>()
  return playlists.filter((playlist) => {
    const key = playlist.spotifyId ? `spotify:${playlist.spotifyId}` : playlist.id
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export default function HomePage() {
  const [sections, setSections] = useState<HomeSection[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<Filter>('semua')
  const rootRef = useRef<HTMLDivElement>(null)
  const [scrollProgress, setScrollProgress] = useState(0)
  const scrolled = scrollProgress > 0
  const history = usePlayerStore((state) => state.history)
  const liked = usePlayerStore((state) => state.liked)
  const playlists = usePlayerStore((state) => state.playlists)

  useEffect(() => {
    const container = rootRef.current?.closest('.dengerin-scroll') as HTMLElement | null
    if (!container) return
    const onScroll = () => {
      const progress = Math.min(1, Math.max(0, (container.scrollTop - 16) / 48))
      setScrollProgress(progress)
    }
    onScroll()
    container.addEventListener('scroll', onScroll, { passive: true })
    return () => container.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    fetchHome(controller.signal)
      .then((data) => {
        setSections(data.sections)
        setLoading(false)
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return
        setError(reason instanceof Error ? reason.message : 'Beranda gagal dimuat')
        setLoading(false)
      })
    return () => controller.abort()
  }, [])

  const recentTracks = useMemo(() => dedupeByIdentity(history).slice(0, 6), [history])
  const quickTracks = useMemo(
    () => dedupeByIdentity([...liked, ...(sections[0]?.tracks ?? []), ...(sections[1]?.tracks ?? [])]).slice(0, 6),
    [liked, sections],
  )
  const myPlaylists = useMemo(() => uniquePlaylists(playlists), [playlists])

  const visibleSections = useMemo(() => {
    if (filter === 'musik') return sections.filter((section) => section.id !== 'radio-populer')
    if (filter === 'playlist') return sections.filter((section) => section.id === 'radio-populer')
    return sections
  }, [filter, sections])

  return (
    <div ref={rootRef} className="px-6 pb-12">
      <div
        className={`sticky top-0 z-10 -mx-6 mb-5 flex gap-2 bg-transparent px-6 pt-4 pb-3 transition-colors duration-300 ${
          scrolled ? 'backdrop-blur-md' : ''
        }`}
        style={{ backgroundColor: scrolled ? `rgba(18, 18, 18, ${(scrollProgress * 0.95).toFixed(3)})` : 'transparent' }}
      >
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id)}
            className={`relative flex h-8 items-center overflow-hidden rounded-full px-3.5 text-[13px] font-medium transition-colors duration-200 ${
              filter === item.id ? 'font-semibold text-black' : 'bg-white/[0.08] text-white hover:bg-white/[0.14]'
            }`}
          >
            {filter === item.id && (
              <motion.span
                layoutId="filter-tab-pill"
                className="absolute inset-0 rounded-full bg-white"
                transition={SPRING_SNAPPY}
              />
            )}
            <span className="relative z-10">{item.label}</span>
          </button>
        ))}
      </div>

      {loading && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 2xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="h-[76px] animate-pulse rounded-lg bg-white/[0.04]" />
          ))}
        </div>
      )}

      {!loading && error && (
        <div className="rounded-xl bg-panel p-6">
          <p className="text-sm text-secondary">{error}</p>
        </div>
      )}

      {!loading && !error && (
        <motion.div variants={staggerContainer} initial="hidden" animate="show">
          {recentTracks.length > 0 && filter !== 'playlist' && (
            <motion.div variants={staggerItem}>
              <QuickGrid tracks={recentTracks} title="Baru Diputar" />
            </motion.div>
          )}
          <motion.div variants={staggerItem}>
            <QuickGrid tracks={quickTracks} title="Akses Cepat" />
          </motion.div>
          {myPlaylists.length > 0 && filter !== 'musik' && (
            <motion.div variants={staggerItem}>
              <PlaylistCardRow
                playlists={myPlaylists}
                title="Playlist Kamu"
                subtitle={`${myPlaylists.length} playlist tersimpan di perangkat ini`}
              />
            </motion.div>
          )}
          {visibleSections.map((section) => (
            <motion.div key={section.id} variants={staggerItem}>
              <SectionRow
                title={section.title}
                subtitle={section.subtitle}
                tracks={dedupeByIdentity(section.tracks)}
              />
            </motion.div>
          ))}
        </motion.div>
      )}
    </div>
  )
}
