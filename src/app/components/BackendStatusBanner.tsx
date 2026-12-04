import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { BACKEND_UNREACHABLE_EVENT, fetchBackendHealth, isDesktopApp } from '../lib/api'
import {
  getBackendStatus,
  onBackendStatus,
  openBackendLog,
  restartBackend,
  type BackendStatus,
} from '../lib/desktop'
import { SPRING_SMOOTH } from '../lib/motion'
import { CloseIcon, InfoIcon } from './AppIcons'

const MAX_STARTUP_ATTEMPTS = 20
const STARTUP_INTERVAL_MS = 350
const HEALTH_INTERVAL_MS = 45_000

/** Muncul hanya bila backend lokal sedang bermasalah pada executable desktop. */
export default function BackendStatusBanner() {
  const [status, setStatus] = useState<BackendStatus | null>(null)
  const [dismissed, setDismissed] = useState(false)
  const [restarting, setRestarting] = useState(false)

  useEffect(() => {
    if (!isDesktopApp) return
    let active = true
    let attempts = 0
    let timer = 0

    const apply = (next: BackendStatus) => {
      if (!active) return
      setStatus(next)
      if (next.status !== 'error') setDismissed(false)
    }

    const clearTimer = () => window.clearTimeout(timer)

    const schedule = (delay: number) => {
      clearTimer()
      if (!active || document.visibilityState === 'hidden') return
      timer = window.setTimeout(() => { void check() }, delay)
    }

    async function check(): Promise<void> {
      if (!active || document.visibilityState === 'hidden') return

      let local: BackendStatus | null = null
      try {
        local = await getBackendStatus()
      } catch {
        local = null
      }
      if (!active) return

      if (local?.status === 'starting') {
        apply(local)
        attempts += 1
        if (attempts < MAX_STARTUP_ATTEMPTS) {
          schedule(STARTUP_INTERVAL_MS)
          return
        }
      }

      try {
        await fetchBackendHealth()
        if (!active) return
        attempts = 0
        apply({
          status: 'ready',
          message: local?.message || 'Backend lokal aktif dan versinya cocok.',
        })
      } catch (error) {
        if (!active) return
        apply(
          local?.status === 'error'
            ? local
            : {
                status: 'error',
                message: error instanceof Error
                  ? error.message
                  : 'Backend lokal tidak merespons.',
              },
        )
      }
      schedule(HEALTH_INTERVAL_MS)
    }

    void check()

    const onVisibility = () => {
      if (document.visibilityState === 'visible') void check()
      else clearTimer()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      active = false
      clearTimer()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  useEffect(() => {
    if (!isDesktopApp) return
    let active = true
    let unlisten: (() => void) | undefined

    void onBackendStatus((next) => {
      if (!active) return
      setStatus(next)
      if (next.status !== 'error') setDismissed(false)
    })
      .then((fn) => {
        if (active) unlisten = fn
        else fn()
      })
      .catch(() => undefined)

    return () => {
      active = false
      unlisten?.()
    }
  }, [])

  useEffect(() => {
    if (!isDesktopApp) return
    const onUnreachable = (event: Event) => {
      const detail = (event as CustomEvent<{ message?: string }>).detail
      setStatus({
        status: 'error',
        message: detail?.message || 'Backend lokal tidak merespons.',
      })
    }
    window.addEventListener(BACKEND_UNREACHABLE_EVENT, onUnreachable)
    return () => window.removeEventListener(BACKEND_UNREACHABLE_EVENT, onUnreachable)
  }, [])

  const restart = useCallback(async () => {
    setRestarting(true)
    try {
      const next = await restartBackend()
      setStatus(next)
      if (next.status !== 'error') setDismissed(false)
    } catch (error) {
      setStatus({
        status: 'error',
        message: error instanceof Error ? error.message : 'Backend gagal dimulai ulang.',
      })
    } finally {
      setRestarting(false)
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
            disabled={restarting}
            onClick={() => void restart()}
            className="shrink-0 rounded-full bg-white/10 px-3 py-1 font-bold text-white transition-colors duration-200 hover:bg-white/20 disabled:opacity-50"
          >
            {restarting ? 'Memulai…' : 'Muat Ulang Backend'}
          </button>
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
            <CloseIcon className="kinetic-icon kinetic-close h-4 w-4" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
