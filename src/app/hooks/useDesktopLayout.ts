import { useEffect, useState } from 'react'

export type DesktopLayout = {
  compactSidebar: boolean
  overlayPanel: boolean
  compactControls: boolean
}

function measure(): DesktopLayout {
  if (typeof window === 'undefined') {
    return { compactSidebar: false, overlayPanel: false, compactControls: false }
  }
  return {
    compactSidebar: window.innerWidth < 940,
    overlayPanel: window.innerWidth < 1180,
    compactControls: window.innerWidth < 1280,
  }
}

/** Memetakan jendela desktop ke mode tampilan tanpa mengubah preferensi tersimpan. */
export function useDesktopLayout(): DesktopLayout {
  const [layout, setLayout] = useState<DesktopLayout>(measure)

  useEffect(() => {
    const onResize = () => {
      const next = measure()
      setLayout((previous) => (
        previous.compactSidebar === next.compactSidebar
        && previous.overlayPanel === next.overlayPanel
        && previous.compactControls === next.compactControls
          ? previous
          : next
      ))
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  return layout
}
