import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { getWrappedReport, type ActivityPeriod, type DeviceFilter } from '../lib/wrappedAnalytics'
import { getAppNow, useDevStore } from '../store/devStore'
import { useActivityStore } from '../store/activityStore'
import { useAuthStore } from '../store/authStore'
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
  { id: 'all', label: 'Semua' },
  { id: 'pc', label: 'PC' },
  { id: 'android', label: 'Android APK' },
]

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

function barWidth(value: number, max: number) { return `${Math.max(4, (value / Math.max(1, max)) * 100)}%` }

function syncLabel(status: string) {
  if (status === 'success') return 'Tersinkron'
  if (status === 'syncing') return 'Menyinkronkan...'
  if (status === 'error') return 'Gagal sinkron'
  if (status === 'offline') return 'Offline'
  if (status === 'auth-missing') return 'Firebase belum aktif'
  return 'Siap'
}

export default function StatsPage() {
  const navigate = useNavigate()
  const events = useActivityStore((s) => s.events)
  const syncNow = useActivityStore((s) => s.syncNow)
  const resetLocalActivity = useActivityStore((s) => s.resetLocalActivity)
  const forceWrapped = useDevStore((s) => s.forceWrappedBanner)
  const nowOverrideIso = useDevStore((s) => s.nowOverrideIso)
  const auth = useAuthStore()
  const isDeveloper = auth.profile?.role === 'developer' && auth.status === 'authenticated'
  const [period, setPeriod] = useState<ActivityPeriod>('30d')
  const [device, setDevice] = useState<DeviceFilter>('all')
  const now = useMemo(() => getAppNow(), [nowOverrideIso])
  const wrappedYear = getWrappedYear(now)
  const wrappedActive = isDeveloper && (isWrappedSeason(now) || forceWrapped)

  const { report, filtered, stats } = useMemo(() => {
    const reportValue = getWrappedReport(events, wrappedYear, device, now)
    const end = now.getTime()
    const start = period === '7d'
      ? end - 7 * 86400000
      : period === '30d'
        ? end - 30 * 86400000
        : period === 'year'
          ? new Date(now.getFullYear(), 0, 1).getTime()
          : 0
    const filteredEvents = events.filter((event) => {
      if (device !== 'all' && event.deviceType !== device) return false
      const ms = Date.parse(event.playedAt)
      return Number.isFinite(ms) && ms >= start && ms <= end + 86400000
    })
    const totalMinutes = Math.round(filteredEvents.reduce((sum, event) => sum + event.listenedSec / 60, 0))
    const uniqueSongs = new Set(filteredEvents.map((event) => `${event.title}::${event.artist}`.toLowerCase())).size
    const uniqueArtists = new Set(filteredEvents.map((event) => event.artist.toLowerCase())).size
    const songMap = new Map<string, { title: string; artist: string; artwork: string; plays: number; minutes: number; trackId: string }>()
    const artistMap = new Map<string, { artist: string; artwork: string; plays: number; minutes: number }>()
    const hourly = Array.from({ length: 24 }, () => 0)
    const monthly = Array.from({ length: 12 }, () => 0)
    for (const event of filteredEvents) {
      const date = new Date(event.playedAt)
      hourly[date.getHours()] += event.listenedSec / 60
      monthly[date.getMonth()] += event.listenedSec / 60
      const songKey = `${event.title}::${event.artist}`.toLowerCase()
      const song = songMap.get(songKey) ?? { title: event.title, artist: event.artist, artwork: event.artwork, plays: 0, minutes: 0, trackId: event.trackId }
      song.plays += 1; song.minutes += event.listenedSec / 60; if (!song.artwork && event.artwork) song.artwork = event.artwork; songMap.set(songKey, song)
      const artistKey = event.artist.toLowerCase()
      const artist = artistMap.get(artistKey) ?? { artist: event.artist, artwork: event.artwork, plays: 0, minutes: 0 }
      artist.plays += 1; artist.minutes += event.listenedSec / 60; if (!artist.artwork && event.artwork) artist.artwork = event.artwork; artistMap.set(artistKey, artist)
    }
    const pcMinutes = Math.round(filteredEvents.filter((event) => event.deviceType === 'pc').reduce((sum, event) => sum + event.listenedSec / 60, 0))
    const androidMinutes = Math.round(filteredEvents.filter((event) => event.deviceType === 'android').reduce((sum, event) => sum + event.listenedSec / 60, 0))
    return {
      report: reportValue,
      filtered: filteredEvents,
      stats: {
        totalMinutes,
        totalPlays: filteredEvents.length,
        uniqueSongs,
        uniqueArtists,
        topSongs: [...songMap.values()].sort((a, b) => b.plays - a.plays).slice(0, 10),
        topArtists: [...artistMap.values()].sort((a, b) => b.minutes - a.minutes).slice(0, 10),
        hourly,
        monthly,
        pcMinutes,
        androidMinutes,
      },
    }
  }, [events, period, device, wrappedYear, now])

  const maxSong = Math.max(1, ...stats.topSongs.map((song) => song.plays))
  const maxArtist = Math.max(1, ...stats.topArtists.map((artist) => artist.minutes))
  const maxHour = Math.max(1, ...stats.hourly)
  const maxMonth = Math.max(1, ...stats.monthly)
  const crossDeviceTotal = Math.max(1, stats.pcMinutes + stats.androidMinutes)

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 pb-24 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted">Aktivitas</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.04em] text-ink">Statistik Mendengarkan</h1>
          <p className="mt-2 text-sm text-secondary">Lihat pola mendengar kamu di PC dan Android, dengan data lokal-first dan sinkronisasi Firestore opsional.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {PERIODS.map((item) => <button key={item.id} type="button" aria-pressed={period === item.id} onClick={() => setPeriod(item.id)} className={`rounded-full px-3 py-2 text-[11px] font-bold ${period === item.id ? 'bg-ink text-canvas' : 'bg-elevated text-secondary hover:text-ink'}`}>{item.label}</button>)}
          {DEVICES.map((item) => <button key={item.id} type="button" aria-pressed={device === item.id} onClick={() => setDevice(item.id)} className={`rounded-full px-3 py-2 text-[11px] font-bold ${device === item.id ? 'bg-accent text-canvas' : 'bg-elevated text-secondary hover:text-ink'}`}>{item.label}</button>)}
        </div>
      </div>

      {wrappedActive && (
        <motion.button type="button" onClick={() => openWrappedModal(wrappedYear)} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mt-6 flex w-full items-center justify-between rounded-3xl bg-gradient-to-br from-[#0B2418] via-[#143D29] to-[#1F5A3A] p-5 text-left shadow-[0_20px_50px_rgba(0,0,0,0.35)]">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-accent">soniv Wrapped {wrappedYear}</p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-[-0.03em] text-ink">Cerita musik tahun kamu sudah siap</h2>
            <p className="mt-1 text-sm text-secondary">{report.totalMinutes} menit • {report.totalPlays} putaran • {report.uniqueArtists} artis</p>
          </div>
          <span className="rounded-full bg-accent px-4 py-2 text-sm font-bold text-canvas">Tonton Sekarang</span>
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
          <div className="mt-3 h-3 overflow-hidden rounded-full bg-elevated" role="img" aria-label={`PC ${stats.pcMinutes} menit, Android ${stats.androidMinutes} menit`}>
            <div className="h-full bg-accent" style={{ width: `${(stats.pcMinutes / crossDeviceTotal) * 100}%` }} />
          </div>
          <div className="mt-2 flex justify-between text-[11px] text-secondary"><span>PC {stats.pcMinutes} menit</span><span>Android {stats.androidMinutes} menit</span></div>
        </div>
        <div className="rounded-2xl bg-panel p-4">
          <h3 className="text-sm font-bold text-ink">Status Sinkronisasi</h3>
          <p className="mt-2 text-sm text-secondary">
            <span className={`font-bold ${auth.syncStatus === 'error' ? 'text-[#EF4444]' : 'text-ink'}`}>{syncLabel(auth.syncStatus)}</span>
            {auth.lastSyncedAt ? ` • ${new Date(auth.lastSyncedAt).toLocaleString()}` : ''}
          </p>
          <p className="mt-1 text-[11px] text-secondary">{auth.status === 'authenticated' ? `${auth.email} • ${auth.unsyncedCount} event menunggu` : 'Mode lokal/tamu — login Google untuk menggabungkan PC & Android.'}</p>
          {auth.syncError && <p className="mt-1 text-[11px] text-[#EF4444]">{auth.syncError}</p>}
        </div>
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-2">
        <div className="rounded-2xl bg-panel p-4">
          <h3 className="flex items-center gap-2 text-sm font-bold text-ink"><ChartIcon className="h-4 w-4 text-accent" />Top 10 Lagu</h3>
          <div className="mt-3 space-y-2" role="list">
            {stats.topSongs.map((song, index) => (
              <button key={`${song.title}-${song.artist}`} type="button" role="listitem" aria-label={`Putar ${song.title} oleh ${song.artist}, ${song.plays} kali`} onClick={() => navigate(`/app/search?q=${encodeURIComponent(`${song.title} ${song.artist}`)}`)} className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-elevated">
                <span className="w-5 text-xs font-bold text-muted" aria-hidden="true">{index + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2"><p className="truncate text-sm font-semibold text-ink">{song.title}</p><span className="text-[11px] text-secondary">{song.plays}x</span></div>
                  <p className="truncate text-[11px] text-secondary">{song.artist}</p>
                  <div className="mt-1 h-1.5 rounded-full bg-elevated" role="img" aria-label={`${song.plays} putaran`}><div className="h-full rounded-full bg-accent" style={{ width: barWidth(song.plays, maxSong) }} /></div>
                </div>
              </button>
            ))}
            {!stats.topSongs.length && <p className="text-sm text-secondary">Belum ada data mendengar.</p>}
          </div>
        </div>
        <div className="rounded-2xl bg-panel p-4">
          <h3 className="text-sm font-bold text-ink">Top 10 Artis</h3>
          <div className="mt-3 space-y-2" role="list">
            {stats.topArtists.map((artist, index) => (
              <button key={artist.artist} type="button" role="listitem" aria-label={`Cari ${artist.artist}, ${Math.round(artist.minutes)} menit`} onClick={() => navigate(`/app/search?q=${encodeURIComponent(artist.artist)}`)} className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-elevated">
                <span className="w-5 text-xs font-bold text-muted" aria-hidden="true">{index + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2"><p className="truncate text-sm font-semibold text-ink">{artist.artist}</p><span className="text-[11px] text-secondary">{Math.round(artist.minutes)} mnt</span></div>
                  <div className="mt-1 h-1.5 rounded-full bg-elevated" role="img" aria-label={`${Math.round(artist.minutes)} menit`}><div className="h-full rounded-full bg-accent/80" style={{ width: barWidth(artist.minutes, maxArtist) }} /></div>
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
          <div className="mt-4 flex h-40 items-end gap-1" role="img" aria-label="Grafik menit mendengar per jam">
            {stats.hourly.map((value, hour) => (
              <div key={hour} className="group relative flex-1" aria-label={`Jam ${hour}: ${Math.round(value)} menit`}>
                <div className="rounded-t bg-accent/80 transition-opacity duration-200 group-hover:opacity-100" style={{ height: `${(value / maxHour) * 100}%`, minHeight: value > 0 ? 4 : 0, opacity: 0.75 }} />
                <div className="pointer-events-none absolute -top-8 left-1/2 hidden -translate-x-1/2 rounded bg-elevated px-2 py-1 text-[10px] text-ink group-hover:block">{hour}:00 • {Math.round(value)}m</div>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-2xl bg-panel p-4">
          <h3 className="text-sm font-bold text-ink">Tren Bulanan</h3>
          <div className="mt-4 flex h-40 items-end gap-1" role="img" aria-label="Grafik menit mendengar per bulan">
            {stats.monthly.map((value, month) => (
              <div key={month} className="group relative flex-1" aria-label={`${MONTHS[month]}: ${Math.round(value)} menit`}>
                <div className="rounded-t bg-accent/70 transition-opacity duration-200 group-hover:opacity-100" style={{ height: `${(value / maxMonth) * 100}%`, minHeight: value > 0 ? 4 : 0, opacity: 0.75 }} />
                <div className="pointer-events-none absolute -top-8 left-1/2 hidden -translate-x-1/2 rounded bg-elevated px-2 py-1 text-[10px] text-ink group-hover:block">{MONTHS[month]} • {Math.round(value)}m</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        <button type="button" onClick={() => {
          const blob = new Blob([JSON.stringify({
            exportedAt: new Date().toISOString(),
            period,
            device,
            year: wrappedYear,
            summary: {
              totalMinutes: stats.totalMinutes,
              totalPlays: stats.totalPlays,
              uniqueSongs: stats.uniqueSongs,
              uniqueArtists: stats.uniqueArtists,
              pcMinutes: stats.pcMinutes,
              androidMinutes: stats.androidMinutes,
              topSongs: stats.topSongs,
              topArtists: stats.topArtists,
            },
            events: filtered,
          }, null, 2)], { type: 'application/json' })
          const url = URL.createObjectURL(blob)
          const anchor = document.createElement('a')
          anchor.href = url; anchor.download = `soniv-stats-${period}-${device}.json`; anchor.click(); URL.revokeObjectURL(url)
        }} className="rounded-full bg-elevated px-4 py-2.5 text-xs font-bold text-secondary hover:bg-hover hover:text-ink">Ekspor JSON</button>
        <button type="button" onClick={() => {
          if (!window.confirm('Reset statistik lokal? Data lokal di perangkat ini akan dikosongkan; data Firestore tidak dihapus.')) return
          resetLocalActivity()
        }} className="rounded-full bg-elevated px-4 py-2.5 text-xs font-bold text-secondary hover:bg-hover hover:text-ink">Reset Statistik Lokal</button>
      </div>
    </div>
  )
}
