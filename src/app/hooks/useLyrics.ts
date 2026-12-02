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

export function useLyrics(track: Track | null, autoScroll = true) {
  const [lines, setLines] = useState<LyricLine[]>([])
  const [hasTiming, setHasTiming] = useState(false)
  const [offsetMs, setOffsetMs] = useState(0)
  const [active, setActive] = useState(-1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)
  const activeLineRef = useRef<HTMLButtonElement>(null)
  const offsetRef = useRef(0)
  const manualScrollUntilRef = useRef(0)

  const trackId = track?.id ?? ''
  const endedTrackId = usePlayerStore((state) => state.endedTrackId)
  const ended = Boolean(trackId && endedTrackId === trackId)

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
      frame = window.requestAnimationFrame(tick)
    }
    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [lines, offsetMs, hasTiming, ended])

  useEffect(() => {
    if (!ended || !lines.length) return
    setActive(lines.length - 1)
  }, [ended, lines])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    // Gulir manual menahan auto-scroll selama 3,5 detik agar baris tidak
    // langsung direbut kembali saat pengguna membaca bagian lain.
    const pauseAutoScroll = () => {
      manualScrollUntilRef.current = performance.now() + 3500
    }
    const onPointerDown = (event: PointerEvent) => {
      if (event.target === container) pauseAutoScroll()
    }
    container.addEventListener('wheel', pauseAutoScroll, { passive: true })
    container.addEventListener('touchstart', pauseAutoScroll, { passive: true })
    container.addEventListener('touchmove', pauseAutoScroll, { passive: true })
    container.addEventListener('pointerdown', onPointerDown)
    container.addEventListener('keydown', pauseAutoScroll)
    return () => {
      container.removeEventListener('wheel', pauseAutoScroll)
      container.removeEventListener('touchstart', pauseAutoScroll)
      container.removeEventListener('touchmove', pauseAutoScroll)
      container.removeEventListener('pointerdown', onPointerDown)
      container.removeEventListener('keydown', pauseAutoScroll)
    }
  }, [])

  useEffect(() => {
    if (!autoScroll || active < 0) return
    const container = containerRef.current
    const line = activeLineRef.current
    if (!container || !line) return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    let timer = 0

    const revealActiveLine = () => {
      const remaining = manualScrollUntilRef.current - performance.now()
      if (remaining > 0) {
        timer = window.setTimeout(revealActiveLine, Math.min(remaining + 40, 250))
        return
      }
      const lineOffsetTop =
        line.getBoundingClientRect().top -
        container.getBoundingClientRect().top +
        container.scrollTop
      const lineHeight = line.offsetHeight
      container.scrollTo({
        top: Math.max(0, lineOffsetTop - container.clientHeight / 2 + lineHeight / 2),
        behavior: reduce ? 'auto' : 'smooth',
      })
    }

    revealActiveLine()
    return () => window.clearTimeout(timer)
  }, [active, autoScroll, lines])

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
    loading,
    error,
    containerRef,
    activeLineRef,
  }
}
