import { useState } from 'react'
import { CheckIcon } from '../Icons'

const artists = [
  {
    name: 'Hindia',
    initials: 'H',
    gradient: 'linear-gradient(145deg, #2e5a3d, #171f19)',
    summary: 'Hindia • everything u are, Evaluasi',
  },
  {
    name: 'Raim Laode',
    initials: 'RL',
    gradient: 'linear-gradient(145deg, #4a2d24, #1c1411)',
    summary: 'Raim Laode • Komar, Sampaikan',
  },
  {
    name: 'Afgan',
    initials: 'A',
    gradient: 'linear-gradient(145deg, #34323f, #17171c)',
    summary: 'Afgan • Katakanlah, Disini',
  },
] as const

const devices = ['HP', 'Tablet', 'Desktop'] as const

export default function SearchSyncPreview() {
  const [artistIndex, setArtistIndex] = useState(0)
  const [device, setDevice] = useState<(typeof devices)[number]>('HP')
  const artist = artists[artistIndex]

  return (
    <div className="mt-8 grid gap-4 sm:grid-cols-2">
      <div className="relative z-10 rounded-2xl bg-white/[0.045] p-4 transition-opacity duration-200 ease-soft hover:bg-white/[0.065]">
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">Top Result</p>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {artists.map((item, index) => (
            <button
              key={item.name}
              type="button"
              aria-pressed={index === artistIndex}
              onClick={() => setArtistIndex(index)}
              className={`rounded-full px-2.5 py-1 text-[10px] font-bold transition-[transform,opacity] duration-200 ease-soft active:scale-[0.97] ${
                index === artistIndex
                  ? 'bg-accent/15 text-accent'
                  : 'bg-white/[0.04] text-secondary hover:text-ink'
              }`}
            >
              {item.name}
            </button>
          ))}
        </div>

        <div
          key={artist.name}
          className="relative z-10 mt-4 flex animate-reveal-soft items-center gap-3.5"
        >
          <span
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold text-ink/90"
            style={{ backgroundImage: artist.gradient }}
          >
            {artist.initials}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="truncate text-[13px] font-bold text-ink">{artist.name}</span>
              <span className="shrink-0 rounded-full bg-accent/15 px-2 py-0.5 text-[9px] font-bold text-accent">
                Artis
              </span>
            </span>
            <span className="mt-1 block truncate text-[10px] text-secondary">{artist.summary}</span>
          </span>
        </div>
      </div>

      <div className="relative z-10 rounded-2xl bg-white/[0.045] p-4 transition-opacity duration-200 ease-soft hover:bg-white/[0.065]">
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
          Playlist tersinkron
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {devices.map((item) => {
            const isActive = item === device
            return (
              <button
                key={item}
                type="button"
                aria-pressed={isActive}
                onClick={() => setDevice(item)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] font-semibold transition-[transform,opacity] duration-200 ease-soft active:scale-[0.97] ${
                  isActive
                    ? 'bg-accent/15 text-accent'
                    : 'bg-white/[0.04] text-secondary hover:text-ink'
                }`}
              >
                {isActive && <CheckIcon className="h-3 w-3 text-accent" />}
                {item}
              </button>
            )
          })}
        </div>

        <p
          key={device}
          className="relative z-10 mt-4 flex animate-reveal-soft items-center gap-2 text-[10px] font-medium text-secondary"
        >
          <span className="animate-soft-pulse h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
          Lagu Disukai &amp; Impor Dengerin tersinkron
        </p>
      </div>
    </div>
  )
}
