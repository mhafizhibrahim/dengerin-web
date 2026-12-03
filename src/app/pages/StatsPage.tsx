import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { getWrappedReport, type ActivityPeriod, type DeviceFilter } from '../lib/wrappedAnalytics'
import { getAppNow, useDevStore } from '../store/devStore'
import { useActivityStore } from '../store/activityStore'
import { getWrappedYear, isWrappedSeason } from '../lib/wrappedSeason'
import { openWrappedModal } from '../lib/modalEvents'
import { ChartIcon } from '../components/AppIcons'

const PERIODS: Array<{ id: ActivityPeriod; label: string }> = [
  { id: '7d', label: '7 Hari' },
  { id: '30d', label: '30 Hari' },
  { id: 'year', label: 'Tahun Ini' },
  { id: 'all', label: 'Sepanjang Waktu' },
]
const DEVICES: Array<{ id: DeviceFilter; label: string }> = [
  { id: 'all', label: 'Semua Perangkat' },
  { id: 'pc', label: 'PC' },
  { id: 'android', label: 'Android' },
]

function barWidth(value: number, max: number) { return `${Math.max(4, (value / Math.max(1, max)) * 100)}%` }

export default function StatsPage() {
  const navigate = useNavigate()
  const events = useActivityStore((s) => s.events)
  const syncNow = useActivityStore((s) => s.syncNow)
  const forceWrapped = useDevStore((s) => s.forceWrappedBanner)
  const [period, setPeriod] = useState<ActivityPeriod>('30d')
  const [device, setDevice] = useState<DeviceFilter>('all')
  const now = getAppNow()
  const wrappedYear = getWrappedYear(now)
  const report = useMemo(() => getWrappedReport(events, wrappedYear, device, now), [events, wrappedYear, device, now])
  const filtered = useMemo(() => {
    const end = now.getTime()
    const start = period === '7d' ? end - 7 * 86400000 : period === '30d' ? end - 30 * 86400000 : period === 'year' ? new Date(now.getFullYear(), 0, 1).getTime() : 0
    return events.filter((e) => {
      if (device !== 'all' && e.deviceType !== device) return false
      const ms = Date.parse(e.playedAt)
      return Number.isFinite(ms) && ms >= start && ms <= end + 86400000
    })
  }, [events, period, device, now])
  const stats = useMemo(() => {
    const totalMinutes = Math.round(filtered.reduce((s, e) => s + e.listenedSec / 60, 0))
    const uniqueSongs = new Set(filtered.map((e) => `${e.title}::${e.artist}`.toLowerCase())).size
    const uniqueArtists = new Set(filtered.map((e) => e.artist.toLowerCase())).size
    const songMap = new Map<string, { title: string; artist: string; artwork: string; plays: number; minutes: number; trackId: string }>()
    const artistMap = new Map<string, { artist: string; artwork: string; plays: number; minutes: number }>()
    const hourly = Array.from({ length: 24 }, () => 0)
    const monthly = Array.from({ length: 12 }, () => 0)
    for (const e of filtered) {
      const d = new Date(e.playedAt)
      hourly[d.getHours()] += e.listenedSec / 60
      monthly[d.getMonth()] += e.listenedSec / 60
      const sk = `${e.title}::${e.artist}`.toLowerCase()
      const s = songMap.get(sk) ?? { title: e.title, artist: e.artist, artwork: e.artwork, plays: 0, minutes: 0, trackId: e.trackId }
      s.plays += 1; s.minutes += e.listenedSec / 60; if (!s.artwork && e.artwork) s.artwork = e.artwork; songMap.set(sk, s)
      const ak = e.artist.toLowerCase()
      const a = artistMap.get(ak) ?? { artist: e.artist, artwork: e.artwork, plays: 0, minutes: 0 }
      a.plays += 1; a.minutes += e.listenedSec / 60; if (!a.artwork && e.artwork) a.artwork = e.artwork; artistMap.set(ak, a)
    }
    return {
      totalMinutes, totalPlays: filtered.length, uniqueSongs, uniqueArtists,
      topSongs: [...songMap.values()].sort((a, b) => b.plays - a.plays).slice(0, 10),
      topArtists: [...artistMap.values()].sort((a, b) => b.minutes - a.minutes).slice(0, 10),
      hourly, monthly,
      pcMinutes: Math.round(filtered.filter((e) => e.deviceType === 'pc').reduce((s, e) => s + e.listenedSec / 60, 0)),
      androidMinutes: Math.round(filtered.filter((e) => e.deviceType === 'android').reduce((s, e) => s + e.listenedSec / 60, 0)),
    }
  }, [filtered])

  const maxSong = Math.max(1, ...stats.topSongs.map((s) => s.plays))
  const maxArtist = Math.max(1, ...stats.topArtists.map((a) => a.minutes))
  const maxHour = Math.max(1, ...stats.hourly)
  const maxMonth = Math.max(1, ...stats.monthly)
  const wrappedActive = isWrappedSeason(now) || forceWrapped

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 pb-24 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted">Aktivitas</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.04em] text-ink">Statistik Mendengarkan</h1>
          <p className="mt-2 text-sm text-secondary">Lihat pola mendengar kamu di PC dan Android, dengan data lokal-first dan sinkronisasi opsional.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {PERIODS.map((p) => <button key={p.id} type="button" onClick={() => setPeriod(p.id)} className={`rounded-full px-3 py-2 text-[11px] font-bold ${period === p.id ? 'bg-ink text-canvas' : 'bg-elevated text-secondary hover:text-ink'}`}>{p.label}</button>)}
          {DEVICES.map((d) => <button key={d.id} type="button" onClick={() => setDevice(d.id)} className={`rounded-full px-3 py-2 text-[11px] font-bold ${device === d.id ? 'bg-accent text-canvas' : 'bg-elevated text-secondary hover:text-ink'}`}>{d.label}</button>)}
        </div>
      </div>

      {wrappedActive && (
        <motion.button type="button" onClick={() => openWrappedModal(wrappedYear)} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mt-6 flex w-full items-center justify-between rounded-3xl bg-gradient-to-r from-[#1B5E20] via-[#2E7D32] to-[#A7FF83] p-5 text-left text-black">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.18em]">soniv Wrapped {wrappedYear}</p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-[-0.03em]">Cerita musik tahun kamu sudah siap</h2>
            <p className="mt-1 text-sm opacity-80">{report.totalMinutes} menit • {report.totalPlays} putaran • {report.uniqueArtists} artis</p>
          </div>
          <span className="rounded-full bg-black/10 px-4 py-2 text-sm font-bold">Tonton Sekarang</span>
        </motion.button>
      )}

      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ['Total Menit', `${stats.totalMinutes}`], ['Total Putaran', `${stats.totalPlays}`], ['Lagu Unik', `${stats.uniqueSongs}`], ['Artis Unik', `${stats.uniqueArtists}`],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl bg-panel p-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">{label}</p>
            <p className="mt-2 text-3xl font-extrabold tracking-[-0.04em] text-ink">{value}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-[1.2fr,0.8fr]">
        <div className="rounded-2xl bg-panel p-4">
          <div className="flex items-center justify-between"><h3 className="text-sm font-bold text-ink">Rasio PC vs Android</h3><button type="button" onClick={() => void syncNow('manual')} className="text-[11px] font-bold text-accent">Sinkronkan</button></div>
          <div className="mt-3 h-3 overflow-hidden rounded-full bg-elevated">
            <div className="h-full bg-accent" style={{ width: `${(stats.pcMinutes / Math.max(1, stats.pcMinutes + stats.androidMinutes)) * 100}%` }} />
          </div>
          <div className="mt-2 flex justify-between text-[11px] text-secondary"><span>PC {stats.pcMinutes} menit</span><span>Android {stats.androidMinutes} menit</span></div>
        </div>
        <div className="rounded-2xl bg-panel p-4">
          <h3 className="text-sm font-bold text-ink">Status Sinkronisasi</h3>
          <p className="mt-2 text-sm text-secondary">Periksa tab Akun &amp; Sinkronisasi di Pengaturan untuk detail akun, antrean unsynced, dan sinkron manual.</p>
        </div>
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-2">
        <div className="rounded-2xl bg-panel p-4">
          <h3 className="flex items-center gap-2 text-sm font-bold text-ink"><ChartIcon className="h-4 w-4 text-accent" />Top 10 Lagu</h3>
          <div className="mt-3 space-y-2">
            {stats.topSongs.map((song, i) => (
              <button key={`${song.title}-${song.artist}`} type="button" onClick={() => navigate(`/app/search?q=${encodeURIComponent(`${song.title} ${song.artist}`)}`)} className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-elevated">
                <span className="w-5 text-xs font-bold text-muted">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2"><p className="truncate text-sm font-semibold text-ink">{song.title}</p><span className="text-[11px] text-secondary">{song.plays}x</span></div>
                  <p className="truncate text-[11px] text-secondary">{song.artist}</p>
                  <div className="mt-1 h-1.5 rounded-full bg-elevated"><div className="h-full rounded-full bg-accent" style={{ width: barWidth(song.plays, maxSong) }} /></div>
                </div>
              </button>
            ))}
            {!stats.topSongs.length && <p className="text-sm text-secondary">Belum ada data mendengar.</p>}
          </div>
        </div>
        <div className="rounded-2xl bg-panel p-4">
          <h3 className="text-sm font-bold text-ink">Top 10 Artis</h3>
          <div className="mt-3 space-y-2">
            {stats.topArtists.map((artist, i) => (
              <button key={artist.artist} type="button" onClick={() => navigate(`/app/search?q=${encodeURIComponent(artist.artist)}`)} className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-elevated">
                <span className="w-5 text-xs font-bold text-muted">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2"><p className="truncate text-sm font-semibold text-ink">{artist.artist}</p><span className="text-[11px] text-secondary">{Math.round(artist.minutes)} mnt</span></div>
                  <div className="mt-1 h-1.5 rounded-full bg-elevated"><div className="h-full rounded-full bg-accent/80" style={{ width: barWidth(artist.minutes, maxArtist) }} /></div>
                </div>
              </button>
            ))}
            {!stats.topArtists.length && <p className="text-sm text-secondary">Belum ada data artis.</p>}
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-2">
        <div className="rounded-2xl bg-panel p-4">
          <h3 className="text-sm font-bold text-ink">Jam Mendengar (00-23)</h3>
          <div className="mt-4 flex h-40 items-end gap-1">
            {stats.hourly.map((value, hour) => (
              <div key={hour} className="group relative flex-1">
                <div className="rounded-t bg-accent/80 transition-opacity duration-200 group-hover:opacity-100" style={{ height: `${(value / maxHour) * 100}%`, minHeight: value > 0 ? 4 : 0, opacity: 0.75 }} />
                <div className="pointer-events-none absolute -top-8 left-1/2 hidden -translate-x-1/2 rounded bg-elevated px-2 py-1 text-[10px] text-ink group-hover:block">{hour}:00 • {Math.round(value)}m</div>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-2xl bg-panel p-4">
          <h3 className="text-sm font-bold text-ink">Tren Bulanan</h3>
          <div className="mt-4 flex h-40 items-end gap-1">
            {stats.monthly.map((value, month) => (
              <div key={month} className="group relative flex-1">
                <div className="rounded-t bg-accent/70 transition-opacity duration-200 group-hover:opacity-100" style={{ height: `${(value / maxMonth) * 100}%`, minHeight: value > 0 ? 4 : 0, opacity: 0.75 }} />
                <div className="pointer-events-none absolute -top-8 left-1/2 hidden -translate-x-1/2 rounded bg-elevated px-2 py-1 text-[10px] text-ink group-hover:block">{['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'][month]} • {Math.round(value)}m</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        <button type="button" onClick={() => {
          const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), period, device, events: filtered }, null, 2)], { type: 'application/json' })
          const url = URL.createObjectURL(blob)
          const a = document.createElement('a')
          a.href = url; a.download = `soniv-stats-${period}-${device}.json`; a.click(); URL.revokeObjectURL(url)
        }} className="rounded-full bg-elevated px-4 py-2.5 text-xs font-bold text-secondary hover:bg-hover hover:text-ink">Ekspor JSON</button>
        <button type="button" onClick={() => {
          if (!window.confirm('Reset statistik lokal? Data lokal akan dikosongkan dari perangkat ini.')) return
          useActivityStore.setState({ events: [] })
          localStorage.removeItem('soniv-activity-events-v1')
        }} className="rounded-full bg-elevated px-4 py-2.5 text-xs font-bold text-secondary hover:bg-hover hover:text-ink">Reset Statistik Lokal</button>
      </div>
    </div>
  )
}
