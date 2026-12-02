import { usePlayerStore, type ThemeMode } from '../store/playerStore'
import { CheckIcon } from './AppIcons'

const THEMES: Array<{
  id: ThemeMode
  label: string
  description: string
  preview: string
}> = [
  {
    id: 'dark',
    label: 'Dark',
    description: 'Kanvas gelap khas soniv dengan aksen sampul.',
    preview: 'bg-[#121212]',
  },
  {
    id: 'light',
    label: 'Light',
    description: 'Permukaan terang bersih tanpa garis tepi.',
    preview: 'bg-[#f4f4f1]',
  },
  {
    id: 'frosted',
    label: 'Frosted Glass',
    description: 'Panel translusen dengan blur lembut.',
    preview: 'bg-[#1b1e1c]/70',
  },
]

export default function ThemeSelector() {
  const theme = usePlayerStore((state) => state.theme)
  const setTheme = usePlayerStore((state) => state.setTheme)

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {THEMES.map((option) => {
        const selected = theme === option.id
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={selected}
            onClick={() => setTheme(option.id)}
            className={`rounded-2xl p-3 text-left transition-[background-color,box-shadow] duration-200 ${
              selected
                ? 'bg-elevated shadow-[0_14px_36px_rgba(0,0,0,0.35)]'
                : 'bg-panel hover:bg-elevated'
            }`}
          >
            <div
              className={`relative flex h-20 items-end gap-1.5 overflow-hidden rounded-xl p-3 ${option.preview} ${
                option.id === 'frosted' ? 'backdrop-blur-xl' : ''
              }`}
            >
              <span className="h-8 flex-1 rounded-md bg-white/15" />
              <span className="h-12 flex-1 rounded-md bg-white/25" />
              <span className="h-6 flex-1 rounded-md bg-white/10" />
              {selected && (
                <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-canvas">
                  <CheckIcon className="h-3 w-3" />
                </span>
              )}
            </div>
            <p className="mt-3 text-sm font-extrabold text-ink">{option.label}</p>
            <p className="mt-1 text-[11px] leading-relaxed text-secondary">{option.description}</p>
          </button>
        )
      })}
    </div>
  )
}
