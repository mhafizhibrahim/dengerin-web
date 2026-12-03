import type { ListeningEvent } from './activityTypes'
import { getAppNow } from '../store/devStore'

export type ActivityPeriod = '7d' | '30d' | 'year' | 'all'
export type DeviceFilter = 'all' | 'pc' | 'android'
export type WrappedPersonaId = 'night-explorer' | 'loyalist' | 'repeater' | 'marathoner' | 'lossless-collector' | 'mood-traveler'

export interface WrappedReport {
  year: number
  totalMinutes: number
  totalHours: number
  totalPlays: number
  uniqueSongs: number
  uniqueArtists: number
  deviceSplit: { pcMinutes: number; androidMinutes: number; otherMinutes: number; pc: { minutes: number; plays: number }; android: { minutes: number; plays: number } }
  topSongs: Array<{ key: string; trackId: string; videoId: string; title: string; artist: string; artwork: string; plays: number; minutes: number; firstPlayedAt: string; peakMonth: string }>
  topArtists: Array<{ key: string; artist: string; artwork: string; plays: number; minutes: number; share: number }>
  streak: { longest: number; active: number }
  longestStreak: number
  currentStreak: number
  hourly: number[]
  hourDistribution: number[]
  weekday: number[]
  monthly: number[]
  peakHour: number
  peakDay: string
  dominantHourLabel: string
  favoriteDay: string
  dominantPeriod: 'Pagi Cerah' | 'Fokus Siang' | 'Senja Santai' | 'Penghuni Malam'
  monthlyNarrative: string
  persona: { id: WrappedPersonaId; name: string; title: string; description: string }
}

const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const PERSONA_COPY: Record<WrappedPersonaId, { title: string; description: string }> = {
  'night-explorer': { title: 'Penjelajah Tengah Malam', description: 'Kamu paling hidup saat dunia mulai sunyi. Playlist-mu jadi teman setia di jam-jam larut.' },
  'loyalist': { title: 'Si Paling Setia', description: 'Saat menemukan artis yang cocok, kamu benar-benar mendalami dunianya.' },
  'repeater': { title: 'Pengulang Lagu Favorit', description: 'Ada lagu yang rasanya tidak pernah cukup sekali. Kamu tahu cara menikmati momen terbaik.' },
  'marathoner': { title: 'Maraton Musik', description: 'Musik bukan sekadar latar bagimu-ia ritme harian yang panjang dan konsisten.' },
  'lossless-collector': { title: 'Kolektor Audio Jernih', description: 'Kamu menghargai detail dan kualitas. Setiap putaran terasa disengaja.' },
  'mood-traveler': { title: 'Penikmat Lintas Suasana', description: 'Selera musikmu fleksibel, mengikuti suasana hati dan waktu. Kamu selalu punya soundtrack yang pas.' },
}

