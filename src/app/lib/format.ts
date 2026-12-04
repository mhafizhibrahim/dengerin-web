import type { AudioQuality } from '../../../shared/types'

export function formatTime(value?: number): string {
  if (!Number.isFinite(value) || (value ?? 0) <= 0) return '0:00'
  const seconds = Math.floor(value ?? 0)
  const minutes = Math.floor(seconds / 60)
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`
}

export function formatSize(bytes?: number): string {
  if (!Number.isFinite(bytes) || (bytes ?? 0) <= 0) return '~0,0 MB'
  const megabytes = (bytes ?? 0) / (1024 * 1024)
  return `~${megabytes.toFixed(1).replace('.', ',')} MB`
}

export function qualityDetails(quality: AudioQuality) {
  if (quality === 'lossless') {
    return {
      label: 'Lossless Hybrid',
      main: 'Lossless Hybrid',
      size: 'FLAC/WAV/ALAC lokal',
      kbps: 'Tanpa kompresi lossy',
      estimated: 'Variabel',
      badge: 'Lossless • Lokal',
      codec: 'FLAC/WAV/ALAC',
      tooltip: 'Pakai berkas lossless lokal lebih dulu; bila tidak ada, fallback mulus ke stream standar',
    }
  }
  if (quality === 'saver') {
    return {
      label: 'Hemat Data',
      main: 'Hemat Data',
      size: '~1,8 MB/lagu',
      kbps: '~96 kbps',
      estimated: '~1,8 MB',
      badge: '96k • Hemat',
      codec: 'AAC/Opus',
      tooltip: 'Opus/AAC ~96 kbps • ~1,8 MB • Hemat kuota',
    }
  }
  return {
    label: 'Standar Stabil',
    main: 'Standar Stabil',
    size: '~3–4 MB/lagu',
    kbps: 'Opus 128–160 kbps',
    estimated: '~3–4 MB',
    badge: '128–160k • PC',
    codec: 'Opus/AAC 128 kbps',
    tooltip: 'Opus 128–160 kbps • ~3–4 MB • fallback AAC 128 kbps',
  }
}

function hashSeed(seed: string): number {
  let hash = 0
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) | 0
  }
  return Math.abs(hash)
}

export function themeColorFor(seed: string): string {
  const hue = 120 + (hashSeed(seed) % 90)
  return `hsl(${hue} 58% 38%)`
}

export function lyricTintFor(seed: string): string {
  const hue = 48 + (hashSeed(seed) % 38)
  return `hsl(${hue} 42% 17%)`
}


export function syncStatusLabel(status: string, at?: string | number | Date | null): string {
  if (status === 'success') {
    if (!at) return 'Tersinkron'
    const d = new Date(at)
    if (!Number.isFinite(d.getTime())) return 'Tersinkron'
    return `Tersinkron • ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
  }
  if (status === 'syncing') return 'Menyinkronkan...'
  if (status === 'error') return 'Gagal sinkron'
  if (status === 'offline') return 'Offline'
  if (status === 'auth-missing') return 'Firebase belum aktif'
  return 'Siap'
}
