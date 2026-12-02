import type { CSSProperties } from 'react'
import { isDesktopApp } from '../lib/api'
import {
  LYRICS_OVERLAY_COLORS,
  LYRICS_OVERLAY_FONT_SIZES,
  setLyricsOverlayClickthrough,
  useLyricsOverlaySettings,
  type LyricsOverlayFontSize,
} from '../lib/lyricsOverlay'
import { CheckIcon } from './AppIcons'

const FONT_ORDER: LyricsOverlayFontSize[] = ['sm', 'md', 'lg', 'xl']

const SHORTCUTS = [
  { keys: 'Ctrl + Alt + P', label: 'Putar / jeda' },
  { keys: 'Ctrl + Alt + →', label: 'Lagu berikutnya' },
  { keys: 'Ctrl + Alt + ←', label: 'Lagu sebelumnya' },
  { keys: 'Ctrl + Alt + L', label: 'Kunci / buka kunci overlay' },
]

function Toggle({
  checked,
  label,
  onChange,
}: {
  checked: boolean
  label: string
  onChange: () => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ${
        checked ? 'bg-accent' : 'bg-elevated-2'
      }`}
    >
      <span
        className={`h-5 w-5 rounded-full bg-white transition-transform duration-200 ease-soft ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  )
}

/** Pengaturan jendela lirik mengambang; hanya tampil di aplikasi desktop. */
export default function FloatingLyricsSettings() {
  const { settings, update } = useLyricsOverlaySettings()
  if (!isDesktopApp) return null

  const toggleLock = () => {
    const locked = !settings.locked
    update({ locked })
    void setLyricsOverlayClickthrough(locked).catch(() => {})
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-white/[0.04] p-4">
        <h4 className="text-sm font-bold text-ink">Warna teks lirik</h4>
        <p className="mt-1 text-[11px] leading-relaxed text-secondary">
          Pilih warna yang tetap terbaca di atas game atau wallpaper apa pun.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {LYRICS_OVERLAY_COLORS.map((color) => {
            const selected = settings.color.toLowerCase() === color.toLowerCase()
            return (
              <button
                key={color}
                type="button"
                aria-label={`Warna ${color}`}
                aria-pressed={selected}
                onClick={() => update({ color })}
                className="relative flex h-9 w-9 items-center justify-center rounded-full transition-transform duration-200 hover:scale-105"
                style={{ backgroundColor: color }}
              >
                {selected && <CheckIcon className="h-4 w-4 text-black/75" />}
              </button>
            )
          })}
          <label
            className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[13px] font-bold text-black/70 transition-transform duration-200 hover:scale-105"
            style={{ backgroundColor: settings.color }}
            aria-label="Warna kustom lirik"
          >
            <span className="pointer-events-none">+</span>
            <input
              type="color"
              value={settings.color}
              onChange={(event) => update({ color: event.target.value })}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              aria-label="Pilih warna kustom lirik"
            />
          </label>
        </div>
      </div>

      <div className="rounded-xl bg-white/[0.04] p-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h4 className="text-sm font-bold text-ink">Latar transparan</h4>
            <p className="mt-1 text-[11px] leading-relaxed text-secondary">
              Semakin kecil, semakin menyatu dengan layar di belakangnya.
            </p>
          </div>
          <span className="shrink-0 text-xs font-bold tabular-nums text-accent">
            {settings.bgOpacity}%
          </span>
        </div>
        <input
          type="range"
          min="0"
          max="90"
          step="5"
          value={settings.bgOpacity}
          onChange={(event) => update({ bgOpacity: Number(event.target.value) })}
          className="soniv-range mt-4 w-full"
          style={{ '--soniv-fill': `${(settings.bgOpacity / 90) * 100}%` } as CSSProperties}
          aria-label="Opasitas latar lirik mengambang"
        />
      </div>

      <div className="rounded-xl bg-white/[0.04] p-4">
        <h4 className="text-sm font-bold text-ink">Ukuran teks</h4>
        <div className="mt-3 grid grid-cols-4 gap-2">
          {FONT_ORDER.map((id) => {
            const { label, px } = LYRICS_OVERLAY_FONT_SIZES[id]
            const selected = settings.fontSize === id
            return (
              <button
                key={id}
                type="button"
                aria-pressed={selected}
                aria-label={`Ukuran ${label}`}
                onClick={() => update({ fontSize: id })}
                className={`flex flex-col items-center justify-center rounded-lg px-2 py-2.5 transition-colors duration-200 ${
                  selected ? 'bg-accent text-canvas' : 'bg-elevated text-secondary hover:bg-hover hover:text-ink'
                }`}
              >
                <span className="text-[10px] font-bold uppercase tracking-[0.12em]">{label}</span>
                <span
                  className="mt-1 font-extrabold leading-none"
                  style={{ fontSize: Math.max(14, Math.min(24, px)) }}
                >
                  Aa
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="flex items-start justify-between gap-5 rounded-xl bg-white/[0.04] p-4">
        <div className="min-w-0">
          <h4 className="text-sm font-bold text-ink">Info lagu permanen</h4>
          <p className="mt-1 text-[11px] leading-relaxed text-secondary">
            Tampilkan cover, judul, dan artis di atas lirik meski overlay tidak di-hover.
          </p>
        </div>
        <Toggle
          checked={settings.showTrackInfo}
          label="Tampilkan info lagu permanen"
          onChange={() => update({ showTrackInfo: !settings.showTrackInfo })}
        />
      </div>

      <div className="flex items-start justify-between gap-5 rounded-xl bg-white/[0.04] p-4">
        <div className="min-w-0">
          <h4 className="text-sm font-bold text-ink">Mode kunci klik tembus</h4>
          <p className="mt-1 text-[11px] leading-relaxed text-secondary">
            Klik di jendela lirik diteruskan ke aplikasi di bawahnya. Buka kunci lewat tombol di bilah pemutar atau Ctrl + Alt + L.
          </p>
        </div>
        <Toggle
          checked={settings.locked}
          label="Kunci klik tembus lirik mengambang"
          onChange={toggleLock}
        />
      </div>

      <div className="rounded-xl bg-white/[0.04] p-4">
        <h4 className="text-sm font-bold text-ink">Pintasan global</h4>
        <p className="mt-1 text-[11px] leading-relaxed text-secondary">
          Bekerja saat soniv berada di system tray atau saat aplikasi lain sedang aktif.
        </p>
        <div className="mt-3 space-y-2">
          {SHORTCUTS.map((shortcut) => (
            <div key={shortcut.keys} className="flex items-center justify-between gap-3">
              <span className="text-[11px] text-secondary">{shortcut.label}</span>
              <kbd className="shrink-0 rounded-md bg-elevated px-2 py-1 font-sans text-[10px] font-bold text-ink">
                {shortcut.keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
