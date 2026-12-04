import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { getWrappedReport, type WrappedReport } from '../lib/wrappedAnalytics'
import { getWrappedYear } from '../lib/wrappedSeason'
import { useActivityStore } from '../store/activityStore'
import { useAuthStore } from '../store/authStore'
import { getAppNow, useDevStore } from '../store/devStore'
import { CloseIcon } from './AppIcons'
import { apiUrl } from '../lib/api'

type ThemeId = 'hijau-neon' | 'hitam-minimalis' | 'ungu-elektrik' | 'oranye-hangat'

const THEMES: Record<ThemeId, { label: string; bg: string; fg: string; accent: string; soft: string }> = {
  'hijau-neon': { label: 'Hijau Neon', bg: '#07130C', fg: '#F4FFF6', accent: '#25F16B', soft: '#0F3B22' },
  'hitam-minimalis': { label: 'Hitam Minimalis', bg: '#0A0A0A', fg: '#F5F5F5', accent: '#E8E8E8', soft: '#1C1C1C' },
  'ungu-elektrik': { label: 'Ungu Elektrik', bg: '#120A24', fg: '#F7F2FF', accent: '#A970FF', soft: '#3B1E6E' },
  'oranye-hangat': { label: 'Oranye Hangat', bg: '#1F0F06', fg: '#FFF6EE', accent: '#FF9F43', soft: '#6A3417' },
}
const THEME_IDS = Object.keys(THEMES) as ThemeId[]
const AUTO_ADVANCE_MS = 6500

function proxiedArtwork(url: string) {
  if (!url) return ''
  if (url.startsWith('data:') || url.startsWith('blob:')) return url
  try {
    const parsed = new URL(url, window.location.origin)
    if (parsed.origin === window.location.origin) return url
  } catch { return url }
  return apiUrl(`/api/img?url=${encodeURIComponent(url)}`)
}

async function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return null
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

function focusableWithin(root: HTMLElement): HTMLElement[] {
  const selector = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
  return [...root.querySelectorAll<HTMLElement>(selector)].filter((element) => {
    if (element.hasAttribute('hidden') || element.getAttribute('aria-hidden') === 'true') return false
    return element.offsetWidth > 0 || element.offsetHeight > 0 || element === document.activeElement
  })
}

