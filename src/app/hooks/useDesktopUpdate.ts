import { useEffect, useState } from 'react'
import {
  DESKTOP_FALLBACK_VERSION,
  DESKTOP_RELEASES_API_URL,
  DESKTOP_RELEASES_PAGE_URL,
  DESKTOP_UPDATE_TIMEOUT_MS,
} from '../../config/desktopRelease'
import { isDesktopApp } from '../lib/api'

export type DesktopUpdateStatus = 'idle' | 'checking' | 'available' | 'current' | 'error'

export type DesktopUpdateState = {
  status: DesktopUpdateStatus
  currentVersion: string
  latestVersion: string
  url: string
}

const INITIAL_STATE: DesktopUpdateState = {
  status: 'idle',
  currentVersion: DESKTOP_FALLBACK_VERSION,
  latestVersion: '',
  url: DESKTOP_RELEASES_PAGE_URL,
}

let snapshot: DesktopUpdateState = INITIAL_STATE
let checkStarted = false
const listeners = new Set<(state: DesktopUpdateState) => void>()

function publish(next: DesktopUpdateState): void {
  snapshot = next
  for (const listener of listeners) listener(next)
}

function versionParts(value: string): number[] {
  return value
    .replace(/^v/i, '')
    .split(/[.+-]/)
    .map((part) => Number.parseInt(part, 10))
    .map((part) => (Number.isFinite(part) ? part : 0))
}

function isNewer(latest: string, current: string): boolean {
  const left = versionParts(latest)
  const right = versionParts(current)
  const length = Math.max(left.length, right.length)
  for (let index = 0; index < length; index += 1) {
    const a = left[index] ?? 0
    const b = right[index] ?? 0
    if (a !== b) return a > b
  }
  return false
}

async function readCurrentVersion(): Promise<string> {
  try {
    const { getVersion } = await import('@tauri-apps/api/app')
    const version = await getVersion()
    return version || DESKTOP_FALLBACK_VERSION
  } catch {
    return DESKTOP_FALLBACK_VERSION
  }
}

/** Satu pemeriksaan per proses desktop; semua komponen berbagi snapshot yang sama. */
function runCheck(): void {
  if (checkStarted || !isDesktopApp) return
  checkStarted = true
  publish({ ...snapshot, status: 'checking' })

  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), DESKTOP_UPDATE_TIMEOUT_MS)

  void (async () => {
    const currentVersion = await readCurrentVersion()
    const response = await fetch(DESKTOP_RELEASES_API_URL, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    })
    if (!response.ok) throw new Error(`GitHub ${response.status}`)
    const data = (await response.json()) as { tag_name?: string; html_url?: string }
    const latestVersion = (data.tag_name ?? '').replace(/^v/i, '')
    publish({
      status: latestVersion && isNewer(latestVersion, currentVersion) ? 'available' : 'current',
      currentVersion,
      latestVersion,
      url: data.html_url || DESKTOP_RELEASES_PAGE_URL,
    })
  })()
    .catch(() => {
      publish({ ...snapshot, status: 'error' })
    })
    .finally(() => window.clearTimeout(timeout))
}

/** Cek rilis desktop di GitHub; tidak pernah menyentuh konfigurasi rilis APK. */
export function useDesktopUpdate(): DesktopUpdateState {
  const [state, setState] = useState<DesktopUpdateState>(snapshot)

  useEffect(() => {
    if (!isDesktopApp) return
    listeners.add(setState)
    setState(snapshot)
    runCheck()
    return () => {
      listeners.delete(setState)
    }
  }, [])

  return state
}
