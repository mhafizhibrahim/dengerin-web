import { LYRIC_OFFSET_LIMIT_MS } from '../lib/lyricOffset'

type LyricOffsetControlProps = {
  offset: number
  setOffset: (value: number | ((previous: number) => number)) => void
  compact?: boolean
  onDark?: boolean
}

const STEPS = [-0.5, -0.1, 0.1, 0.5]

function labelFor(value: number): string {
  if (value === 0) return '0.0s'
  return `${value > 0 ? '+' : ''}${value.toFixed(1)}s`
}

/**
 * Kontrol sinkronisasi lirik. Nilai ditampilkan dalam detik, sedangkan
 * penyimpanan internal memakai milidetik per lagu.
 */
export default function LyricOffsetControl({ offset, setOffset, compact = false, onDark = false }: LyricOffsetControlProps) {
  const atMin = offset * 1000 <= -LYRIC_OFFSET_LIMIT_MS
  const atMax = offset * 1000 >= LYRIC_OFFSET_LIMIT_MS
  const size = compact ? 'px-1.5 py-1 text-[10px]' : 'px-2.5 py-1.5 text-[11px]'
  const stepTone = onDark
    ? 'bg-white/10 text-white/80 hover:bg-white/20'
    : 'bg-ink/10 text-ink/80 hover:bg-ink/20'
  const resetTone = onDark
    ? 'bg-white/10 text-white/85 hover:bg-white/20'
    : 'bg-ink/10 text-ink/85 hover:bg-ink/20'

  return (
    <div className={`flex flex-wrap items-center justify-end gap-1 ${compact ? '' : 'gap-1.5'}`} role="group" aria-label="Sinkronisasi lirik">
      {STEPS.slice(0, 2).map((step) => (
        <button
          key={step}
          type="button"
          aria-label={`Mundurkan lirik ${Math.abs(step)} detik`}
          disabled={atMin}
          onClick={() => setOffset((previous) => previous + Math.round(step * 1000))}
          className={`rounded-full font-bold transition-colors duration-200 disabled:opacity-35 ${stepTone} ${size}`}
        >
          {step.toFixed(1)}s
        </button>
      ))}
      <button
        type="button"
        aria-label="Reset sinkronisasi lirik"
        onClick={() => setOffset(0)}
        className={`min-w-[46px] rounded-full text-center font-bold tabular-nums transition-colors duration-200 ${resetTone} ${size}`}
      >
        {labelFor(offset)}
      </button>
      {STEPS.slice(2).map((step) => (
        <button
          key={step}
          type="button"
          aria-label={`Majukan lirik ${step} detik`}
          disabled={atMax}
          onClick={() => setOffset((previous) => previous + Math.round(step * 1000))}
          className={`rounded-full font-bold transition-colors duration-200 disabled:opacity-35 ${stepTone} ${size}`}
        >
          +{step.toFixed(1)}s
        </button>
      ))}
    </div>
  )
}
