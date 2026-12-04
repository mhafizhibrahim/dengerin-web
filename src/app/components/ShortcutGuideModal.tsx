import { useEffect } from 'react'
import { CloseIcon } from './AppIcons'

const APP_SHORTCUTS: Array<{ keys: string[]; label: string }> = [
  { keys: ['Ctrl', 'K'], label: 'Buka pencarian cepat dari mana saja' },
  { keys: ['Ctrl', '/'], label: 'Buka daftar pintasan ini' },
  { keys: ['Ctrl', ','], label: 'Buka pengaturan' },
  { keys: ['Ctrl', '1/2/3'], label: 'Panel info, antrean, atau sambung perangkat' },
  { keys: ['Space'], label: 'Putar atau jeda' },
  { keys: ['←', '→'], label: 'Mundur atau maju 5 detik' },
  { keys: ['M'], label: 'Matikan atau nyalakan suara' },
  { keys: ['L'], label: 'Buka lirik layar penuh' },
  { keys: ['Esc'], label: 'Tutup panel atau kembali' },
]

const GLOBAL_SHORTCUTS: Array<{ keys: string[]; label: string }> = [
  { keys: ['Ctrl', 'Alt', 'P'], label: 'Putar atau jeda dari aplikasi lain' },
  { keys: ['Ctrl', 'Alt', '→'], label: 'Lagu berikutnya' },
  { keys: ['Ctrl', 'Alt', '←'], label: 'Lagu sebelumnya' },
  { keys: ['Ctrl', 'Alt', 'L'], label: 'Kunci atau buka kunci Floating Lyrics' },
]

function Kbd({ children }: { children: string }) {
  return (
    <kbd className="rounded-md bg-ink/10 px-1.5 py-0.5 font-sans text-[10px] font-bold text-ink">
      {children}
    </kbd>
  )
}

function ShortcutRow({ keys, label }: { keys: string[]; label: string }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl bg-ink/[0.04] px-3 py-2.5">
      <span className="text-xs font-medium text-secondary">{label}</span>
      <span className="flex shrink-0 items-center gap-1">
        {keys.map((key) => <Kbd key={key}>{key}</Kbd>)}
      </span>
    </div>
  )
}

export default function ShortcutGuideModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      data-overlay="true"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      className="animate-pop-in fixed inset-0 z-[75] flex items-center justify-center bg-black/60 px-4 backdrop-blur-md"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pintasan keyboard"
        className="flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-panel shadow-[0_30px_90px_rgba(0,0,0,0.7)]"
      >
        <header className="flex items-start justify-between gap-4 px-6 pt-6">
          <div>
            <p className="soniv-text-eyebrow text-muted">Bantuan</p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-[-0.04em] text-ink">Pintasan Keyboard</h2>
            <p className="mt-1 text-sm text-secondary">Semua tombol yang bisa dipakai tanpa meninggalkan pemutar.</p>
          </div>
          <button
            type="button"
            aria-label="Tutup daftar pintasan"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-secondary transition-colors duration-200 hover:bg-ink/10 hover:text-ink"
          >
            <CloseIcon className="kinetic-icon kinetic-close h-4 w-4" />
          </button>
        </header>

        <div className="soniv-scroll mt-5 space-y-6 overflow-y-auto px-6 pb-6">
          <section>
            <h3 className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-muted">Di dalam soniv</h3>
            <div className="space-y-1.5">
              {APP_SHORTCUTS.map((shortcut) => (
                <ShortcutRow key={shortcut.label} keys={shortcut.keys} label={shortcut.label} />
              ))}
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-muted">Global Windows</h3>
            <div className="space-y-1.5">
              {GLOBAL_SHORTCUTS.map((shortcut) => (
                <ShortcutRow key={shortcut.label} keys={shortcut.keys} label={shortcut.label} />
              ))}
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              Pintasan global hanya aktif di aplikasi desktop dan tetap bekerja saat jendela soniv tidak fokus.
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}