function localDateKey(iso: string): string {
  const d = new Date(iso)
  if (!Number.isFinite(d.getTime())) return ''
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function eventMinutes(event: ListeningEvent): number {
  return Math.max(0, event.listenedSec) / 60
}

export function filterEvents(events: ListeningEvent[], period: ActivityPeriod, device: DeviceFilter, now = getAppNow()): ListeningEvent[] {
  const end = now.getTime()
  const start = period === '7d' ? end - 7 * 86400000
    : period === '30d' ? end - 30 * 86400000
    : period === 'year' ? new Date(now.getFullYear(), 0, 1).getTime()
    : 0
  return events.filter((event) => {
    if (device !== 'all' && event.deviceType !== device) return false
    const ms = Date.parse(event.playedAt)
    if (!Number.isFinite(ms)) return false
    if (start && ms < start) return false
    if (ms > end + 86400000) return false
    return event.listenedSec > 0
  })
}

function streaks(events: ListeningEvent[], now: Date) {
  const days = [...new Set(events.map((event) => localDateKey(event.playedAt)).filter(Boolean))].sort()
  if (!days.length) return { longest: 0, active: 0 }
  let longest = 1
  let run = 1
  for (let i = 1; i < days.length; i += 1) {
    const prev = new Date(`${days[i - 1]}T00:00:00`)
    const cur = new Date(`${days[i]}T00:00:00`)
    const diff = Math.round((cur.getTime() - prev.getTime()) / 86400000)
    if (diff === 1) { run += 1; longest = Math.max(longest, run) } else run = 1
  }
  const today = localDateKey(now.toISOString())
  const yesterday = localDateKey(new Date(now.getTime() - 86400000).toISOString())
  let active = 0
  if (days.includes(today) || days.includes(yesterday)) {
    let cursor = days.includes(today) ? today : yesterday
    const set = new Set(days)
    while (set.has(cursor)) {
      active += 1
      const d = new Date(`${cursor}T00:00:00`)
      d.setDate(d.getDate() - 1)
      cursor = localDateKey(d.toISOString())
    }
  }
  return { longest, active }
}

function dominantPeriod(hourly: number[]): WrappedReport['dominantPeriod'] {
  const buckets = {
    'Pagi Cerah': hourly.slice(5, 12).reduce((a, b) => a + b, 0),
    'Fokus Siang': hourly.slice(12, 17).reduce((a, b) => a + b, 0),
    'Senja Santai': hourly.slice(17, 22).reduce((a, b) => a + b, 0),
    'Penghuni Malam': hourly.slice(22).reduce((a, b) => a + b, 0) + hourly.slice(0, 5).reduce((a, b) => a + b, 0),
  }
  return (Object.entries(buckets).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'Senja Santai') as WrappedReport['dominantPeriod']
}

function persona(report: Omit<WrappedReport, 'persona'>): WrappedReport['persona'] {
  const nightMinutes = report.hourly.slice(22).reduce((a, b) => a + b, 0) + report.hourly.slice(0, 5).reduce((a, b) => a + b, 0)
  const topSongShare = report.topSongs[0] ? report.topSongs[0].plays / Math.max(1, report.totalPlays) : 0
  const topArtistShare = report.topArtists[0]?.share ?? 0
  const uniqueRatio = report.uniqueSongs / Math.max(1, report.totalPlays)
  const nightRatio = nightMinutes / Math.max(1, report.hourly.reduce((a, b) => a + b, 0))
  const pick = (id: WrappedPersonaId): WrappedReport['persona'] => ({ id, name: PERSONA_COPY[id].title, ...PERSONA_COPY[id] })
  if (nightRatio > 0.35) return pick('night-explorer')
  if (topArtistShare > 0.28) return pick('loyalist')
  if (topSongShare > 0.12) return pick('repeater')
  if (report.totalMinutes > 3000 || report.streak.longest >= 14) return pick('marathoner')
  if (uniqueRatio < 0.45) return pick('lossless-collector')
  return pick('mood-traveler')
}

export function getWrappedReport(events: ListeningEvent[], year: number, device: DeviceFilter = 'all', now = getAppNow(), personaOverride?: WrappedPersonaId): WrappedReport {
  const filtered = events.filter((event) => {
    if (device !== 'all' && event.deviceType !== device) return false
    const date = new Date(event.playedAt)
    return Number.isFinite(date.getTime()) && date.getFullYear() === year && event.listenedSec > 0
  })
  return buildReport(filtered, year, now, personaOverride)
}

export function buildStats(events: ListeningEvent[], period: ActivityPeriod, device: DeviceFilter, now = getAppNow()) {
  const filtered = filterEvents(events, period, device, now)
  return buildReport(filtered, now.getFullYear(), now)
}

function buildReport(filtered: ListeningEvent[], year: number, now: Date, personaOverride?: WrappedPersonaId): WrappedReport {
  const totalMinutesRaw = filtered.reduce((sum, event) => sum + eventMinutes(event), 0)
  const totalMinutes = Math.round(totalMinutesRaw)
  const totalPlays = filtered.length
  const uniqueSongs = new Set(filtered.map((event) => `${event.title}::${event.artist}`.toLowerCase())).size
  const uniqueArtists = new Set(filtered.map((event) => event.artist.toLowerCase().trim()).filter(Boolean)).size

  const deviceSplit = {
    pc: { minutes: 0, plays: 0 },
    android: { minutes: 0, plays: 0 },
  }
  for (const event of filtered) {
    if (event.deviceType === 'pc' || event.deviceType === 'android') {
      deviceSplit[event.deviceType].minutes += eventMinutes(event)
      deviceSplit[event.deviceType].plays += 1
    }
  }
  deviceSplit.pc.minutes = Math.round(deviceSplit.pc.minutes)
  deviceSplit.android.minutes = Math.round(deviceSplit.android.minutes)

  const songMap = new Map<string, { key: string; trackId: string; videoId: string; title: string; artist: string; artwork: string; plays: number; minutes: number; firstPlayedAt: string; months: number[] }>()
  const artistMap = new Map<string, { key: string; artist: string; artwork: string; plays: number; minutes: number }>()
  const hourly = Array.from({ length: 24 }, () => 0)
  const weekday = Array.from({ length: 7 }, () => 0)
  const monthly = Array.from({ length: 12 }, () => 0)

  for (const event of filtered) {
    const date = new Date(event.playedAt)
    const hour = date.getHours()
    const day = date.getDay()
    const month = date.getMonth()
    hourly[hour] += eventMinutes(event)
    weekday[day] += eventMinutes(event)
    monthly[month] += eventMinutes(event)

    const songKey = `${event.title}::${event.artist}`.toLowerCase()
    const song = songMap.get(songKey) ?? { key: songKey, trackId: event.trackId, videoId: event.videoId, title: event.title, artist: event.artist, artwork: event.artwork, plays: 0, minutes: 0, firstPlayedAt: event.playedAt, months: Array.from({ length: 12 }, () => 0) }
    song.plays += 1
    song.minutes += eventMinutes(event)
    if (!song.artwork && event.artwork) song.artwork = event.artwork
    if (!song.videoId && event.videoId) song.videoId = event.videoId
    if (!song.trackId && event.trackId) song.trackId = event.trackId
    if (Date.parse(event.playedAt) < Date.parse(song.firstPlayedAt)) song.firstPlayedAt = event.playedAt
    song.months[month] += 1
    songMap.set(songKey, song)

    const artistKey = event.artist.toLowerCase().trim() || 'unknown'
    const artist = artistMap.get(artistKey) ?? { key: artistKey, artist: event.artist || 'Artis tidak dikenal', artwork: event.artwork, plays: 0, minutes: 0 }
    artist.plays += 1
    artist.minutes += eventMinutes(event)
    if (!artist.artwork && event.artwork) artist.artwork = event.artwork
    artistMap.set(artistKey, artist)
  }

  const topSongs = [...songMap.values()]
    .sort((a, b) => b.plays - a.plays || b.minutes - a.minutes)
    .slice(0, 10)
    .map((song) => ({ key: song.key, trackId: song.trackId, videoId: song.videoId, title: song.title, artist: song.artist, artwork: song.artwork, plays: song.plays, minutes: Math.round(song.minutes), firstPlayedAt: song.firstPlayedAt, peakMonth: MONTH_NAMES[song.months.indexOf(Math.max(...song.months))] ?? 'Jan' }))
  const topArtists = [...artistMap.values()]
    .sort((a, b) => b.minutes - a.minutes || b.plays - a.plays)
    .slice(0, 10)
    .map((artist) => ({ key: artist.key, artist: artist.artist, artwork: artist.artwork, plays: artist.plays, minutes: Math.round(artist.minutes), share: totalMinutesRaw > 0 ? artist.minutes / totalMinutesRaw : 0 }))

  const hourPeak = hourly.indexOf(Math.max(...hourly))
  const weekdayPeak = weekday.indexOf(Math.max(...weekday))
  const streak = streaks(filtered, now)
  const monthlyPeak = monthly.indexOf(Math.max(...monthly))
  const monthNarrative = monthlyPeak >= 0 && monthly[monthlyPeak] > 0 ? `Bulan paling aktifmu adalah ${MONTH_NAMES[monthlyPeak]}.` : 'Terus dengarkan musik untuk membuka cerita bulananmu.'
  const base: Omit<WrappedReport, 'persona'> = {
    year,
    totalMinutes,
    totalHours: +(totalMinutesRaw / 60).toFixed(1),
    totalPlays,
    uniqueSongs,
    uniqueArtists,
    deviceSplit: { ...deviceSplit, pcMinutes: deviceSplit.pc.minutes, androidMinutes: deviceSplit.android.minutes, otherMinutes: Math.max(0, totalMinutes - deviceSplit.pc.minutes - deviceSplit.android.minutes) },
    topSongs,
    topArtists,
    streak,
    longestStreak: streak.longest,
    currentStreak: streak.active,
    hourly: hourly.map((value) => Math.round(value)),
    hourDistribution: hourly.map((value) => Math.round(value)),
    weekday: weekday.map((value) => Math.round(value)),
    monthly: monthly.map((value) => Math.round(value)),
    peakHour: hourPeak,
    peakDay: DAY_NAMES[weekdayPeak] ?? 'Senin',
    dominantHourLabel: `${String(hourPeak).padStart(2, '0')}:00`,
    favoriteDay: DAY_NAMES[weekdayPeak] ?? 'Senin',
    dominantPeriod: dominantPeriod(hourly),
    monthlyNarrative: monthNarrative,
  }
  const auto = persona(base)
  const p = personaOverride ? { ...auto, id: personaOverride, ...PERSONA_COPY[personaOverride] } : auto
  return { ...base, persona: { ...p, name: p.title } }
}
