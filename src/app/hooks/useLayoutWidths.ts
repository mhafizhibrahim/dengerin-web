import { useCallback, useEffect, useRef, useState } from 'react'

export const LAYOUT_WIDTHS_KEY = 'soniv-layout-widths-v1'

export const SIDEBAR_WIDTH = {
  min: 220,
  max: 340,
  default: 240,
  compact: 72,
  collapseAt: 180,
} as const

export const RIGHT_WIDTH = {
  min: 280,
  max: 420,
  default: 300,
} as const

export type LayoutWidths = {
  sidebar: number
  right: number
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function normalizeWidth(value: unknown, min: number, max: number, fallback: number): number {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return fallback
  return clamp(Math.round(parsed), min, max)
}

function readWidths(): LayoutWidths {
  const fallback: LayoutWidths = {
    sidebar: SIDEBAR_WIDTH.default,
    right: RIGHT_WIDTH.default,
  }
  if (typeof window === 'undefined') return fallback
  try {
    const raw = window.localStorage.getItem(LAYOUT_WIDTHS_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<LayoutWidths>
    return {
      sidebar: normalizeWidth(parsed.sidebar, SIDEBAR_WIDTH.min, SIDEBAR_WIDTH.max, fallback.sidebar),
      right: normalizeWidth(parsed.right, RIGHT_WIDTH.min, RIGHT_WIDTH.max, fallback.right),
    }
  } catch {
    return fallback
  }
}

/**
 * Lebar panel kiri dan kanan yang dapat diatur. Nilai disimpan terpisah dari
 * store pemutar agar setiap gerakan pointer tidak memicu render seluruh state
 * pemutaran. Penulisan localStorage dijadwalkan singkat untuk meredam gerakan
 * pointer yang cepat, lalu diselesaikan saat komponen dilepas.
 */
export function useLayoutWidths() {
  const [widths, setWidths] = useState<LayoutWidths>(readWidths)
  const persistTimer = useRef(0)
  const latest = useRef(widths)

  useEffect(() => {
    latest.current = widths
  }, [widths])

  useEffect(() => () => {
    if (!persistTimer.current) return
    window.clearTimeout(persistTimer.current)
    try {
      window.localStorage.setItem(LAYOUT_WIDTHS_KEY, JSON.stringify(latest.current))
    } catch {
      // Penyimpanan penuh tidak boleh menghalangi pengaturan lebar.
    }
  }, [])

  const schedulePersist = useCallback((next: LayoutWidths) => {
    if (persistTimer.current) window.clearTimeout(persistTimer.current)
    persistTimer.current = window.setTimeout(() => {
      persistTimer.current = 0
      try {
        window.localStorage.setItem(LAYOUT_WIDTHS_KEY, JSON.stringify(next))
      } catch {
        // Penyimpanan penuh tidak boleh menghalangi pengaturan lebar.
      }
    }, 180)
  }, [])

  const update = useCallback((patch: Partial<LayoutWidths>) => {
    setWidths((previous) => {
      const next = { ...previous, ...patch }
      schedulePersist(next)
      return next
    })
  }, [schedulePersist])

  const setSidebarWidth = useCallback((value: number) => {
    update({
      sidebar: normalizeWidth(value, SIDEBAR_WIDTH.min, SIDEBAR_WIDTH.max, SIDEBAR_WIDTH.default),
    })
  }, [update])

  const setRightWidth = useCallback((value: number) => {
    update({
      right: normalizeWidth(value, RIGHT_WIDTH.min, RIGHT_WIDTH.max, RIGHT_WIDTH.default),
    })
  }, [update])

  const resetSidebar = useCallback(() => {
    setSidebarWidth(SIDEBAR_WIDTH.default)
  }, [setSidebarWidth])

  const resetRight = useCallback(() => {
    setRightWidth(RIGHT_WIDTH.default)
  }, [setRightWidth])

  return {
    sidebarWidth: widths.sidebar,
    rightWidth: widths.right,
    setSidebarWidth,
    setRightWidth,
    resetSidebar,
    resetRight,
  }
}
