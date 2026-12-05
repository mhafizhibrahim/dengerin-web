/**
 * Menandai dokumen saat tab/jendela tersembunyi agar animasi dekoratif
 * (mesh, marquee, equalizer) berhenti memakai CPU. Dipasang sekali saat boot.
 */
export function installVisibilityPause(): void {
  if (typeof document === 'undefined') return

  const apply = () => {
    document.documentElement.dataset.appHidden =
      document.visibilityState === 'hidden' ? 'true' : 'false'
  }

  apply()
  document.addEventListener('visibilitychange', apply)
}
