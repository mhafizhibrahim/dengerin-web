import { useEffect, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { motion } from 'framer-motion'
import DengerinLogo from '../../components/DengerinLogo'
import { isDesktopApp } from '../lib/api'
import { SPRING_SNAPPY } from '../lib/motion'
import { CloseIcon, MaximizeIcon, MinimizeIcon, RestoreIcon } from './AppIcons'

type WindowApi = typeof import('@tauri-apps/api/window')

function loadWindowApi(): Promise<WindowApi> {
  return import('@tauri-apps/api/window')
}

const controlClass =
  'relative flex h-7 w-8 items-center justify-center rounded-md text-white/70 transition-colors duration-200 hover:bg-white/[0.08] hover:text-white'

export default function DesktopTitleBar() {
  const [maximized, setMaximized] = useState(false)

  useEffect(() => {
    if (!isDesktopApp) return
    let active = true
    let unlisten: (() => void) | undefined

    void loadWindowApi()
      .then(async ({ getCurrentWindow }) => {
        const window = getCurrentWindow()
        const initial = await window.isMaximized()
        if (!active) return
        setMaximized(initial)
        unlisten = await window.onResized(async () => {
          const value = await window.isMaximized()
          if (active) setMaximized(value)
        })
        if (!active) {
          unlisten()
          unlisten = undefined
        }
      })
      .catch(() => {})

    return () => {
      active = false
      unlisten?.()
    }
  }, [])

  if (!isDesktopApp) return null

  const minimize = async () => {
    const { getCurrentWindow } = await loadWindowApi()
    await getCurrentWindow().minimize()
  }

  const toggleMaximize = async () => {
    const { getCurrentWindow } = await loadWindowApi()
    const window = getCurrentWindow()
    await window.toggleMaximize()
    setMaximized(await window.isMaximized())
  }

  const hideToTray = async () => {
    const { getCurrentWindow } = await loadWindowApi()
    await getCurrentWindow().hide()
  }

  const stopDrag = (event: ReactPointerEvent) => event.stopPropagation()

  return (
    <header
      data-tauri-drag-region
      className="flex h-8 shrink-0 select-none items-center justify-between bg-[#0B0B0B] px-3"
    >
      <div className="flex items-center gap-2 text-white/80" data-tauri-drag-region="false">
        <DengerinLogo size={15} className="text-accent" />
        <span className="text-[11px] font-semibold tracking-[0.02em]">Dengerin</span>
      </div>

      <div className="flex items-center gap-0.5" data-tauri-drag-region="false">
        <motion.button
          type="button"
          aria-label="Perkecil jendela"
          onClick={() => void minimize()}
          onPointerDown={stopDrag}
          data-tauri-drag-region="false"
          className={controlClass}
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.94 }}
          transition={SPRING_SNAPPY}
        >
          <MinimizeIcon className="h-3.5 w-3.5" />
        </motion.button>

        <motion.button
          type="button"
          aria-label={maximized ? 'Pulihkan jendela' : 'Perbesar jendela'}
          onClick={() => void toggleMaximize()}
          onPointerDown={stopDrag}
          data-tauri-drag-region="false"
          className={controlClass}
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.94 }}
          transition={SPRING_SNAPPY}
        >
          {maximized ? <RestoreIcon className="h-3.5 w-3.5" /> : <MaximizeIcon className="h-3.5 w-3.5" />}
        </motion.button>

        <motion.button
          type="button"
          aria-label="Sembunyikan ke tray"
          onClick={() => void hideToTray()}
          onPointerDown={stopDrag}
          data-tauri-drag-region="false"
          className={`${controlClass} group hover:text-[#FF9A9A]`}
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.94 }}
          transition={SPRING_SNAPPY}
        >
          <span className="absolute inset-0 rounded-md bg-[#E8115B]/0 opacity-0 transition-opacity duration-200 group-hover:bg-[#E8115B]/20 group-hover:opacity-100" />
          <CloseIcon className="relative h-3.5 w-3.5" />
        </motion.button>
      </div>
    </header>
  )
}
