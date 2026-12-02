import { useEffect } from 'react'
import { fetchOfflineState, isDesktopApp } from '../lib/api'
import { usePlayerStore } from '../store/playerStore'

/**
 * Menyelaraskan penanda `offlineReady` di seluruh koleksi dengan cache nyata.
 * Dipanggil saat aplikasi hidup, saat jaringan berubah, dan berkala agar lagu
 * yang baru diunduh langsung diputar dari berkas lokal.
 */
export function useOfflineLibrary(): void {
  const markOfflineTracks = usePlayerStore((state) => state.markOfflineTracks)

  useEffect(() => {
    if (!isDesktopApp) return
    let disposed = false
    const sync = () => {
      fetchOfflineState()
        .then((state) => {
          if (!disposed) markOfflineTracks(state.entries.map((entry) => entry.id))
        })
        .catch(() => undefined)
    }
    sync()
    const timer = window.setInterval(sync, 15_000)
    window.addEventListener('online', sync)
    window.addEventListener('offline', sync)
    return () => {
      disposed = true
      window.clearInterval(timer)
      window.removeEventListener('online', sync)
      window.removeEventListener('offline', sync)
    }
  }, [markOfflineTracks])
}
