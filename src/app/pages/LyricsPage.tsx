import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CloseIcon, LyricsIcon, MaximizeIcon } from '../components/AppIcons'
import { Cover } from '../components/Media'
import Tooltip from '../components/Tooltip'
import { useArtworkColor } from '../lib/color'
import { formatTime } from '../lib/format'
import { useLyrics } from '../hooks/useLyrics'
import { selectCurrentTrack, usePlayerStore } from '../store/playerStore'

export default function LyricsPage() {
  const navigate = useNavigate()
  const track = usePlayerStore(selectCurrentTrack)
  const seek = usePlayerStore((state) => state.seek)
  const { lines, hasTiming, offset, setOffset, active, loading, error, containerRef, activeLineRef } = useLyrics(track)
  const tint = useArtworkColor(track?.coverUrl || track?.thumbnail, track?.videoId)
  const [fullscreen, setFullscreen] = useState(false)

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void document.documentElement.requestFullscreen?.()
  }

  return (
    <div
      className="relative min-h-full overflow-hidden transition-colors duration-700"
      style={{ backgroundColor: tint }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0.12) 0%, rgba(0,0,0,0) 32%, rgba(0,0,0,0.46) 100%)' }}
      />

      <div className="relative mx-auto max-w-4xl px-8 py-12">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setOffset((value) => Number((value - 0.5).toFixed(1)))}
              className="rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-bold text-white transition-colors duration-200 hover:bg-white/20"
            >
              -0.5s
            </button>
            <span className="w-14 text-center text-[11px] font-bold tabular-nums text-white/70">
              {offset > 0 ? '+' : ''}{offset.toFixed(1)}
            </span>
            <button
              type="button"
              onClick={() => setOffset((value) => Number((value + 0.5).toFixed(1)))}
              className="rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-bold text-white transition-colors duration-200 hover:bg-white/20"
            >
              +0.5s
            </button>
          </div>
          <div className="flex items-center gap-1">
            <Tooltip label={fullscreen ? 'Keluar layar penuh' : 'Layar penuh'} side="bottom">
              <button
                type="button"
                aria-label={fullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
                onClick={toggleFullscreen}
                className="flex h-10 w-10 items-center justify-center rounded-full text-white/75 transition-[background-color,color] duration-200 hover:bg-white/10 hover:text-white"
              >
                <MaximizeIcon className="h-[18px] w-[18px]" />
              </button>
            </Tooltip>
            <Tooltip label="Tutup lirik" side="bottom">
              <button
                type="button"
                aria-label="Tutup lirik"
                onClick={() => navigate(-1)}
                className="flex h-10 w-10 items-center justify-center rounded-full text-white/75 transition-[background-color,color] duration-200 hover:bg-white/10 hover:text-white"
              >
                <CloseIcon className="h-5 w-5" />
              </button>
            </Tooltip>
          </div>
        </div>

        {track ? (
          <div className="mt-10 flex items-center gap-5">
            <Cover
              src={track.coverUrl || track.thumbnail}
              alt=""
              className="h-28 w-28 shrink-0 rounded-xl shadow-[0_18px_44px_rgba(0,0,0,0.5)]"
              logoClassName="h-12 w-12"
            />
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-white/60">
                <LyricsIcon className="h-3.5 w-3.5" /> Lirik layar penuh
              </p>
              <h1 className="mt-2 truncate text-3xl font-black tracking-[-0.04em] text-white sm:text-4xl">{track.title}</h1>
              <p className="mt-1 truncate text-sm text-white/70">{track.artist}</p>
            </div>
          </div>
        ) : (
          <div className="mt-12 flex flex-col items-center text-center text-white/80">
            <LyricsIcon className="h-10 w-10" />
            <p className="mt-4 text-sm">Putar lagu untuk menampilkan lirik layar penuh.</p>
          </div>
        )}

        <div ref={containerRef} className="dengerin-scroll mt-12 max-h-[56vh] space-y-5 overflow-y-auto pb-24 pr-2">
          {loading && <p className="py-10 text-center text-sm text-white/70">Mencari lirik…</p>}
          {!loading && error && <p className="py-10 text-center text-sm text-white/70">{error}</p>}
          {!loading && !error && !lines.length && (
            <p className="py-10 text-center text-sm text-white/70">Lirik belum tersedia untuk lagu ini.</p>
          )}
          {!loading && lines.map((line, index) => (
            <button
              key={`${line.time}-${index}`}
              ref={index === active ? activeLineRef : undefined}
              data-line={index}
              type="button"
              onClick={() => hasTiming && seek(Math.max(0, line.time - offset))}
              className={`block w-full rounded-xl px-2 text-left text-[clamp(1.75rem,3vw,2.75rem)] font-bold leading-[1.35] tracking-[-0.025em] transition-[color,opacity] duration-200 ${
                hasTiming && index === active
                  ? 'text-white opacity-100'
                  : hasTiming && index < active
                    ? 'text-white opacity-45 hover:opacity-80'
                    : 'text-white opacity-75 hover:text-white hover:opacity-100'
              }`}
            >
              {line.text}
            </button>
          ))}
          {!loading && lines.length > 0 && !hasTiming && (
            <p className="mt-6 text-center text-xs text-white/60">Lirik tanpa sinkronisasi waktu</p>
          )}
          {!loading && lines.length > 0 && hasTiming && active >= 0 && (
            <p className="mt-6 text-center text-xs tabular-nums text-white/60">{formatTime(lines[active]?.time)}</p>
          )}
        </div>
      </div>
    </div>
  )
}
