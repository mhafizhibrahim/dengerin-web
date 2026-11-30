import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { isDesktopApp } from '../lib/api'
import { getBackendStatus, openBackendLog, type BackendStatus } from '../lib/desktop'
import { SPRING_SMOOTH } from '../lib/motion'
import { CloseIcon, InfoIcon } from './AppIcons'

const MAX_ATTEMPTS = 20
const INTERVAL_MS = 350

/** Muncul hanya bila backend lokal sedang bermasalah pada executable desktop. */
export default function BackendStatusBanner() {
  const [status, setStatus] = useState<BackendStatus | null>(null)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    if (!isDesktopApp) return
    let active = true
    let attempts = 0
    let timer = 0

    const check = async () => {
      try {
        const next = await getBackendStatus()
        if (!active) return
        setStatus(next)
        if (next.status !== 'starting' || ++attempts >= MAX_ATTEMPTS) return
      } catch {
        if (!active) return
        setStatus({ status: 'error', message: 'Status backend tidak dapat dibaca dari aplikasi.' })
        return
      }
      timer = window.setTimeout(() => void check(), INTERVAL_MS)
    }

    void check()
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [])

  const error = isDesktopApp && !dismissed && status?.status === 'error' ? status : null

  return (
    <AnimatePresence initial={false}>
      {error && (
        <motion.div
          key="backend-status"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={SPRING_SMOOTH}
          className="mx-2 mt-1 flex shrink-0 items-center gap-3 rounded-lg bg-[#3A2020] px-3 py-2 text-xs text-[#FFD9D9]"
        >
          <InfoIcon className="h-4 w-4 shrink-0" />
          <p className="min-w-0 flex-1">
            <span className="font-bold">Backend lokal tidak siap.</span> {error.message}
          </p>
          <button
            type="button"
            onClick={() => void openBackendLog()}
            className="shrink-0 rounded-full bg-white/10 px-3 py-1 font-bold text-white transition-colors duration-200 hover:bg-white/20"
          >
            Buka Log
          </button>
          <button
            type="button"
            aria-label="Tutup pemberitahuan"
            onClick={() => setDismissed(true)}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white/70 transition-colors duration-200 hover:bg-white/10 hover:text-white"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
