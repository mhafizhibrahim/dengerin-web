import type { CSSProperties, ReactNode } from 'react'
import { isDesktopApp } from '../lib/api'
import {
  applyLyricsOverlayTemplate,
  LYRICS_OVERLAY_COLORS,
  LYRICS_OVERLAY_FONT_FAMILIES,
  LYRICS_OVERLAY_FONT_SIZES,
  LYRICS_OVERLAY_TEMPLATES,
  setLyricsOverlayClickthrough,
  useLyricsOverlaySettings,
  type LyricsOverlayAlign,
  type LyricsOverlayBlur,
  type LyricsOverlayFontFamily,
  type LyricsOverlayFontSize,
  type LyricsOverlayRadius,
  type LyricsOverlayTemplate,
} from '../lib/lyricsOverlay'
import { CheckIcon } from './AppIcons'

const FONT_ORDER: LyricsOverlayFontSize[] = ['sm', 'md', 'lg', 'xl']
const FONT_FAMILY_ORDER: LyricsOverlayFontFamily[] = ['sans', 'serif', 'mono']
const ALIGN_OPTIONS: Array<{ id: LyricsOverlayAlign; label: string }> = [
  { id: 'left', label: 'Kiri' },
  { id: 'center', label: 'Tengah' },
]
const BLUR_OPTIONS: Array<{ id: LyricsOverlayBlur; label: string }> = [
  { id: 'off', label: 'Mati' },
  { id: 'soft', label: 'Halus' },
  { id: 'strong', label: 'Kuat' },
]
const RADIUS_OPTIONS: Array<{ id: LyricsOverlayRadius; label: string }> = [
  { id: 'sharp', label: 'Tajam' },
  { id: 'medium', label: 'Sedang' },
  { id: 'round', label: 'Bulat' },
]

const SHORTCUTS = [
  { keys: 'Ctrl + Alt + P', label: 'Putar / jeda' },
  { keys: 'Ctrl + Alt + →', label: 'Lagu berikutnya' },
  { keys: 'Ctrl + Alt + ←', label: 'Lagu sebelumnya' },
  { keys: 'Ctrl + Alt + L', label: 'Kunci / buka kunci overlay' },
]

