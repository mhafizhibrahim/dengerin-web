import { useState } from 'react'
import { NextIcon, PauseIcon, PlayIcon, PrevIcon } from '../Icons'

export default function LockscreenPreview() {
  const [playing, setPlaying] = useState(true)
  const playState = playing ? 'running' : 'paused'

  return (
    <div className="mt-7 max-w-sm rounded-2xl bg-elevated p-4">
      <div className="flex items-center justify-between text-[9px] font-bold uppercase tracking-[0.14em] text-muted">
        <span>09:41</span>
        <span>Dengerin</span>
      </div>

      <div className="mt-4 flex items-center gap-3.5">
        <div
          className="h-12 w-12 shrink-0 rounded-xl"
          style={{ backgroundImage: 'linear-gradient(145deg, #163b45, #101e22)' }}
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-bold text-ink">Jalan Pulang</p>
          <p className="truncate text-[11px] text-secondary">Nadia</p>
        </div>
        <span aria-hidden="true" className="flex h-4 w-4 shrink-0 items-end justify-center gap-[3px]">
          {[0, 1, 2].map((index) => (
            <span
              key={index}
              className="animate-eq-bounce h-full w-[3px] rounded-full bg-accent/70"
              style={{ animationPlayState: playState, animationDelay: `${index * 170}ms` }}
            />
          ))}
        </span>
      </div>

      <div className="mt-4 flex items-center justify-center gap-7">
        <button
          type="button"
          aria-label="Sebelumnya"
          className="text-secondary hover:text-ink"
        >
          <PrevIcon className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setPlaying((value) => !value)}
          aria-label={playing ? 'Jeda' : 'Putar'}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-ink text-canvas transition-transform duration-200 ease-soft active:scale-95"
        >
          {playing ? <PauseIcon className="h-4 w-4" /> : <PlayIcon className="h-4 w-4" />}
        </button>
        <button
          type="button"
          aria-label="Berikutnya"
          className="text-secondary hover:text-ink"
        >
          <NextIcon className="h-4 w-4" />
        </button>
      </div>

      <div aria-hidden="true" className="mt-4 h-1 overflow-hidden rounded-full bg-elevated-2">
        <div
          className="progress-run h-full w-full rounded-full bg-accent/70"
          style={{ animationPlayState: playState }}
        />
      </div>
    </div>
  )
}
