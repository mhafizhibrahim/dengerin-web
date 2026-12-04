import { LYRIC_OFFSET_LIMIT_MS } from '../lib/lyricOffset'

type LyricOffsetControlProps = {
  offset: number
  setOffset: (value: number | ((previous: number) => number)) => void
  compact?: boolean
}

const STEPS = [-0.5, -0.1, 0.1, 0.5]

export function formatOffset(value: number): string {
  if (value === 0) return '0.0s'
  return `${value > 0 ? '+' : ''}${value.toFixed(1)}s`
}

export function offsetSubtitle(hasTiming: boolean, offset: number): string {
  if (!hasTiming) return 'Tanpa penanda waktu'
  if (offset === 0) return 'Tersinkron otomatis'
  return `Tersinkron • Offset ${formatOffset(offset)}`
}

/**
 * Kontrol sinkronisasi lirik. Badge nilai aktif dipisahkan dari kapsul tombol
 * langkah agar status offset mudah dibedakan dari aksi penggeser.
 */
export default function LyricOffsetControl({ offset, setOffset, compact = false }: LyricOffsetControlProps) {
  const atMin = offset * 1000 <= -LYRIC_OFFSET_LIMIT_MS
  const atMax = offset * 1000 >= LYRIC_OFFSET_LIMIT_MS
  const stepSize = compact ? 'min-w-0 px-1.5 py-1.5 text-[10px]' : 'min-w-0 px-2.5 py-1.5 text-xs'
  const idleBadge = compact
    ? 'bg-white/[0.04] px-2 py-1 text-[10px] font-medium text-white/45'
    : 'bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-white/45'
  const activeBadge = compact
    ? 'bg-accent/15 px-2.5 py-1 text-[10px] font-semibold text-accent hover:bg-accent/25'
    : 'bg-accent/15 px-3 py-1 text-xs font-semibold text-accent hover:bg-accent/25'

  return (
    <div className={`flex min-w-0 ${compact ? 'w-full flex-col items-stretch' : 'flex-wrap items-center justify-end'} gap-1.5`} role="group" aria-label="Sinkronisasi lirik">
      <div className={`flex min-w-0 items-center ${compact ? 'justify-start' : 'justify-end'}`}>
        {offset === 0 ? (
          <span className={`inline-flex max-w-full items-center rounded-full tabular-nums transition-colors duration-200 ${idleBadge}`}>
            0.0s
          </span>
        ) : (
          <button
            type="button"
            title="Klik untuk reset offset ke 0.0s"
            aria-label={`Reset offset ${formatOffset(offset)} ke 0.0s`}
            onClick={() => setOffset(0)}
            className={`inline-flex max-w-full items-center gap-1.5 rounded-full tabular-nums transition-colors duration-200 ${activeBadge}`}
          >
            <span className="truncate">Offset {formatOffset(offset)}</span>
            <span aria-hidden="true" className="shrink-0 text-[11px] leading-none">↺</span>
          </button>
        )}
      </div>

      <div className={`grid min-w-0 grid-cols-4 rounded-full bg-white/[0.06] ${compact ? 'w-full gap-1 p-1' : 'gap-0.5 p-1'}`}>
        {STEPS.map((step) => {
          const disabled = step < 0 ? atMin : atMax
          return (
            <button
              key={step}
              type="button"
              aria-label={step < 0 ? `Mundurkan lirik ${Math.abs(step)} detik` : `Majukan lirik ${step} detik`}
              disabled={disabled}
              onClick={() => setOffset((previous) => previous + Math.round(step * 1000))}
              className={`w-full rounded-full text-center font-medium tabular-nums whitespace-nowrap text-white/75 transition duration-200 hover:bg-white/10 hover:text-white active:scale-95 disabled:opacity-35 disabled:hover:bg-transparent ${stepSize}`}
            >
              {step > 0 ? '+' : ''}{step.toFixed(1)}s
            </button>
          )
        })}
      </div>
    </div>
  )
}
