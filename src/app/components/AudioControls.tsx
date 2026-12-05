import { useEffect, useState, type CSSProperties } from 'react'
import { AudioWaveform, Drum, Guitar, MicVocal, Moon, Music2, SlidersHorizontal } from 'lucide-react'
import {
  EQ_BAND_FREQUENCIES,
  EQ_PRESET_LABELS,
  type EqPreset,
  type SleepTimerMode,
} from '../../../shared/types'
import { formatTime } from '../lib/format'
import { usePlayerStore } from '../store/playerStore'
import SortPopover, { type SortPopoverOption } from './SortPopover'

const BAND_LABELS = ['60 Hz', '230 Hz', '910 Hz', '3,6 kHz', '14 kHz']

const EQ_PRESET_ICONS = {
  flat: AudioWaveform,
  bass_boost: Drum,
  vocal: MicVocal,
  pop: Music2,
  rock: Guitar,
  lofi: Moon,
  custom: SlidersHorizontal,
} as const

const EQ_PRESET_OPTIONS: readonly SortPopoverOption<EqPreset>[] = (Object.keys(EQ_PRESET_LABELS) as EqPreset[])
  .map((value) => ({
    value,
    label: EQ_PRESET_LABELS[value],
    icon: EQ_PRESET_ICONS[value],
  }))

const SLEEP_OPTIONS: Array<{ id: SleepTimerMode; label: string }> = [
  { id: 'off', label: 'Matikan' },
  { id: '15m', label: '15 Menit' },
  { id: '30m', label: '30 Menit' },
  { id: '45m', label: '45 Menit' },
  { id: '60m', label: '1 Jam' },
  { id: 'end_of_track', label: 'Akhir Lagu Ini' },
]

/** Hitungan mundur timer tidur, dipakai pengaturan dan bilah pemutar. */
export function useSleepCountdown() {
  const mode = usePlayerStore((state) => state.sleepTimerMode)
  const endAt = usePlayerStore((state) => state.sleepTimerEndAt)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!endAt || mode === 'off' || mode === 'end_of_track') return
    const update = () => setNow(Date.now())
    update()
    const timer = window.setInterval(update, 1000)
    return () => window.clearInterval(timer)
  }, [endAt, mode])

  const remaining = endAt ? Math.max(0, endAt - now) : 0
  return {
    mode,
    endAt,
    remaining,
    label: endAt && mode !== 'off' && mode !== 'end_of_track'
      ? formatTime(Math.ceil(remaining / 1000))
      : '',
  }
}

function Switch({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean
  onChange: (value: boolean) => void
  label: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 disabled:opacity-40 ${
        checked ? 'bg-accent' : 'bg-elevated-2'
      }`}
    >
      <span
        className={`h-5 w-5 rounded-full bg-ink transition-transform duration-200 ease-soft ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  )
}

export function CrossfadeControl() {
  const enabled = usePlayerStore((state) => state.crossfadeEnabled)
  const seconds = usePlayerStore((state) => state.crossfadeSeconds)
  const setEnabled = usePlayerStore((state) => state.setCrossfadeEnabled)
  const setSeconds = usePlayerStore((state) => state.setCrossfade)

  return (
    <div className="rounded-xl bg-elevated p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold text-ink">Crossfade</p>
          <p className="mt-1 text-[11px] leading-relaxed text-secondary">Lagu berikutnya masuk sebelum lagu ini selesai.</p>
        </div>
        <Switch
          checked={enabled}
          label="Aktifkan crossfade"
          onChange={(value) => {
            setEnabled(value)
            if (value && seconds === 0) setSeconds(4)
          }}
        />
      </div>
      <div className="mt-3 flex items-center gap-3">
        <input
          type="range"
          min={0}
          max={12}
          step={1}
          value={seconds}
          disabled={!enabled}
          aria-label="Durasi crossfade dalam detik"
          onChange={(event) => setSeconds(Number(event.target.value))}
          style={{ '--soniv-fill': `${(seconds / 12) * 100}%` } as CSSProperties}
          className="soniv-range min-w-0 flex-1 disabled:opacity-40"
        />
        <span className="w-12 shrink-0 text-right text-[11px] tabular-nums text-secondary">{seconds} dtk</span>
      </div>
    </div>
  )
}

