import { useEffect, useState } from 'react'
import type { LyricMotion } from '../../../shared/types'
import { usePlayerStore } from '../store/playerStore'

const REDUCE_QUERY = '(prefers-reduced-motion: reduce)'

/** True saat sistem meminta gerak minimal; dipakai juga oleh driver progres. */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia?.(REDUCE_QUERY).matches ?? false
}

/**
 * Mode gerak lirik efektif. Preferensi pengguna otomatis turun ke `calm`
 * saat reduced-motion aktif, tanpa menimpa pilihan yang tersimpan.
 */
export function useLyricMotion(): LyricMotion {
  const preferred = usePlayerStore((state) => state.lyricMotion)
  const [reduce, setReduce] = useState(prefersReducedMotion)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const query = window.matchMedia?.(REDUCE_QUERY)
    if (!query) return
    const onChange = (event: MediaQueryListEvent) => setReduce(event.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  return reduce ? 'calm' : preferred
}

/**
 * Kelas bersama untuk semua permukaan lirik. Satu set kelas berarti
 * koreografi Aurora Sweep/Focus Rise/Calm identik di panel, layar penuh,
 * dan Floating Lyrics. Animasi hanya menyentuh transform, opacity, dan
 * custom property `--lyric-progress`.
 */
export function lyricLineClass(motion: LyricMotion, active: boolean, past: boolean): string {
  return `soniv-lyric-line soniv-lyric-${motion}${active ? ' is-active' : ''}${past ? ' is-past' : ''}`
}
