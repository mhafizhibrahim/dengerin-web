/**
 * Offset lirik disimpan per lagu dalam milidetik. Nilai dipakai bersama oleh
 * Fullscreen Player, RightPanel, dan Floating Lyrics Overlay supaya ketiganya
 * selalu sinkron. Batas aman ±5000 ms mencegah lirik melompat terlalu jauh.
 */

export const LYRIC_OFFSET_STORAGE_KEY = 'soniv:lyric-offset-v1'
export const LYRIC_OFFSET_LIMIT_MS = 5000
export const LYRIC_OFFSET_EVENT = 'soniv:lyric-offset:changed'

export type LyricOffsetChange = {
  trackId: string
  ms: number
}

let offsets: Record<string, number> | null = null

function loadOffsets(): Record<string, number> {
  if (offsets) return offsets
  offsets = {}
  if (typeof window === 'undefined') return offsets
  try {
    const raw = window.localStorage.getItem(LYRIC_OFFSET_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) as Record<string, unknown> : null
    if (parsed && typeof parsed === 'object') {
      for (const [trackId, value] of Object.entries(parsed)) {
        if (!trackId || typeof value !== 'number' || !Number.isFinite(value)) continue
        offsets[trackId] = clampOffset(value)
      }
    }
  } catch {
    // Penyimpanan rusak diabaikan; offset kembali ke nol.
  }
  return offsets
}

function persistOffsets(): void {
  if (typeof window === 'undefined' || !offsets) return
  try {
    window.localStorage.setItem(LYRIC_OFFSET_STORAGE_KEY, JSON.stringify(offsets))
  } catch {
    // Kuota penuh tidak boleh menghentikan pemutaran.
  }
}

export function clampOffset(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(-LYRIC_OFFSET_LIMIT_MS, Math.min(LYRIC_OFFSET_LIMIT_MS, Math.round(value)))
}

/** Offset dalam milidetik untuk satu lagu. */
export function readLyricOffset(trackId?: string | null): number {
  if (!trackId) return 0
  return loadOffsets()[trackId] ?? 0
}

/** Simpan offset milidetik dan beri tahu seluruh permukaan lirik. */
export function writeLyricOffset(trackId: string, value: number): number {
  if (!trackId) return 0
  const next = clampOffset(value)
  const store = loadOffsets()
  if (next === 0) delete store[trackId]
  else store[trackId] = next
  persistOffsets()
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<LyricOffsetChange>(LYRIC_OFFSET_EVENT, {
        detail: { trackId, ms: next },
      }),
    )
    // Jendela overlay memakai localStorage yang sama; event storage membantu
    // sinkronisasi bila WebView mengirimnya lintas jendela.
    try {
      window.localStorage.setItem(LYRIC_OFFSET_STORAGE_KEY, JSON.stringify(store))
    } catch {
      // Diabaikan.
    }
  }
  return next
}

export function onLyricOffsetChange(
  handler: (change: LyricOffsetChange) => void,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const onEvent = (event: Event) => {
    const detail = (event as CustomEvent<LyricOffsetChange>).detail
    if (detail) handler(detail)
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === LYRIC_OFFSET_STORAGE_KEY) offsets = null
  }
  window.addEventListener(LYRIC_OFFSET_EVENT, onEvent)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(LYRIC_OFFSET_EVENT, onEvent)
    window.removeEventListener('storage', onStorage)
  }
}
