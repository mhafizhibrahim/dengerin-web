import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import type { ApiTrack as Track } from '../../../shared/types'
import { useFocusTrap } from '../hooks/useFocusTrap'
import { isDesktopApp, searchMusic } from '../lib/api'
import { openSettingsModal } from '../lib/modalEvents'
import { toggleLyricsOverlay } from '../lib/lyricsOverlay'
import { trackIdentity } from '../lib/trackKey'
import { usePlayerStore } from '../store/playerStore'
import {
  CloseIcon,
  LyricsIcon,
  MaximizeIcon,
  SearchIcon,
  SettingsIcon,
  SpinnerIcon,
  ChartIcon,
} from './AppIcons'
import { Cover } from './Media'

type QuickEntry = {
  key: string
  title: string
  subtitle: string
  icon?: ReactNode
  track?: Track
  run: () => void
}

type QuickSection = {
  id: string
  title: string
  entries: QuickEntry[]
}

const MAX_LOCAL = 6
const MAX_ONLINE = 6

export default function QuickSearchModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  useFocusTrap(dialogRef, open, onClose)
  const [query, setQuery] = useState('')
  const [online, setOnline] = useState<Track[]>([])
  const [onlineLoading, setOnlineLoading] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)

  const queue = usePlayerStore((state) => state.queue)
  const liked = usePlayerStore((state) => state.liked)
  const history = usePlayerStore((state) => state.history)
  const playlists = usePlayerStore((state) => state.playlists)
  const playTrack = usePlayerStore((state) => state.playTrack)

  const library = useMemo(() => {
    const map = new Map<string, Track>()
    const push = (track: Track) => {
      if (!track) return
      const key = trackIdentity(track)
      if (!map.has(key)) map.set(key, track)
    }
    queue.forEach(push)
    liked.forEach(push)
    history.forEach(push)
    for (const playlist of playlists) playlist.tracks.forEach(push)
    return [...map.values()]
  }, [queue, liked, history, playlists])

  const normalized = query.trim().toLowerCase()

  const localTracks = useMemo(() => {
    if (!normalized) return history.slice(0, MAX_LOCAL)
    return library
      .filter((track) => `${track.title} ${track.artist}`.toLowerCase().includes(normalized))
      .slice(0, MAX_LOCAL)
  }, [history, library, normalized])

  useEffect(() => {
    if (!open) {
      setQuery('')
      setOnline([])
      setOnlineLoading(false)
      setActiveIndex(0)
      return
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40)
    return () => window.clearTimeout(timer)
  }, [open])

  useEffect(() => {
    if (!open || query.trim().length < 2) {
      setOnline([])
      setOnlineLoading(false)
      return
    }
    const controller = new AbortController()
    setOnlineLoading(true)
    const value = query.trim()
    const timer = window.setTimeout(() => {
      searchMusic(value, 'songs', controller.signal)
        .then((result) => {
          setOnline(result.songs.slice(0, MAX_ONLINE))
          setOnlineLoading(false)
        })
        .catch((reason: unknown) => {
          if (reason instanceof DOMException && reason.name === 'AbortError') return
          setOnline([])
          setOnlineLoading(false)
        })
    }, 300)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [open, query])

  const closeAnd = (run: () => void) => () => {
    onClose()
    run()
  }

  const actions = useMemo<QuickEntry[]>(() => {
    const list: QuickEntry[] = [
      {
        key: 'action:settings',
        title: 'Buka Pengaturan',
        subtitle: 'Audio, tampilan, lirik, dan data lokal',
        icon: <SettingsIcon className="h-4 w-4" />,
        run: closeAnd(() => openSettingsModal('audio')),
      },
      {
        key: 'action:stats',
        title: 'Buka Statistik Mendengarkan',
        subtitle: 'Aktivitas dan tren mendengarkan',
        icon: <ChartIcon className="h-4 w-4" />,
        run: closeAnd(() => navigate('/app/stats')),
      },
      {
        key: 'action:fullscreen',
        title: 'Mode Layar Penuh',
        subtitle: 'Split player dengan lirik tersinkron',
        icon: <MaximizeIcon className="h-4 w-4" />,
        run: closeAnd(() => navigate('/app/lyrics/layar-penuh')),
      },
    ]
    if (isDesktopApp) {
      list.splice(2, 0, {
        key: 'action:floating-lyrics',
        title: 'Alihkan Floating Lyrics',
        subtitle: 'Tampilkan atau sembunyikan Lirik soniv',
        icon: <LyricsIcon className="h-4 w-4" />,
        run: closeAnd(() => { void toggleLyricsOverlay().catch(() => {}) }),
      })
    }
    if (!normalized) return list
    return list.filter((entry) => `${entry.title} ${entry.subtitle}`.toLowerCase().includes(normalized))
  }, [normalized, navigate, onClose])

  const sections = useMemo<QuickSection[]>(() => {
    const trackEntry = (prefix: string, track: Track, source: Track[]): QuickEntry => ({
      key: `${prefix}:${trackIdentity(track)}`,
      title: track.title,
      subtitle: track.artist,
      track,
      run: closeAnd(() => playTrack(track, source.length ? source : [track])),
    })
    return [
      {
        id: 'local',
        title: normalized ? 'Di perpustakaanmu' : 'Terakhir diputar',
        entries: localTracks.map((track) => trackEntry('local', track, localTracks)),
      },
      {
        id: 'online',
        title: 'Pencarian online',
        entries: online.map((track) => trackEntry('online', track, online)),
      },
      {
        id: 'actions',
        title: 'Aksi cepat',
        entries: actions,
      },
    ]
  }, [actions, localTracks, online, normalized, playTrack])

  const flat = useMemo(() => sections.flatMap((section) => section.entries), [sections])
  const indexByKey = useMemo(() => new Map(flat.map((entry, index) => [entry.key, index])), [flat])

  useEffect(() => {
    setActiveIndex(0)
  }, [query, online.length])

  useEffect(() => {
    if (activeIndex >= flat.length) setActiveIndex(Math.max(0, flat.length - 1))
  }, [activeIndex, flat.length])

  if (!open) return null

  const runEntry = (entry: QuickEntry | undefined) => {
    if (!entry) return
    entry.run()
  }

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
      return
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!flat.length) return
      const delta = event.key === 'ArrowDown' ? 1 : -1
      setActiveIndex((previous) => (previous + delta + flat.length) % flat.length)
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      runEntry(flat[activeIndex])
    }
  }

  const showEmpty = normalized.length > 0 && !localTracks.length && !onlineLoading && !online.length && !actions.length

  return (
    <div
      data-overlay="true"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      onKeyDown={onKeyDown}
      className="animate-pop-in fixed inset-0 z-[70] flex items-start justify-center bg-black/55 px-4 pt-[12vh] backdrop-blur-md"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Pencarian cepat"
        className="flex w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-panel shadow-[0_30px_90px_rgba(0,0,0,0.72)]"
      >
        <div className="flex items-center gap-3 px-5 py-4">
          <SearchIcon className="h-5 w-5 shrink-0 text-secondary" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari lagu, artis, atau aksi…"
            aria-label="Pencarian cepat"
            className="min-w-0 flex-1 bg-transparent text-base font-medium text-ink placeholder:text-muted focus:outline-none"
          />
          {onlineLoading && <SpinnerIcon className="h-4 w-4 shrink-0 animate-spin text-accent" />}
          <button
            type="button"
            aria-label="Tutup pencarian cepat"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink/10 text-secondary transition-colors duration-200 hover:bg-ink/15 hover:text-ink"
          >
            <CloseIcon className="kinetic-icon kinetic-close h-4 w-4" />
          </button>
        </div>

        <div className="soniv-scroll max-h-[56vh] overflow-y-auto px-2 pb-2">
          {sections.map((section) => {
            if (!section.entries.length) return null
            return (
              <section key={section.id} className="py-1.5">
                <p className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
                  {section.title}
                </p>
                {section.entries.map((entry) => {
                  const index = indexByKey.get(entry.key) ?? 0
                  const active = index === activeIndex
                  return (
                    <button
                      key={entry.key}
                      type="button"
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => runEntry(entry)}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors duration-150 ${
                        active ? 'bg-ink/10' : 'hover:bg-ink/[0.06]'
                      }`}
                    >
                      {entry.track ? (
                        <Cover
                          src={entry.track.coverUrl || entry.track.thumbnail}
                          videoId={entry.track.videoId}
                          alt=""
                          className="h-9 w-9 rounded-lg"
                          logoClassName="h-4 w-4"
                        />
                      ) : (
                        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${active ? 'bg-accent text-canvas' : 'bg-ink/[0.08] text-secondary'}`}>
                          {entry.icon}
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-ink">{entry.title}</span>
                        <span className="block truncate text-[11px] text-secondary">{entry.subtitle}</span>
                      </span>
                      {active && <span className="shrink-0 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Enter</span>}
                    </button>
                  )
                })}
              </section>
            )
          })}
          {showEmpty && (
            <p className="px-4 py-10 text-center text-sm text-secondary">
              Tidak ada hasil untuk “{query.trim()}”.
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 bg-ink/[0.03] px-4 py-2 text-[10px] font-semibold text-muted">
          <span className="flex items-center gap-2">
            <span className="rounded bg-ink/10 px-1.5 py-0.5">↑</span>
            <span className="rounded bg-ink/10 px-1.5 py-0.5">↓</span>
            pilih
            <span className="rounded bg-ink/10 px-1.5 py-0.5">Enter</span>
            buka
          </span>
          <span className="flex items-center gap-1">
            <span className="rounded bg-ink/10 px-1.5 py-0.5">Esc</span>
            tutup
          </span>
        </div>
      </div>
    </div>
  )
}
