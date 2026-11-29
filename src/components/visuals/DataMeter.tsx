import { useState } from 'react'

const DENGERIN_MB_PER_SONG = 1.5
const OTHER_MB_PER_SONG = 10
const DAYS_PER_MONTH = 30

function formatData(megabytes: number): string {
  if (megabytes >= 1024) return `${(megabytes / 1024).toFixed(1).replace('.', ',')} GB`
  return `${Math.round(megabytes)} MB`
}

type MeterProps = {
  label: string
  daily: number
  monthly: number
  ratio: number
  note: string
  highlight?: boolean
}

function Meter({ label, daily, monthly, ratio, note, highlight = false }: MeterProps) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-xs">
        <span className="font-semibold text-secondary">{label}</span>
        <span className={highlight ? 'font-extrabold text-accent' : 'font-bold text-secondary'}>
          {formatData(daily)} / hari
        </span>
      </div>
      <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-elevated-2">
        <div
          className={`h-full w-full origin-left rounded-full transition-transform duration-500 ease-soft ${
            highlight ? 'bg-accent' : 'bg-secondary/40'
          }`}
          style={{ transform: `scaleX(${ratio})` }}
        />
      </div>
      <div className="mt-2 flex flex-wrap justify-between gap-x-3 text-[10px] text-muted">
        <span>{note}</span>
        <span>{formatData(monthly)} / bulan</span>
      </div>
    </div>
  )
}

export default function DataMeter() {
  const [songs, setSongs] = useState(25)

  const dengerinDaily = songs * DENGERIN_MB_PER_SONG
  const otherDaily = songs * OTHER_MB_PER_SONG
  const dengerinMonthly = dengerinDaily * DAYS_PER_MONTH
  const otherMonthly = otherDaily * DAYS_PER_MONTH

  return (
    <div className="mt-8">
      <div className="flex items-baseline justify-between gap-3 text-xs">
        <label htmlFor="song-count" className="font-semibold text-secondary">
          Jumlah lagu per hari
        </label>
        <span className="font-extrabold text-ink">{songs} lagu</span>
      </div>
      <input
        id="song-count"
        type="range"
        min={10}
        max={100}
        step={1}
        value={songs}
        onChange={(event) => setSongs(Number(event.currentTarget.value))}
        className="mt-3 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-elevated-2 accent-accent"
      />
      <div className="mt-2 flex justify-between text-[10px] text-muted">
        <span>10 lagu</span>
        <span>100 lagu</span>
      </div>

      <div className="mt-7 space-y-6">
        <Meter
          label="Dengerin"
          daily={dengerinDaily}
          monthly={dengerinMonthly}
          ratio={dengerinDaily / otherDaily}
          note="~1,5 MB/lagu • 0 MB prefetch"
          highlight
        />
        <Meter
          label="Prefetch agresif"
          daily={otherDaily}
          monthly={otherMonthly}
          ratio={1}
          note="~8–12 MB/lagu"
        />
      </div>

      <p className="mt-6 text-xs leading-relaxed text-muted">
        Selisih sekitar {formatData(otherMonthly - dengerinMonthly)} per bulan. Lagu berikutnya di
        antrean tidak diunduh lebih awal.
      </p>
    </div>
  )
}