export default function WrappedModal({ open, year, onClose }: { open: boolean; year?: number; onClose: () => void }) {
  const reduceMotion = useReducedMotion()
  const events = useActivityStore((s) => s.events)
  const isDeveloper = useAuthStore((s) => s.profile?.role === 'developer' && s.status === 'authenticated')
  const dev = useDevStore()
  const now = getAppNow()
  const reportYear = year ?? getWrappedYear(now)
  const report = useMemo(() => getWrappedReport(events, reportYear, 'all', now, dev.wrappedPersonaOverride || undefined), [events, reportYear, now, dev.wrappedPersonaOverride])
  const [slide, setSlide] = useState(dev.wrappedOpenSlide || 0)
  const [paused, setPaused] = useState(false)
  const [holdPaused, setHoldPaused] = useState(false)
  const [slideProgress, setSlideProgress] = useState(0)
  // Soundtrack terpisah, mati secara default agar tidak mengganggu antrean/visualizer.
  const [muted, setMuted] = useState(true)
  const [shareTheme, setShareTheme] = useState<ThemeId>('hijau-neon')
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const restoreFocusRef = useRef<HTMLElement | null>(null)

  const slides = useMemo(() => buildSlides(report), [report])
  const total = slides.length
  const isPaused = paused || holdPaused

  useEffect(() => { if (open) setSlide(Math.min(dev.wrappedOpenSlide || 0, Math.max(0, total - 1))) }, [open, dev.wrappedOpenSlide, total])

  useEffect(() => {
    if (!open) return
    restoreFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const focusTimer = window.setTimeout(() => dialogRef.current?.focus(), 30)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }
      if (e.key === 'ArrowRight') { e.preventDefault(); setSlide((s) => Math.min(total - 1, s + 1)) }
      if (e.key === 'ArrowLeft') { e.preventDefault(); setSlide((s) => Math.max(0, s - 1)) }
      if (e.key === ' ' || e.key === 'Spacebar') {
        const target = e.target as HTMLElement | null
        const tag = target?.tagName?.toLowerCase()
        if (tag === 'button' || tag === 'input' || tag === 'select' || tag === 'textarea' || tag === 'a') return
        e.preventDefault()
        setPaused((p) => !p)
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const items = focusableWithin(dialogRef.current)
        if (!items.length) { e.preventDefault(); dialogRef.current.focus(); return }
        const first = items[0]
        const last = items[items.length - 1]
        const active = document.activeElement
        if (e.shiftKey && (active === first || active === dialogRef.current)) {
          e.preventDefault(); last.focus()
        } else if (!e.shiftKey && active === last) {
          e.preventDefault(); first.focus()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(focusTimer)
      window.removeEventListener('keydown', onKey)
      const audio = audioRef.current
      if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load() }
      const previous = restoreFocusRef.current
      restoreFocusRef.current = null
      if (previous && document.contains(previous)) previous.focus()
    }
  }, [open, onClose, total])

  useEffect(() => {
    if (!open) return
    setSlideProgress(0)
    if (isPaused || slide >= total - 1) return
    const startedAt = Date.now()
    const timer = window.setInterval(() => {
      const ratio = Math.min(1, (Date.now() - startedAt) / AUTO_ADVANCE_MS)
      setSlideProgress(ratio * 100)
      if (ratio >= 1) {
        window.clearInterval(timer)
        setSlide((s) => Math.min(total - 1, s + 1))
      }
    }, 100)
    return () => window.clearInterval(timer)
  }, [open, isPaused, slide, total])

  useEffect(() => {
    if (!open) return
    const top = report.topSongs[0]
    const audio = audioRef.current
    if (!top || !audio) return
    const src = top.videoId ? apiUrl(`/api/stream?videoId=${encodeURIComponent(top.videoId)}&quality=standard`) : ''
    if (!src) return
    if (audio.src !== new URL(src, window.location.origin).toString()) { audio.src = src; audio.currentTime = 0 }
    audio.muted = muted
    audio.volume = 0.45
    void audio.play().catch(() => {})
  }, [open, report.topSongs, muted])

  useEffect(() => { const a = audioRef.current; if (a) a.muted = muted }, [muted])

  if (!open || !isDeveloper) return null

  const theme = THEMES[slides[slide]?.theme ?? 'hijau-neon']

  const exportPng = async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 1080; canvas.height = 1920
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const t = THEMES[shareTheme]
    ctx.fillStyle = t.bg; ctx.fillRect(0, 0, 1080, 1920)
    const g = ctx.createLinearGradient(0, 0, 0, 1920)
    g.addColorStop(0, t.soft); g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g; ctx.fillRect(0, 0, 1080, 700)
    ctx.fillStyle = t.accent; ctx.font = 'bold 42px sans-serif'; ctx.fillText('soniv Wrapped ' + reportYear, 72, 120)
    ctx.fillStyle = t.fg; ctx.font = 'bold 84px sans-serif'; wrapText(ctx, report.persona.name, 72, 260, 936, 96)
    ctx.font = '36px sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.82)'; wrapText(ctx, report.persona.description, 72, 360, 936, 48)
    const top = report.topSongs[0]
    if (top) {
      const art = await loadImage(proxiedArtwork(top.artwork))
      if (art) { ctx.drawImage(art, 72, 470, 936, 936) }
      else { ctx.fillStyle = t.soft; ctx.fillRect(72, 470, 936, 936); ctx.fillStyle = t.fg; ctx.font = 'bold 120px sans-serif'; ctx.fillText(top.title.slice(0, 1).toUpperCase(), 500, 980) }
      ctx.fillStyle = t.fg; ctx.font = 'bold 58px sans-serif'; wrapText(ctx, top.title, 72, 1500, 936, 68)
      ctx.font = '38px sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.8)'; wrapText(ctx, top.artist, 72, 1570, 936, 48)
    }
    const stats = [`${report.totalMinutes} menit`, `${report.totalPlays} putaran`, `${report.uniqueArtists} artis`]
    ctx.font = 'bold 34px sans-serif'; ctx.fillStyle = t.accent
    stats.forEach((s, i) => ctx.fillText(s, 72 + i * 320, 1720))
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.font = '28px sans-serif'; ctx.fillText('Dibuat di soniv', 72, 1840)
    const a = document.createElement('a')
    a.download = `soniv-wrapped-${reportYear}.png`
    a.href = canvas.toDataURL('image/png')
    a.click()
  }

  return createPortal(
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 z-[120] bg-black text-white outline-none"
      role="dialog"
      aria-modal="true"
      aria-label={`soniv Wrapped ${reportYear}`}
    >
      <audio ref={audioRef} muted={muted} preload="none" />
      <div className="absolute inset-0" style={{ background: `radial-gradient(circle at 20% 20%, ${theme.soft}, ${theme.bg} 55%)` }} />
      <div className="absolute inset-x-0 top-0 z-20 flex gap-1 px-4 pt-4 sm:px-8">
        {slides.map((_, i) => {
          const fill = i < slide ? 1 : i === slide ? slideProgress / 100 : 0
          return (
            <div key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-white/20">
              <div className="h-full origin-left bg-white transition-transform duration-100" style={{ transform: `scaleX(${fill})` }} />
            </div>
          )
        })}
      </div>
      <div className="absolute right-4 top-8 z-30 flex items-center gap-2 sm:right-8">
        <button type="button" aria-pressed={!muted} onClick={() => setMuted((m) => !m)} className="rounded-full bg-white/10 px-3 py-2 text-xs font-bold">{muted ? 'Suara Mati' : 'Suara'}</button>
        <button type="button" aria-pressed={paused} onClick={() => setPaused((p) => !p)} className="rounded-full bg-white/10 px-3 py-2 text-xs font-bold">{paused ? 'Lanjut' : 'Jeda'}</button>
        <button type="button" onClick={onClose} aria-label="Tutup Wrapped" className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10"><CloseIcon className="kinetic-icon kinetic-close h-5 w-5" /></button>
      </div>
      <button type="button" aria-label="Slide sebelumnya" className="absolute inset-y-0 left-0 z-10 w-1/5 cursor-pointer" onClick={() => setSlide((s) => Math.max(0, s - 1))} />
      <button type="button" aria-label="Slide berikutnya" className="absolute inset-y-0 right-0 z-10 w-1/5 cursor-pointer" onClick={() => setSlide((s) => Math.min(total - 1, s + 1))} />
      <div
        className="relative z-20 flex h-full items-center justify-center px-6 py-20 sm:px-12"
        onPointerDown={(event) => { if (event.button === 0) setHoldPaused(true) }}
        onPointerUp={() => setHoldPaused(false)}
        onPointerCancel={() => setHoldPaused(false)}
        onPointerLeave={() => setHoldPaused(false)}
      >
        <AnimatePresence mode="wait">
          <motion.div key={slide} initial={reduceMotion ? false : { opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -20, scale: 0.98 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }} className="w-full max-w-5xl">
            {slides[slide]?.render({ report, shareTheme, setShareTheme, exportPng })}
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="absolute inset-x-0 bottom-8 z-20 flex justify-center">
        <p className="rounded-full bg-black/30 px-4 py-2 text-[11px] font-bold text-white/70">Slide {slide + 1} dari {total} • tahan untuk jeda</p>
      </div>
    </div>,
    document.body,
  )
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number) {
  const words = text.split(/\s+/)
  let line = ''
  let yy = y
  for (let n = 0; n < words.length; n++) {
    const test = line + words[n] + ' '
    if (ctx.measureText(test).width > maxWidth && n > 0) { ctx.fillText(line, x, yy); line = words[n] + ' '; yy += lineHeight }
    else line = test
  }
  ctx.fillText(line, x, yy)
}

