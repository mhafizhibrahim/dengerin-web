import type { ApiTrack } from '../../../shared/types'
import { safeArtworkUrl } from '../lib/artwork'
import { usePlayerStore } from '../store/playerStore'

/**
 * Jembatan MediaSession Windows: metadata, status putar, posisi, dan tombol
 * media/headset. Semua aksi diteruskan ke store agar tidak ada loop audio.
 */

/** Perbarui metadata lagu aktif; `null` membersihkan metadata saat antrean kosong. */
export function syncMediaMetadata(track: ApiTrack | null | undefined): void {
  if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return
  if (!track) {
    navigator.mediaSession.metadata = null
    return
  }
  const artworkUrl = safeArtworkUrl(track.thumbnail, track.videoId)
  navigator.mediaSession.metadata = new MediaMetadata({
    title: track.title,
    artist: track.artist,
    album: track.album || 'soniv',
    artwork: artworkUrl
      ? [
          { src: artworkUrl, sizes: '96x96', type: 'image/jpeg' },
          { src: artworkUrl, sizes: '192x192', type: 'image/jpeg' },
          { src: artworkUrl, sizes: '512x512', type: 'image/jpeg' },
        ]
      : [],
  })
}

/** Sinkronkan posisi playback ke pop-up volume Windows. Aman bila WebView belum mendukung. */
export function syncMediaPosition(audio?: HTMLAudioElement | null): void {
  if (!('mediaSession' in navigator) || typeof navigator.mediaSession.setPositionState !== 'function') return
  const state = usePlayerStore.getState()
  const duration = Number.isFinite(audio?.duration) ? audio!.duration : state.duration
  const position = Number.isFinite(audio?.currentTime) ? audio!.currentTime : state.currentTime
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(position)) return
  try {
    navigator.mediaSession.setPositionState({
      duration,
      playbackRate: audio?.playbackRate || 1,
      position: Math.min(Math.max(position, 0), duration),
    })
  } catch {
    // Sebagian WebView belum menerima state posisi; metadata tetap dipakai.
  }
}

/** Samakan status putar dan posisi dengan store saat play/pause/seek berubah. */
export function syncMediaState(audio?: HTMLAudioElement | null): void {
  if (!('mediaSession' in navigator)) return
  navigator.mediaSession.playbackState = usePlayerStore.getState().isPlaying ? 'playing' : 'paused'
  syncMediaPosition(audio)
}

/** Daftarkan tombol media keyboard/headset ke aksi store yang sudah ada. */
export function installMediaActions(): void {
  if (!('mediaSession' in navigator)) return
  const set = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
    try {
      navigator.mediaSession.setActionHandler(action, handler)
    } catch {
      // Aksi tidak didukung oleh perangkat.
    }
  }
  set('play', () => usePlayerStore.getState().setPlaying(true))
  set('pause', () => usePlayerStore.getState().setPlaying(false))
  set('previoustrack', () => usePlayerStore.getState().previous())
  set('nexttrack', () => usePlayerStore.getState().next())
  set('seekto', (details) => {
    if (details.seekTime !== undefined) usePlayerStore.getState().seek(details.seekTime)
  })
  set('seekbackward', (details) => {
    usePlayerStore.getState().seek(usePlayerStore.getState().currentTime - (details.seekOffset || 10))
  })
  set('seekforward', (details) => {
    usePlayerStore.getState().seek(usePlayerStore.getState().currentTime + (details.seekOffset || 10))
  })
}

/** Lepaskan handler agar tidak menunjuk audio yang sudah dibuang. */
export function removeMediaActions(): void {
  if (!('mediaSession' in navigator)) return
  const actions: MediaSessionAction[] = [
    'play',
    'pause',
    'previoustrack',
    'nexttrack',
    'seekto',
    'seekbackward',
    'seekforward',
  ]
  for (const action of actions) {
    try {
      navigator.mediaSession.setActionHandler(action, null)
    } catch {
      // Aksi tidak didukung oleh perangkat.
    }
  }
}
