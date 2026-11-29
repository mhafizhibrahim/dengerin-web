import { screenshots } from '../config/screenshots'

export type { PhoneTab } from '../config/screenshots'
import type { PhoneTab } from '../config/screenshots'

type PhoneTabsProps = {
  active: PhoneTab
  onChange: (tab: PhoneTab) => void
}

export default function PhoneTabs({ active, onChange }: PhoneTabsProps) {
  const caption = screenshots.find((shot) => shot.id === active)?.caption

  return (
    <div className="relative z-10 mx-auto mt-7">
      <div
        role="tablist"
        aria-label="Ganti screenshot aplikasi"
        className="mx-auto flex w-fit max-w-full flex-wrap justify-center gap-1 rounded-full bg-panel p-1"
      >
        {screenshots.map((shot) => {
          const isActive = active === shot.id
          return (
            <button
              key={shot.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChange(shot.id)}
              className={`relative rounded-full px-2 py-1.5 text-[10px] font-bold transition-[transform,opacity] duration-300 ease-soft sm:px-2.5 sm:py-2 sm:text-[11px] ${
                isActive ? 'bg-elevated-2 text-ink' : 'text-muted hover:text-secondary'
              }`}
            >
              {shot.label}
              {isActive && (
                <span className="absolute inset-x-2 bottom-0.5 h-0.5 rounded-full bg-accent" />
              )}
            </button>
          )
        })}
      </div>

      <p
        aria-live="polite"
        className="mx-auto mt-3 max-w-[300px] text-center text-[11px] leading-snug text-secondary"
      >
        {caption}
      </p>
    </div>
  )
}
