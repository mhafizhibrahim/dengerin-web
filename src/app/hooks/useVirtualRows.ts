import { useCallback, useEffect, useRef, useState } from 'react'

export interface VirtualRange {
  start: number
  end: number
}

/**
 * Windowing presisi untuk daftar baris dengan tinggi tetap. Container yang
 * diukur adalah induk `.dengerin-scroll` tempat halaman /app digulir, sehingga
 * hanya baris di dalam viewport ditambah overscan yang pernah dirender.
 */
export function useVirtualRows(count: number, rowHeight: number, overscan = 10) {
  const anchorRef = useRef<HTMLDivElement | null>(null)
  const frame = useRef(0)
  const [range, setRange] = useState<VirtualRange>({ start: 0, end: Math.min(count, overscan * 2 + 12) })

  const measure = useCallback(() => {
    const node = anchorRef.current
    if (!node) return
    const scroller = node.closest('.dengerin-scroll') as HTMLElement | null
    const nodeTop = node.getBoundingClientRect().top
    const scrollTop = scroller ? scroller.scrollTop : window.scrollY
    const viewportHeight = scroller ? scroller.clientHeight : window.innerHeight
    const top = scroller ? nodeTop - scroller.getBoundingClientRect().top + scrollTop : nodeTop + scrollTop
    const first = Math.max(0, Math.floor((scrollTop - top) / rowHeight))
    const visible = Math.ceil(viewportHeight / rowHeight)
    const start = Math.max(0, first - overscan)
    const end = Math.min(count, Math.max(0, first + visible + overscan))
    setRange((previous) => (previous.start === start && previous.end === end ? previous : { start, end }))
  }, [count, overscan, rowHeight])

  useEffect(() => {
    const node = anchorRef.current
    if (!node) return
    const scroller = node.closest('.dengerin-scroll') as HTMLElement | null

    const schedule = () => {
      if (frame.current) return
      frame.current = requestAnimationFrame(() => {
        frame.current = 0
        measure()
      })
    }

    measure()
    scroller?.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule)
    observer?.observe(node)
    if (scroller) observer?.observe(scroller)

    return () => {
      if (frame.current) cancelAnimationFrame(frame.current)
      frame.current = 0
      scroller?.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      observer?.disconnect()
    }
  }, [measure])

  return { anchorRef, range }
}
