import { useCallback, useEffect, useRef, useState } from 'react'
import type { ApiTrack as Track } from '../../../shared/types'
import { fetchLyrics, type LyricLine } from '../lib/lyrics'
import {
  clampOffset,
  onLyricOffsetChange,
  readLyricOffset,
  writeLyricOffset,
} from '../lib/lyricOffset'
import { getProgressTime } from '../player/playbackProgress'
import { usePlayerStore } from '../store/playerStore'
import { useLyricMotion } from '../lib/lyricMotion'

const MANUAL_SCROLL_PAUSE_MS = 3500

export function useLyrics(track: Track | null, autoScroll = true) {
  const [lines, setLines] = useState<LyricLine[]>([])
  const [hasTiming, setHasTiming] = useState(false)
  const [offsetMs, setOffsetMs] = useState(0)
  const [active, setActive] = useState(-1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [autoScrollPaused, setAutoScrollPaused] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const activeLineRef = useRef<HTMLButtonElement>(null)
  const offsetRef = useRef(0)
  const pausedUntilRef = useRef(0)
  const resumeTimerRef = useRef(0)
  const resumeScrollRef = useRef<() => void>(() => {})

  const trackId = track?.id ?? ''
  const endedTrackId = usePlayerStore((state) => state.endedTrackId)
  const ended = Boolean(trackId && endedTrackId === trackId)
  const lyricMotion = useLyricMotion()

  useEffect(() => {
    const next = readLyricOffset(trackId)
    offsetRef.current = next
    setOffsetMs(next)
  }, [trackId])

  useEffect(() => {
    if (!trackId) return
    return onLyricOffsetChange((change) => {
      if (change.trackId === trackId) {
        offsetRef.current = change.ms
        setOffsetMs(change.ms)
      }
    })
  }, [trackId])

  useEffect(() => {
    if (!track) {
      setLines([])
      setHasTiming(false)
      setActive(-1)
      setLoading(false)
      setError('')
      return
    }
    const controller = new AbortController()
    setLoading(true)
    setError('')
    setLines([])
    setHasTiming(false)
    setActive(-1)
    fetchLyrics(track, controller.signal)
      .then((result) => {
        setLines(result.lines)
        setHasTiming(result.hasTiming)
        setLoading(false)
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return
        setError(reason instanceof Error ? reason.message : 'Lirik gagal dimuat')
        setLoading(false)
      })
    return () => controller.abort()
  }, [track?.id])

  useEffect(() => {
    if (!hasTiming || !lines.length || ended) return
    let frame = 0
    const tick = () => {
      const current = getProgressTime() + offsetMs / 1000
      let found = -1
      for (let index = 0; index < lines.length; index += 1) {
        if (lines[index].time > current) break
        found = index
      }
      setActive((previous) => (previous === found ? previous : found))

      // Karaoke fill digerakkan langsung lewat custom property pada node aktif,
      // bukan lewat state React, sehingga tidak ada re-render per frame.
      const node = activeLineRef.current
      if (lyricMotion === 'aurora' && node && found >= 0) {
        const start = lines[found].time
        const nextTime = lines[found + 1]?.time
        const span = nextTime === undefined ? 5 : Math.min(14, Math.max(0.4, nextTime - start))
        const progress = Math.min(1, Math.max(0, (current - start) / span))
        node.style.setProperty('--lyric-progress', progress.toFixed(4))
      }

      frame = window.requestAnimationFrame(tick)
    }
    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [lines, offsetMs, hasTiming, ended, lyricMotion])

  useEffect(() => {
    if (!ended || !lines.length) return
    setActive(lines.length - 1)
  }, [ended, lines])

  const holdAutoScroll = useCallback(() => {
    const until = performance.now() + MANUAL_SCROLL_PAUSE_MS
    const wasPaused = pausedUntilRef.current > performance.now()
    pausedUntilRef.current = until
    if (!wasPaused) setAutoScrollPaused(true)
    if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current)
    resumeTimerRef.current = window.setTimeout(() => {
      resumeTimerRef.current = 0
      pausedUntilRef.current = 0
      setAutoScrollPaused(false)
      resumeScrollRef.current()
    }, MANUAL_SCROLL_PAUSE_MS)
  }, [])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    // Gulir manual menahan auto-scroll selama 3,5 detik agar baris tidak
    // langsung direbut kembali saat pengguna membaca bagian lain.
    container.addEventListener('wheel', holdAutoScroll, { passive: true })
    container.addEventListener('touchstart', holdAutoScroll, { passive: true })
    container.addEventListener('touchmove', holdAutoScroll, { passive: true })
    const onPointerDown = (event: PointerEvent) => {
      if (event.target === container) holdAutoScroll()
    }
    container.addEventListener('pointerdown', onPointerDown)
    container.addEventListener('keydown', holdAutoScroll)
    return () => {
      container.removeEventListener('wheel', holdAutoScroll)
      container.removeEventListener('touchstart', holdAutoScroll)
      container.removeEventListener('touchmove', holdAutoScroll)
      container.removeEventListener('pointerdown', onPointerDown)
      container.removeEventListener('keydown', holdAutoScroll)
    }
  }, [holdAutoScroll])

  const revealActiveLine = useCallback(() => {
    const container = containerRef.current
    const line = activeLineRef.current
    if (!container || !line) return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    const lineOffsetTop =
      line.getBoundingClientRect().top -
      container.getBoundingClientRect().top +
      container.scrollTop
    const lineHeight = line.offsetHeight
    container.scrollTo({
      top: Math.max(0, lineOffsetTop - container.clientHeight / 2 + lineHeight / 2),
      behavior: reduce ? 'auto' : 'smooth',
    })
  }, [])

  resumeScrollRef.current = revealActiveLine

  useEffect(() => {
    if (!autoScroll || active < 0) return
    if (pausedUntilRef.current > performance.now()) return
    revealActiveLine()
  }, [active, autoScroll, lines, revealActiveLine])

  useEffect(() => () => {
    if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current)
  }, [])

  const resumeAutoScroll = useCallback(() => {
    if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current)
    resumeTimerRef.current = 0
    pausedUntilRef.current = 0
    setAutoScrollPaused(false)
    revealActiveLine()
  }, [revealActiveLine])

  const setOffset = useCallback((value: number | ((previous: number) => number)) => {
    const raw = typeof value === 'function' ? value(offsetRef.current) : value
    const next = clampOffset(Math.round(raw))
    offsetRef.current = next
    setOffsetMs(next)
    if (trackId) writeLyricOffset(trackId, next)
  }, [trackId])

  return {
    lines,
    hasTiming,
    offset: offsetMs / 1000,
    offsetMs,
    setOffset,
    active,
    motion: lyricMotion,
    loading,
    error,
    containerRef,
    activeLineRef,
    autoScrollPaused,
    resumeAutoScroll,
  }
}
