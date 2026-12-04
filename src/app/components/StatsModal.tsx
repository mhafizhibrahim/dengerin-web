import { useEffect } from 'react'
import { selectCurrentTrack, usePlayerStore } from '../store/playerStore'
import { CloseIcon, HeartIcon, LibraryIcon, QueueIcon, UserIcon } from './AppIcons'
import { Cover } from './Media'

function minutesLabel(totalSeconds: number): string {
  const minutes = Math.round(totalSeconds / 60)
  if (minutes < 60) return `${minutes} menit`
  const hours = Math.floor(minutes / 60)
  return `${hours} jam ${minutes % 60} menit`
}

export default function StatsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const liked = usePlayerStore((state) => state.liked)
  const history = usePlayerStore((state) => state.history)
  const playlists = usePlayerStore((state) => state.playlists)
  const following = usePlayerStore((state) => state.following)
  const current = usePlayerStore(selectCurrentTrack)

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  const totalSeconds = history.reduce((sum, track) => sum + (track.duration || 0), 0)
  const artists = new Map<string, number>()
  for (const track of history) {
    if (!track.artist) continue
    artists.set(track.artist, (artists.get(track.artist) ?? 0) + 1)
  }
  const topArtists = [...artists.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4)

  const cards = [
    { label: 'Lagu disukai', value: liked.length, icon: <HeartIcon className="h-4 w-4" /> },
    { label: 'Playlist tersimpan', value: playlists.length, icon: <LibraryIcon className="h-4 w-4" /> },
    { label: 'Riwayat putar', value: history.length, icon: <QueueIcon className="h-4 w-4" /> },
    { label: 'Artis diikuti', value: following.length, icon: <UserIcon className="h-4 w-4" /> },
  ]

  return (
    <div
      data-overlay="true"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      className="animate-pop-in fixed inset-0 z-[75] flex items-center justify-center bg-black/60 px-4 backdrop-blur-md"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Statistik mendengarkan"
        className="w-full max-w-xl overflow-hidden rounded-3xl bg-panel shadow-[0_30px_90px_rgba(0,0,0,0.7)]"
      >
        <header className="flex items-start justify-between gap-4 px-6 pt-6">
          <div>
            <p className="soniv-text-eyebrow text-muted">Ringkasan</p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-[-0.04em] text-ink">Statistik Mendengarkan</h2>
            <p className="mt-1 text-sm text-secondary">Dihitung dari koleksi dan riwayat di perangkat ini.</p>
          </div>
          <button
            type="button"
            aria-label="Tutup statistik"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-secondary transition-colors duration-200 hover:bg-ink/10 hover:text-ink"
          >
            <CloseIcon className="kinetic-icon kinetic-close h-4 w-4" />
          </button>
        </header>

        <div className="px-6 pb-6">
          <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {cards.map((card) => (
              <div key={card.label} className="rounded-2xl bg-ink/[0.04] p-4">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent/15 text-accent">
                  {card.icon}
                </span>
                <p className="mt-3 text-2xl font-extrabold tabular-nums text-ink">{card.value}</p>
                <p className="mt-0.5 text-[11px] font-semibold text-secondary">{card.label}</p>
              </div>
            ))}
          </div>

          <div className="mt-4 flex items-center gap-4 rounded-2xl bg-ink/[0.04] p-4">
            <Cover
              src={current?.coverUrl || current?.thumbnail}
              videoId={current?.videoId}
              alt=""
              className="h-14 w-14 rounded-xl"
              logoClassName="h-6 w-6"
            />
            <div className="min-w-0">
              <p className="soniv-text-eyebrow text-muted">Total durasi riwayat</p>
              <p className="mt-1 truncate text-lg font-extrabold text-ink">{minutesLabel(totalSeconds)}</p>
              <p className="mt-0.5 truncate text-xs text-secondary">
                {current ? `Sedang diputar: ${current.title}` : 'Belum ada lagu aktif'}
              </p>
            </div>
          </div>

          {topArtists.length > 0 && (
            <div className="mt-4">
              <p className="soniv-text-eyebrow text-muted">Artis paling sering diputar</p>
              <div className="mt-2 space-y-1.5">
                {topArtists.map(([artist, count]) => (
                  <div key={artist} className="flex items-center justify-between gap-3 rounded-xl bg-ink/[0.04] px-3 py-2">
                    <span className="truncate text-xs font-semibold text-secondary">{artist}</span>
                    <span className="shrink-0 text-[11px] font-bold tabular-nums text-muted">{count} lagu</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
