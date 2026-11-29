import { useEffect, useState } from 'react'
import { NoteIcon } from '../Icons'
import Tooltip from '../../app/components/Tooltip'

// Judul/artis bisa diganti ke lagu populer lain, misalnya "Blinding Lights" — "The Weeknd"
// atau "Die With A Smile" — "Lady Gaga".
const TRACK = {
  track_name: 'everything u are',
  artist_name: 'Hindia',
} as const

const LRC_LINE = /^\[(\d{1,2}):(\d{2})(?:[.:]\d{1,3})?\]\s*(.*)$/

type LyricLine = { time: string; text: string }

const fallbackLines: LyricLine[] = [
  { time: '0:00', text: 'Kita simpan suara ini' },
  { time: '0:08', text: 'Pelan, agar tetap bisa didengar' },
  { time: '0:16', text: 'Hingga pagi menjemput' },
]

function parseLyrics(source: string): LyricLine[] {
  return source.split(/\r?\n/).flatMap((row): LyricLine[] => {
    const match = LRC_LINE.exec(row.trim())
    if (!match) return []
    const text = match[3].replace(/<\d+(?:\.\d+)?>/g, '').trim()
    if (!text) return []
    return [{ time: `${Number(match[1])}:${match[2]}`, text }]
  })
}

function pickPreview(lines: LyricLine[]): LyricLine[] {
  if (lines.length < 4) return []
  const start = Math.max(0, Math.floor(lines.length * 0.45) - 2)
  return lines.slice(start, start + 5)
}

function readSyncedLyrics(payload: unknown): string {
  if (typeof payload !== 'object' || payload === null) return ''
  const value = (payload as { syncedLyrics?: unknown }).syncedLyrics
  return typeof value === 'string' ? value : ''
}

export default function LyricPreview() {
  const [lines, setLines] = useState<LyricLine[]>(fallbackLines)
  const [active, setActive] = useState(0)
  const [live, setLive] = useState(false)
  const [manual, setManual] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(false)

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReducedMotion(query.matches)
    const onChange = (event: MediaQueryListEvent) => setReducedMotion(event.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 4000)
    const params = new URLSearchParams({
      track_name: TRACK.track_name,
      artist_name: TRACK.artist_name,
    })

    fetch(`https://lrclib.net/api/get?${params.toString()}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('LRCLIB tidak merespons')
        return response.json()
      })
      .then((payload: unknown) => {
        const preview = pickPreview(parseLyrics(readSyncedLyrics(payload)))
        if (preview.length === 0) return
        setLines(preview)
        setActive(0)
        setLive(true)
      })
      .catch(() => {
        // fallbackLines tetap tampil bila permintaan gagal atau sedang offline.
      })
      .finally(() => window.clearTimeout(timeout))

    return () => {
      controller.abort()
      window.clearTimeout(timeout)
    }
  }, [])

  useEffect(() => {
    if (manual || reducedMotion || lines.length < 2) return
    const id = window.setInterval(() => {
      setActive((value) => (value + 1) % lines.length)
    }, 2600)
    return () => window.clearInterval(id)
  }, [lines.length, manual, reducedMotion])

  return (
    <div className="mt-7 flex h-full flex-1 flex-col justify-between gap-4">
      <div className="flex items-center gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent/15">
          <NoteIcon className="h-4 w-4 text-accent" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-bold leading-tight text-ink">
            {TRACK.track_name}
          </span>
          <span className="block truncate text-[11px] font-medium leading-tight text-secondary">
            {TRACK.artist_name}
          </span>
        </span>
        <Tooltip
          label={live ? 'Lirik langsung dari LRCLIB' : 'Lirik cadangan saat LRCLIB tidak tersedia'}
          side="top"
        >
          <span
            className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${
              live ? 'bg-accent/15 text-accent' : 'bg-elevated text-muted'
            }`}
          >
            LRCLIB Live
          </span>
        </Tooltip>
      </div>

      <div className="flex flex-1 flex-col justify-center gap-3.5">
        {lines.map((line, index) => {
          const isActive = index === active
          return (
            <button
              key={`${line.time}-${line.text}`}
              type="button"
              onClick={() => {
                setActive(index)
                setManual(true)
              }}
              aria-current={isActive ? 'true' : undefined}
              className="flex w-full items-center gap-3 text-left"
            >
              <span
                className={`h-4 w-0.5 shrink-0 rounded-full bg-accent transition-opacity duration-300 ease-soft ${
                  isActive ? 'opacity-100' : 'opacity-0'
                }`}
              />
              <Tooltip label={line.text} side="top" wrapperClassName="min-w-0 flex-1">
                <span
                  className={`block w-full truncate text-[13px] leading-snug transition-[transform,opacity] duration-500 ease-soft ${
                    isActive
                      ? 'font-bold text-ink opacity-100'
                      : 'font-medium text-secondary/70 opacity-70 hover:opacity-100'
                  }`}
                >
                  {line.text}
                </span>
              </Tooltip>
              <span className="shrink-0 text-[10px] font-medium tabular-nums text-muted">
                {line.time}
              </span>
            </button>
          )
        })}
      </div>

      <p className="text-[10px] font-medium text-muted">
        Klik baris untuk memilih • LRCLIB • YouTube CC
      </p>
    </div>
  )
}
