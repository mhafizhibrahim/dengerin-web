/**
 * Hanya kunci cache/flag UI yang aman dibuang. Data pengguna seperti playlist,
 * lagu disukai, riwayat putar, dan aktivitas Firestore tidak pernah disentuh.
 */
export const SAFE_UI_CACHE_KEYS = [
  'soniv-layout-widths-v1',
  'soniv-artwork-colors-v2',
  'soniv-wrapped-banner-dismissed',
  'soniv-onboarding-v1',
  'dengerin-browse-categories-v2',
  'dengerin-recent-searches',
] as const

export function clearSafeUiCache(): string[] {
  const removed: string[] = []
  if (typeof window === 'undefined') return removed
  for (const key of SAFE_UI_CACHE_KEYS) {
    try {
      if (window.localStorage.getItem(key) !== null) {
        window.localStorage.removeItem(key)
        removed.push(key)
      }
    } catch {
      // Penyimpanan bisa ditolak; tombol pemulihan tetap boleh memuat ulang.
    }
  }
  return removed
}