export function EqualizerControl() {
  const enabled = usePlayerStore((state) => state.eqEnabled)
  const preset = usePlayerStore((state) => state.eqPreset)
  const bands = usePlayerStore((state) => state.eqBands)
  const setEnabled = usePlayerStore((state) => state.setEqEnabled)
  const setPreset = usePlayerStore((state) => state.setEqPreset)
  const setBand = usePlayerStore((state) => state.setEqBand)

  return (
    <div className="rounded-xl bg-elevated p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold text-ink">Equalizer 5 Band</p>
          <p className="mt-1 text-[11px] leading-relaxed text-secondary">Sesuaikan bass sampai treble, −12 dB sampai +12 dB.</p>
        </div>
        <Switch checked={enabled} label="Aktifkan equalizer" onChange={setEnabled} />
      </div>

      <SortPopover
        value={preset}
        options={EQ_PRESET_OPTIONS}
        onChange={setPreset}
        defaultValue="flat"
        label="Preset equalizer"
        width={264}
        fullWidth
        disabled={!enabled}
        className="mt-3"
      />

      <div className="mt-3 flex items-end justify-between gap-1.5">
        {EQ_BAND_FREQUENCIES.map((frequency, index) => {
          const db = bands[index] ?? 0
          return (
            <label key={frequency} className="flex flex-1 flex-col items-center gap-1.5">
              <span className="text-[10px] tabular-nums text-secondary">{db > 0 ? `+${db}` : db} dB</span>
              <input
                type="range"
                min={-12}
                max={12}
                step={1}
                value={db}
                disabled={!enabled}
                aria-label={`Equalizer ${BAND_LABELS[index]}`}
                onChange={(event) => setBand(index, Number(event.target.value))}
                style={{ '--soniv-fill': `${((db + 12) / 24) * 100}%` } as CSSProperties}
                className="soniv-range soniv-vertical disabled:opacity-40"
              />
              <span className="text-[9px] font-semibold text-muted">{BAND_LABELS[index]}</span>
            </label>
          )
        })}
      </div>
    </div>
  )
}

export function SleepTimerControl() {
  const setSleepTimer = usePlayerStore((state) => state.setSleepTimer)
  const clearSleepTimer = usePlayerStore((state) => state.clearSleepTimer)
  const { mode, label } = useSleepCountdown()

  const detail = label
    ? `Berhenti dalam ${label}`
    : mode === 'end_of_track'
      ? 'Berhenti setelah lagu ini selesai.'
      : 'Putar terus sampai timer dimatikan.'

  return (
    <div id="timer" className="scroll-mt-24 rounded-xl bg-elevated p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold text-ink">Timer Tidur</p>
          <p className="mt-1 text-[11px] leading-relaxed text-secondary">{detail}</p>
        </div>
        {mode !== 'off' && (
          <button
            type="button"
            onClick={clearSleepTimer}
            className="shrink-0 rounded-full bg-ink/10 px-2.5 py-1 text-[10px] font-bold text-secondary transition-colors duration-200 hover:bg-ink/20 hover:text-ink"
          >
            Hentikan
          </button>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {SLEEP_OPTIONS.map((option) => {
          const active = mode === option.id
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => option.id === 'off' ? clearSleepTimer() : setSleepTimer(option.id)}
              className={`rounded-full px-2.5 py-1.5 text-[10px] font-bold transition-colors duration-200 ${
                active
                  ? 'bg-accent text-canvas'
                  : 'bg-elevated text-secondary hover:bg-hover hover:text-ink'
              }`}
            >
              {option.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export default function AudioControls() {
  return (
    <div className="space-y-3">
      <CrossfadeControl />
      <EqualizerControl />
      <SleepTimerControl />
    </div>
  )
}
