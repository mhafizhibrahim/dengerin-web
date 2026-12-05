import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { LYRIC_OFFSET_LIMIT_MS } from '../lib/lyricOffset'
import { SpinnerIcon } from './AppIcons'

type LyricOffsetControlProps = {
  offset: number
  setOffset: (value: number | ((previous: number) => number)) => void
  compact?: boolean
  /** Lirik polos tidak punya penanda waktu; kontrol offset disembunyikan. */
  hasTiming?: boolean
}

const STEPS = [-0.5, -0.1, 0.1, 0.5] as const
const OFFSET_SPRING = { type: 'spring', stiffness: 420, damping: 28, mass: 0.7 } as const

export function formatOffset(value: number): string {
  if (value === 0) return '0.0s'
  return `${value > 0 ? '+' : ''}${value.toFixed(1)}s`
}

export function offsetSubtitle(hasTiming: boolean, offset: number): string {
  if (!hasTiming) return 'Tanpa penanda waktu'
  if (offset === 0) return 'Tersinkron otomatis'
  return 'Tersinkron manual'
}

type DeltaChip = { id: number; text: string; dir: 1 | -1 }

/**
 * Kontrol sinkronisasi lirik dengan strip 4 tombol penuh dan pil offset stabil.
 * Animasi angka memakai arah perubahan agar terasa taktil tanpa menggeser layout.
 */