function withAlpha(hex: string, alpha: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return `rgba(255, 255, 255, ${alpha})`
  const r = Number.parseInt(hex.slice(1, 3), 16)
  const g = Number.parseInt(hex.slice(3, 5), 16)
  const b = Number.parseInt(hex.slice(5, 7), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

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
        className={`h-5 w-5 rounded-full bg-ink transition-transform duration-200 ease-soft ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  )
}

function SettingsCard({ title, desc, children }: { title: string; desc?: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl bg-elevated p-4">
      <h4 className="text-sm font-bold text-ink">{title}</h4>
      {desc && <p className="mt-1 text-[11px] leading-relaxed text-secondary">{desc}</p>}
      <div className="mt-3">{children}</div>
    </div>
  )
}

function ChoiceButton({
  selected,
  onClick,
  children,
  className = '',
}: {
  selected: boolean
  onClick: () => void
  children: ReactNode
  className?: string
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`transition-colors duration-200 ${
        selected ? 'bg-accent text-canvas' : 'bg-elevated-2 text-secondary hover:bg-hover hover:text-ink'
      } ${className}`}
    >
      {children}
    </button>
  )
}

function ColorSwatches({
  value,
  onSelect,
  customLabel,
}: {
  value: string
  onSelect: (color: string) => void
  customLabel: string
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {LYRICS_OVERLAY_COLORS.map((color) => {
        const selected = value.toLowerCase() === color.toLowerCase()
        return (
          <button
            key={color}
            type="button"
            aria-label={`Warna ${color}`}
            aria-pressed={selected}
            onClick={() => onSelect(color)}
            className="relative flex h-9 w-9 items-center justify-center rounded-full transition-transform duration-200 hover:scale-105"
            style={{ backgroundColor: color }}
          >
            {selected && <CheckIcon className="h-4 w-4 text-black/75" />}
          </button>
        )
      })}
      <label
        className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[13px] font-bold text-black/70 transition-transform duration-200 hover:scale-105"
        style={{ backgroundColor: value }}
        aria-label={customLabel}
      >
        <span className="pointer-events-none">+</span>
        <input
          type="color"
          value={value}
          onChange={(event) => onSelect(event.target.value)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          aria-label={customLabel}
        />
      </label>
    </div>
  )
}

function TemplatePreview({ id }: { id: LyricsOverlayTemplate }) {
  const option = LYRICS_OVERLAY_TEMPLATES.find((item) => item.id === id) ?? LYRICS_OVERLAY_TEMPLATES[0]
  const { preset } = option
  const face = LYRICS_OVERLAY_FONT_FAMILIES[preset.fontFamily]
  const surface = {
    clean: '8, 10, 9',
    frosted: '28, 32, 30',
    pill: '18, 18, 18',
    neon: '8, 8, 10',
    editorial: '36, 28, 21',
    cinema: '0, 0, 0',
  }[id]
  const alpha = Math.max(preset.bgOpacity / 100, 0.1)
  const radiusClass = { sharp: 'rounded-none', medium: 'rounded-xl', round: 'rounded-2xl' }[preset.radius]
  const next = preset.nextColorAuto ? withAlpha(preset.color, 0.62) : '#A7A7A7'

  return (
    <span
      className={`relative block overflow-hidden px-2.5 py-2 ${radiusClass}`}
      style={{
        backgroundColor: `rgba(${surface}, ${alpha})`,
        backdropFilter: preset.blur === 'off' ? undefined : `blur(${preset.blur === 'strong' ? 12 : 6}px)`,
        WebkitBackdropFilter: preset.blur === 'off' ? undefined : `blur(${preset.blur === 'strong' ? 12 : 6}px)`,
      }}
    >
      {(id === 'pill' || id === 'neon') && (
        <span
          aria-hidden="true"
          className="mb-1 block h-0.5 w-5 rounded-full"
          style={{ backgroundColor: id === 'neon' ? preset.color : '#25F16B' }}
        />
      )}
      <span
        className="block truncate text-[11px] font-extrabold"
        style={{
          color: preset.color,
          fontFamily: face.stack,
          textAlign: preset.align,
          letterSpacing: '-0.02em',
        }}
      >
        Lirik aktif
      </span>
      <span
        className="mt-0.5 block truncate text-[9px] font-semibold"
        style={{ color: next, fontFamily: face.stack, textAlign: preset.align }}
      >
        baris berikutnya
      </span>
    </span>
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

  const selectTemplate = (template: LyricsOverlayTemplate) => {
    update(applyLyricsOverlayTemplate(settings, template))
  }

  return (
    <div className="space-y-4">
      <SettingsCard
        title="Template gaya"
        desc="Klik salah satu kartu untuk menerapkan paket gaya. Semua pilihan di bawahnya tetap bisa diubah bebas."
      >
        <div className="grid grid-cols-2 gap-2.5">
          {LYRICS_OVERLAY_TEMPLATES.map((template) => {
            const selected = settings.template === template.id
            return (
              <button
                key={template.id}
                type="button"
                aria-pressed={selected}
                onClick={() => selectTemplate(template.id)}
                className={`rounded-2xl p-2 text-left transition-colors duration-200 ${
                  selected ? 'bg-accent/15' : 'bg-elevated-2 hover:bg-hover'
                }`}
              >
                <TemplatePreview id={template.id} />
                <span className={`mt-2 flex items-center gap-1.5 text-[11px] font-bold ${selected ? 'text-accent' : 'text-ink'}`}>
                  {template.label}
                  {selected && <CheckIcon className="h-3 w-3 shrink-0" />}
                </span>
                <span className="mt-0.5 block text-[10px] leading-snug text-secondary">{template.hint}</span>
              </button>
            )
          })}
        </div>
        <button
          type="button"
          onClick={() => update(applyLyricsOverlayTemplate(settings, settings.template))}
          className="mt-3 w-full rounded-xl bg-elevated-2 px-3 py-2 text-[11px] font-bold text-secondary transition-colors duration-200 hover:bg-hover hover:text-ink"
        >
          Kembalikan gaya template
        </button>
      </SettingsCard>

      <SettingsCard
        title="Warna teks aktif"
        desc="Pilih warna yang tetap terbaca di atas game atau wallpaper apa pun."
      >
        <ColorSwatches
          value={settings.color}
          onSelect={(color) => update({ color })}
          customLabel="Warna kustom lirik aktif"
        />
      </SettingsCard>

      <SettingsCard
        title="Warna teks berikutnya"
        desc="Otomatis meredupkan warna aktif, atau pilih warna sendiri agar hierarki tetap jelas."
      >
        <div className="flex items-center justify-between gap-4">
          <span className="text-[11px] font-semibold text-secondary">Otomatis redup</span>
          <Toggle
            checked={settings.nextColorAuto}
            label="Warna baris berikutnya otomatis redup"
            onChange={() => update({ nextColorAuto: !settings.nextColorAuto })}
          />
        </div>
        {!settings.nextColorAuto && (
          <div className="mt-3">
            <ColorSwatches
              value={settings.nextColor}
              onSelect={(nextColor) => update({ nextColor })}
              customLabel="Warna kustom baris berikutnya"
            />
          </div>
        )}
      </SettingsCard>

      <SettingsCard title="Gaya huruf">
        <div className="grid grid-cols-3 gap-2">
          {FONT_FAMILY_ORDER.map((id) => {
            const option = LYRICS_OVERLAY_FONT_FAMILIES[id]
            return (
              <ChoiceButton
                key={id}
                selected={settings.fontFamily === id}
                onClick={() => update({ fontFamily: id })}
                className="rounded-xl px-2 py-2.5"
              >
                <span className="block text-[16px] font-bold leading-none" style={{ fontFamily: option.stack }}>
                  Aa
                </span>
                <span className="mt-1.5 block text-[9px] font-bold uppercase tracking-[0.08em]">
                  {option.label}
                </span>
              </ChoiceButton>
            )
          })}
        </div>
      </SettingsCard>

      <SettingsCard title="Ukuran teks">
        <div className="grid grid-cols-4 gap-2">
          {FONT_ORDER.map((id) => {
            const { label, px } = LYRICS_OVERLAY_FONT_SIZES[id]
            return (
              <ChoiceButton
                key={id}
                selected={settings.fontSize === id}
                onClick={() => update({ fontSize: id })}
                className="flex flex-col items-center justify-center rounded-xl px-2 py-2.5"
              >
                <span className="text-[10px] font-bold uppercase tracking-[0.12em]">{label}</span>
                <span
                  className="mt-1 font-extrabold leading-none"
                  style={{ fontSize: Math.max(14, Math.min(24, px)) }}
                >
                  Aa
                </span>
              </ChoiceButton>
            )
          })}
        </div>
      </SettingsCard>

      <SettingsCard title="Perataan">
        <div className="grid grid-cols-2 gap-2">
          {ALIGN_OPTIONS.map((option) => (
            <ChoiceButton
              key={option.id}
              selected={settings.align === option.id}
              onClick={() => update({ align: option.id })}
              className="rounded-xl px-3 py-2.5 text-[11px] font-bold"
            >
              {option.label}
            </ChoiceButton>
          ))}
        </div>
      </SettingsCard>

      <SettingsCard
        title="Latar transparan"
        desc="Semakin kecil, semakin menyatu dengan layar di belakangnya."
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1">
            <input
              type="range"
              min="0"
              max="90"
              step="5"
              value={settings.bgOpacity}
              onChange={(event) => update({ bgOpacity: Number(event.target.value) })}
              className="soniv-range w-full"
              style={{ '--soniv-fill': `${(settings.bgOpacity / 90) * 100}%` } as CSSProperties}
              aria-label="Opasitas latar lirik mengambang"
            />
          </div>
          <span className="shrink-0 text-xs font-bold tabular-nums text-accent">
            {settings.bgOpacity}%
          </span>
        </div>
      </SettingsCard>

      <SettingsCard title="Tingkat blur">
        <div className="grid grid-cols-3 gap-2">
          {BLUR_OPTIONS.map((option) => (
            <ChoiceButton
              key={option.id}
              selected={settings.blur === option.id}
              onClick={() => update({ blur: option.id })}
              className="rounded-xl px-3 py-2.5 text-[11px] font-bold"
            >
              {option.label}
            </ChoiceButton>
          ))}
        </div>
      </SettingsCard>

      <SettingsCard title="Sudut panel">
        <div className="grid grid-cols-3 gap-2">
          {RADIUS_OPTIONS.map((option) => (
            <ChoiceButton
              key={option.id}
              selected={settings.radius === option.id}
              onClick={() => update({ radius: option.id })}
              className="rounded-xl px-3 py-2.5 text-[11px] font-bold"
            >
              {option.label}
            </ChoiceButton>
          ))}
        </div>
      </SettingsCard>

      <div className="flex items-start justify-between gap-5 rounded-2xl bg-elevated p-4">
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

      <div className="flex items-start justify-between gap-5 rounded-2xl bg-elevated p-4">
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

      <SettingsCard title="Pintasan global" desc="Bekerja saat soniv berada di system tray atau saat aplikasi lain sedang aktif.">
        <div className="space-y-2">
          {SHORTCUTS.map((shortcut) => (
            <div key={shortcut.keys} className="flex items-center justify-between gap-3">
              <span className="text-[11px] text-secondary">{shortcut.label}</span>
              <kbd className="shrink-0 rounded-md bg-elevated-2 px-2 py-1 font-sans text-[10px] font-bold text-ink">
                {shortcut.keys}
              </kbd>
            </div>
          ))}
        </div>
      </SettingsCard>
    </div>
  )
}
