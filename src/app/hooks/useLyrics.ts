import { useEffect, useRef, useState } from 'react'
import type { ApiTrack as Track } from '../../../shared/types'
import { fetchLyrics, type LyricLine } from '../lib/lyrics'
import { usePlayerStore } from '../store/playerStore'

export function useLyrics(track: Track | null, autoScroll = true) {
  const [lines, setLines] = useState<LyricLine[]>([])
  const [hasTiming, setHasTiming] = useState(false)
  const [offset, setOffset] = useState(0)
  const [active, setActive] = useState(-1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)
  const activeLineRef = useRef<HTMLButtonElement>(null)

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
    setOffset(0)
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
    if (!hasTiming || !lines.length) return
    let frame = 0
    const tick = () => {
      const current = usePlayerStore.getState().currentTime + offset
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
  }, [lines, offset, hasTiming])

  useEffect(() => {
    if (!autoScroll || active < 0) return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    const container = containerRef.current
    const line = activeLineRef.current
    if (!container || !line) return
    const containerRect = container.getBoundingClientRect()
    const lineRect = line.getBoundingClientRect()
    const targetTop =
      container.scrollTop +
      (lineRect.top - containerRect.top) -
      container.clientHeight / 2 +
      lineRect.height / 2

    container.scrollTo({
      top: Math.max(0, targetTop),
      behavior: reduce ? 'auto' : 'smooth',
    })
  }, [active, autoScroll, lines])

  return { lines, hasTiming, offset, setOffset, active, loading, error, containerRef, activeLineRef }
}
