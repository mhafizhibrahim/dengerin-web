import { useEffect, useMemo, useRef, useState } from 'react'
import { listen } from '@tauri-apps/api/event'
import { isDesktopApp } from '../lib/api'
import { publicArtworkUrl } from '../lib/artwork'
import { onLyricOffsetChange, readLyricOffset } from '../lib/lyricOffset'
import { fetchLyrics, type LyricLine } from '../lib/lyrics'
import {
  loadLyricsOverlaySettings,
  saveLyricsOverlaySettings,
  setLyricsOverlayClickthrough,
  setLyricsOverlayOpen,
  toggleLyricsOverlay,
  updateLyricsOverlayState,
  useLyricsOverlaySettings,
  type LyricsOverlayCommand,
  type LyricsOverlayState,
} from '../lib/lyricsOverlay'
import { selectCurrentTrack, usePlayerStore } from '../store/playerStore'
import { useLyricMotion } from '../lib/lyricMotion'
import { getProgressTime } from './playbackProgress'

/**
 * Menjembatani pemutar utama dengan jendela lirik mengambang. Data lagu,
 * baris aktif, dan preferensi dikirim lewat Tauri Event agar overlay tetap
 * ringan dan tidak perlu mengakses audio engine secara langsung.
 */
export default function LyricsOverlayBridge() {
  const track = usePlayerStore(selectCurrentTrack)
  const isPlaying = usePlayerStore((state) => state.isPlaying)
  const isLoading = usePlayerStore((state) => state.isLoading)
  const { settings } = useLyricsOverlaySettings()
  const lyricMotion = useLyricMotion()
  const [lines, setLines] = useState<LyricLine[]>([])
  const [hasTiming, setHasTiming] = useState(false)
  const [active, setActive] = useState(-1)
  const [offsetMs, setOffsetMs] = useState(0)

  const trackId = track?.id ?? ''

  useEffect(() => {
    setOffsetMs(readLyricOffset(trackId))
  }, [trackId])

  useEffect(() => {
    if (!trackId) return
    return onLyricOffsetChange((change) => {
      if (change.trackId === trackId) setOffsetMs(change.ms)
    })
  }, [trackId])

  useEffect(() => {
    if (!track) {
      setLines([])
      setHasTiming(false)
      setActive(-1)
      return
    }
    const controller = new AbortController()
    setLines([])
    setHasTiming(false)
    setActive(-1)
    fetchLyrics(track, controller.signal)
      .then((result) => {
        setLines(result.lines)
        setHasTiming(result.hasTiming)
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return
        setLines([])
        setHasTiming(false)
      })
    return () => controller.abort()
  }, [track?.id])

  useEffect(() => {
    if (!lines.length) {
      setActive(-1)
      return
    }
    if (!hasTiming) {
      setActive(0)
      return
    }
    const tick = () => {
      const current = getProgressTime() + offsetMs / 1000
      let found = -1
      for (let index = 0; index < lines.length; index += 1) {
        if (lines[index].time > current) break
        found = index
      }
      setActive((previous) => (previous === found ? previous : found))
    }
    tick()
    const timer = window.setInterval(tick, 250)
    return () => window.clearInterval(timer)
  }, [hasTiming, lines, offsetMs])

  const payload = useMemo<LyricsOverlayState>(() => {
    const activeIndex = active >= 0 ? active : -1
    const current = getProgressTime() + offsetMs / 1000
    const activeLine = activeIndex >= 0 ? lines[activeIndex] : undefined
    const nextLine = activeIndex >= 0 ? lines[activeIndex + 1] : undefined
    const lineDuration = hasTiming && activeLine && nextLine
      ? Math.min(14, Math.max(0.4, nextLine.time - activeLine.time))
      : 0
    const progress = hasTiming && activeLine
      ? Math.min(1, Math.max(0, (current - activeLine.time) / (lineDuration || 5)))
      : 0
    return {
      hasTrack: Boolean(track),
      hasLyrics: lines.length > 0,
      hasTiming,
      title: track?.title ?? '',
      artist: track?.artist ?? '',
      coverUrl: track
        ? publicArtworkUrl(track.coverUrl || track.thumbnail || '', track.videoId)
        : '',
      videoId: track?.videoId ?? '',
      isPlaying,
      isLoading,
      activeText: activeIndex >= 0 ? lines[activeIndex]?.text ?? '' : '',
      nextText: activeIndex >= 0 ? lines[activeIndex + 1]?.text ?? '' : '',
      motion: lyricMotion,
      progress,
      lineDuration,
      ...settings,
    }
  }, [active, hasTiming, isLoading, isPlaying, lines, lyricMotion, offsetMs, settings, track])

  const payloadRef = useRef(payload)
  useEffect(() => {
    payloadRef.current = payload
  }, [payload])

  useEffect(() => {
    if (!isDesktopApp) return
    void updateLyricsOverlayState(payload).catch(() => {})
  }, [payload])

  useEffect(() => {
    if (!isDesktopApp) return
    let active = true
    let unlisten: (() => void) | undefined
    void listen('soniv:lyrics-overlay:ready', () => {
      if (!active) return
      setLyricsOverlayOpen(true)
      void updateLyricsOverlayState(payloadRef.current).catch(() => {})
    }).then((stop) => {
      unlisten = stop
    })
    return () => {
      active = false
      unlisten?.()
    }
  }, [])

  useEffect(() => {
    if (!isDesktopApp) return
    let active = true
    let unlisten: (() => void) | undefined
    void listen<LyricsOverlayCommand>('soniv:lyrics-overlay:command', (event) => {
      if (!active) return
      const command = event.payload
      const state = usePlayerStore.getState()
      if (command === 'toggle') {
        state.togglePlay()
      } else if (command === 'next') {
        state.next()
      } else if (command === 'previous') {
        state.previous()
      } else if (command === 'toggle-lock') {
        const current = loadLyricsOverlaySettings()
        const locked = !current.locked
        saveLyricsOverlaySettings({ ...current, locked })
        void setLyricsOverlayClickthrough(locked).catch(() => {})
      } else if (command === 'close') {
        saveLyricsOverlaySettings({ ...loadLyricsOverlaySettings(), locked: false })
        void setLyricsOverlayClickthrough(false).catch(() => {})
        void toggleLyricsOverlay().catch(() => {})
      }
    }).then((stop) => {
      unlisten = stop
    })
    return () => {
      active = false
      unlisten?.()
    }
  }, [])

  useEffect(() => {
    if (!isDesktopApp) return
    let active = true
    let unlisten: (() => void) | undefined
    void listen('lyrics-overlay-closed', () => {
      if (!active) return
      setLyricsOverlayOpen(false)
      const current = loadLyricsOverlaySettings()
      if (!current.locked) return
      saveLyricsOverlaySettings({ ...current, locked: false })
      void setLyricsOverlayClickthrough(false).catch(() => {})
    }).then((stop) => {
      unlisten = stop
    })
    return () => {
      active = false
      unlisten?.()
    }
  }, [])

  return null
}