export default function LyricOffsetControl({ offset, setOffset, compact = false, hasTiming = true }: LyricOffsetControlProps) {
  const reduceMotion = useReducedMotion() ?? false
  const previousOffsetRef = useRef(offset)
  const [direction, setDirection] = useState<1 | -1>(1)
  const [pulseKey, setPulseKey] = useState(0)
  const [resetSpin, setResetSpin] = useState(0)
  const [chip, setChip] = useState<DeltaChip | null>(null)
  const chipTimerRef = useRef<number>(0)

  useEffect(() => {
    const previous = previousOffsetRef.current
    if (offset !== previous) {
      setDirection(offset > previous ? 1 : -1)
      setPulseKey((value) => value + 1)
      previousOffsetRef.current = offset
    }
  }, [offset])

  useEffect(() => () => {
    if (chipTimerRef.current) window.clearTimeout(chipTimerRef.current)
  }, [])

  if (!hasTiming) return null

  const atMin = offset * 1000 <= -LYRIC_OFFSET_LIMIT_MS
  const atMax = offset * 1000 >= LYRIC_OFFSET_LIMIT_MS
  const active = offset !== 0
  const formatted = formatOffset(offset)

  const showChip = (step: number) => {
    if (chipTimerRef.current) window.clearTimeout(chipTimerRef.current)
    const dir: 1 | -1 = step > 0 ? 1 : -1
    const text = `${step > 0 ? '+' : ''}${step.toFixed(1)}s`
    setChip({ id: Date.now() + Math.random(), text, dir })
    chipTimerRef.current = window.setTimeout(() => setChip(null), 520)
  }

  const applyStep = (step: number) => {
    showChip(step)
    setOffset((previous) => previous + Math.round(step * 1000))
  }

  const resetOffset = () => {
    if (offset === 0) return
    setResetSpin((value) => value + 1)
    setDirection(-1)
    setPulseKey((value) => value + 1)
    setOffset(0)
  }

  const numberTransition = reduceMotion
    ? { duration: 0.16, ease: [0.22, 1, 0.36, 1] as const }
    : OFFSET_SPRING

  const numberInitial = reduceMotion ? { opacity: 0 } : { opacity: 0, y: direction * 14, filter: 'blur(4px)' }
  const numberAnimate = reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, filter: 'blur(0px)' }
  const numberExit = reduceMotion ? { opacity: 0 } : { opacity: 0, y: direction * -14, filter: 'blur(4px)' }

  const pillBase = compact
    ? 'inline-flex min-w-[96px] items-center justify-center gap-1.5 rounded-full px-2.5 py-1.5 text-[11px] font-semibold tabular-nums'
    : 'inline-flex min-w-[108px] items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold tabular-nums'

  return (
    <div className="flex w-full min-w-0 flex-col gap-1.5" role="group" aria-label="Sinkronisasi lirik">
      <div className="relative flex min-h-[30px] w-full items-center justify-center">
        <AnimatePresence>
          {chip && !reduceMotion && (
            <motion.span
              key={chip.id}
              initial={{ opacity: 0, y: 6, scale: 0.92 }}
              animate={{ opacity: 1, y: -14, scale: 1 }}
              exit={{ opacity: 0, y: -24, scale: 0.96 }}
              transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none absolute -top-1 left-1/2 z-10 -translate-x-1/2 rounded-full bg-accent/18 px-2 py-0.5 text-[10px] font-bold tabular-nums text-accent shadow-[0_8px_20px_rgba(37,241,107,0.18)]"
            >
              {chip.text}
            </motion.span>
          )}
        </AnimatePresence>

        <AnimatePresence mode="wait" initial={false}>
          {active ? (
            <motion.button
              key="offset-active"
              type="button"
              title="Klik untuk reset offset ke 0.0s"
              aria-label={`Reset offset ${formatted} ke 0.0s`}
              onClick={resetOffset}
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: 4 }}
              animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -4 }}
              transition={OFFSET_SPRING}
              whileHover={reduceMotion ? undefined : { scale: 1.02 }}
              whileTap={reduceMotion ? undefined : { scale: 0.97 }}
              className={`${pillBase} relative overflow-hidden bg-accent/15 text-accent shadow-[0_0_0_rgba(37,241,107,0)] transition-colors duration-200 hover:bg-accent/25`}
            >
              <motion.span
                key={`glow-${pulseKey}`}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full"
                initial={reduceMotion ? false : { boxShadow: '0 0 0 rgba(37,241,107,0)', opacity: 0.9 }}
                animate={reduceMotion ? { opacity: 1 } : { boxShadow: ['0 0 0 rgba(37,241,107,0)', '0 0 18px rgba(37,241,107,0.35)', '0 0 8px rgba(37,241,107,0.12)'], opacity: 1 }}
                transition={{ duration: 0.55, ease: 'easeOut' }}
              />
              <span className="relative flex min-w-[52px] items-center justify-center overflow-hidden">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={formatted}
                    initial={numberInitial}
                    animate={numberAnimate}
                    exit={numberExit}
                    transition={numberTransition}
                    className="block"
                  >
                    {formatted}
                  </motion.span>
                </AnimatePresence>
              </span>
              <motion.span
                aria-hidden="true"
                className="relative flex h-4 w-4 shrink-0 items-center justify-center"
                animate={reduceMotion ? undefined : { rotate: resetSpin * -360 }}
                transition={{ type: 'spring', stiffness: 260, damping: 20 }}
              >
                <SpinnerIcon className="h-3.5 w-3.5" />
              </motion.span>
            </motion.button>
          ) : (
            <motion.span
              key="offset-idle"
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
              animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className={`${pillBase} bg-white/[0.05] text-white/50`}
            >
              <span className="relative flex min-w-[52px] items-center justify-center overflow-hidden">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={formatted}
                    initial={numberInitial}
                    animate={numberAnimate}
                    exit={numberExit}
                    transition={numberTransition}
                    className="block"
                  >
                    {formatted}
                  </motion.span>
                </AnimatePresence>
              </span>
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      <div className={`grid w-full min-w-0 grid-cols-4 rounded-full bg-white/[0.06] ${compact ? 'gap-1 p-1' : 'gap-1.5 p-1'}`}>
        {STEPS.map((step) => {
          const disabled = step < 0 ? atMin : atMax
          return (
            <motion.button
              key={step}
              type="button"
              aria-label={step < 0 ? `Mundurkan lirik ${Math.abs(step)} detik` : `Majukan lirik ${step} detik`}
              disabled={disabled}
              onClick={() => applyStep(step)}
              whileHover={reduceMotion || disabled ? undefined : { scale: 1.04, backgroundColor: 'rgba(255,255,255,0.12)' }}
              whileTap={reduceMotion || disabled ? undefined : { scale: 0.92 }}
              transition={OFFSET_SPRING}
              className={`min-w-0 w-full rounded-full px-2 py-1.5 text-center font-medium tabular-nums whitespace-nowrap text-white/75 transition-colors duration-200 hover:text-white disabled:opacity-35 disabled:hover:bg-transparent ${compact ? 'text-[10px]' : 'text-xs'}`}
            >
              {step > 0 ? '+' : ''}{step.toFixed(1)}s
            </motion.button>
          )
        })}
      </div>
    </div>
  )
}