type SlideDef = { theme: ThemeId; render: (ctx: { report: WrappedReport; shareTheme: ThemeId; setShareTheme: (t: ThemeId) => void; exportPng: () => Promise<void> }) => React.ReactNode }

/**
 * Urutan 8 slide: pembuka, ringkasan angka, lagu teratas, artis teratas,
 * jam & hari favorit, perangkat + streak, persona, lalu poster share.
 */
function buildSlides(report: WrappedReport): SlideDef[] {
  const top = report.topSongs[0]
  return [
    { theme: 'hijau-neon', render: ({ report }) => (
      <div className="text-center"><p className="text-sm font-bold uppercase tracking-[0.3em] text-white/70">soniv Wrapped {report.year}</p><h1 className="mt-6 text-5xl font-extrabold tracking-[-0.05em] sm:text-7xl">Tahun musikmu, siap diputar ulang.</h1><p className="mx-auto mt-6 max-w-2xl text-lg text-white/75">Dari menit-menit kecil sampai lagu yang terus kembali, ini cerita mendengarmu.</p></div>
    )},
    { theme: 'ungu-elektrik', render: ({ report }) => (
      <div className="grid gap-6 sm:grid-cols-2"><StatCard label="Total Menit" value={`${report.totalMinutes}`} /><StatCard label="Total Putaran" value={`${report.totalPlays}`} /><StatCard label="Lagu Unik" value={`${report.uniqueSongs}`} /><StatCard label="Artis Unik" value={`${report.uniqueArtists}`} /></div>
    )},
    { theme: 'oranye-hangat', render: () => (
      <div className="grid items-center gap-8 md:grid-cols-[1fr,1fr]"><div>{top?.artwork ? <img src={proxiedArtwork(top.artwork)} alt="" className="aspect-square w-full max-w-md rounded-3xl object-cover" /> : <div className="aspect-square w-full max-w-md rounded-3xl bg-white/10" />} </div><div><p className="text-sm font-bold uppercase tracking-[0.2em] text-white/70">Lagu Teratas</p><h2 className="mt-3 text-4xl font-extrabold tracking-[-0.04em] sm:text-6xl">{top?.title ?? 'Belum ada data'}</h2><p className="mt-3 text-xl text-white/75">{top?.artist ?? 'Putar lagu untuk mulai membangun Wrapped.'}</p><p className="mt-6 text-sm text-white/60">{top ? `${top.plays}x diputar • ${Math.round(top.minutes)} menit` : ''}</p></div></div>
    )},
    { theme: 'hijau-neon', render: ({ report }) => (
      <div><p className="text-sm font-bold uppercase tracking-[0.2em] text-white/70">Artis Teratas</p><div className="mt-6 space-y-3">{report.topArtists.slice(0, 5).map((a, i) => <div key={a.artist} className="flex items-center gap-4 rounded-2xl bg-white/10 px-4 py-3"><span className="w-6 text-sm font-bold text-white/60">{i + 1}</span><div className="flex-1"><p className="font-bold">{a.artist}</p><p className="text-xs text-white/60">{Math.round(a.minutes)} menit • {a.plays} putaran</p></div></div>)}{!report.topArtists.length && <p className="text-white/70">Belum ada artis teratas.</p>}</div></div>
    )},
    { theme: 'ungu-elektrik', render: ({ report }) => (
      <div className="text-center"><p className="text-sm font-bold uppercase tracking-[0.2em] text-white/70">Jam & Hari Favorit</p><h2 className="mt-4 text-4xl font-extrabold tracking-[-0.04em] sm:text-6xl">{String(report.peakHour).padStart(2, '0')}:00</h2><p className="mt-2 text-xl text-white/75">{report.peakDay}</p><div className="mx-auto mt-8 flex h-32 max-w-3xl items-end gap-1">{report.hourDistribution.map((v, i) => <div key={i} className="flex-1 rounded-t bg-white/70" style={{ height: `${(v / Math.max(1, ...report.hourDistribution)) * 100}%`, opacity: i === report.peakHour ? 1 : 0.45 }} />)}</div></div>
    )},
    { theme: 'hitam-minimalis', render: ({ report }) => (
      <div className="grid gap-4 sm:grid-cols-3"><StatCard label="PC" value={`${report.deviceSplit.pcMinutes}m`} /><StatCard label="Android" value={`${report.deviceSplit.androidMinutes}m`} /><StatCard label="Lainnya" value={`${report.deviceSplit.otherMinutes}m`} /><div className="sm:col-span-3 rounded-3xl bg-white/10 p-6"><p className="text-sm font-bold uppercase tracking-[0.2em] text-white/70">Streak Mendengar</p><p className="mt-3 text-5xl font-extrabold">{report.longestStreak} hari</p><p className="mt-2 text-white/70">Streak saat ini {report.currentStreak} hari. {report.monthlyNarrative}</p></div></div>
    )},
    { theme: 'oranye-hangat', render: ({ report }) => (
      <div className="text-center"><p className="text-sm font-bold uppercase tracking-[0.2em] text-white/70">Persona Musikmu</p><h2 className="mt-5 text-5xl font-extrabold tracking-[-0.05em] sm:text-7xl">{report.persona.name}</h2><p className="mx-auto mt-6 max-w-2xl text-lg text-white/75">{report.persona.description}</p></div>
    )},
    { theme: 'hijau-neon', render: ({ report, shareTheme, setShareTheme, exportPng }) => (
      <div className="grid gap-6 md:grid-cols-[1fr,auto] items-center">
        <div className="rounded-3xl p-6" style={{ background: THEMES[shareTheme].bg, color: THEMES[shareTheme].fg }}>
          <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: THEMES[shareTheme].accent }}>soniv Wrapped {report.year}</p>
          <h3 className="mt-3 text-3xl font-extrabold tracking-[-0.04em]">{report.persona.name}</h3>
          <p className="mt-3 text-sm opacity-80">{report.topSongs[0]?.title ? `Lagu teratas: ${report.topSongs[0].title}` : 'Mulai dengarkan musik untuk membangun Wrapped-mu.'}</p>
          <div className="mt-6 grid grid-cols-3 gap-3 text-sm"><div><p className="opacity-60">Menit</p><p className="font-bold">{report.totalMinutes}</p></div><div><p className="opacity-60">Putaran</p><p className="font-bold">{report.totalPlays}</p></div><div><p className="opacity-60">Artis</p><p className="font-bold">{report.uniqueArtists}</p></div></div>
        </div>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">{THEME_IDS.map((t) => <button key={t} type="button" aria-pressed={shareTheme === t} onClick={() => setShareTheme(t)} className={`rounded-full px-3 py-2 text-xs font-bold ${shareTheme === t ? 'bg-white text-black' : 'bg-white/10 text-white'}`}>{THEMES[t].label}</button>)}</div>
          <button type="button" onClick={() => void exportPng()} className="w-full rounded-full bg-white px-5 py-3 text-sm font-bold text-black">Simpan PNG 1080x1920</button>
        </div>
      </div>
    )},
  ]
}

function StatCard({ label, value }: { label: string; value: string }) {
  return <div className="rounded-3xl bg-white/10 p-6"><p className="text-sm font-bold uppercase tracking-[0.16em] text-white/65">{label}</p><p className="mt-3 text-5xl font-extrabold tracking-[-0.05em]">{value}</p></div>
}
