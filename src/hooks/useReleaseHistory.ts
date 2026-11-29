import { useEffect, useState } from 'react'
import {
  APP_VERSION,
  CHANGELOG,
  GITHUB_API_TIMEOUT_MS,
  GITHUB_REPO,
  buildReleasesListUrl,
  isPlaceholderRepo,
} from '../config/release'

export type ReleaseEntry = {
  version: string
  date?: string
  notes: string[]
  url?: string
}

type GithubRelease = {
  tag_name?: string
  published_at?: string
  body?: string
  html_url?: string
}

const fallbackHistory: ReleaseEntry[] = [
  { version: APP_VERSION, notes: [...CHANGELOG] },
]

function notesFromBody(body?: string): string[] {
  if (!body) return []
  return body
    .split('\n')
    .map((line) => line.trim().replace(/^[-*]\s+/, ''))
    .filter((line) => line.length > 2 && line.length < 220 && !line.startsWith('#'))
    .slice(0, 6)
}

function formatDate(value?: string): string | undefined {
  if (!value) return undefined
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return undefined
  return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
}

export function useReleaseHistory(): ReleaseEntry[] {
  const [entries, setEntries] = useState<ReleaseEntry[]>(fallbackHistory)

  useEffect(() => {
    if (isPlaceholderRepo(GITHUB_REPO)) return

    let cancelled = false
    const controller = new AbortController()
    const timeoutId = window.setTimeout(() => controller.abort(), GITHUB_API_TIMEOUT_MS)

    async function loadHistory() {
      try {
        const response = await fetch(buildReleasesListUrl(GITHUB_REPO), {
          signal: controller.signal,
          headers: { Accept: 'application/vnd.github+json' },
        })
        if (!response.ok) return

        const data = (await response.json()) as GithubRelease[]
        const mapped = data.slice(0, 5).map((item) => ({
          version: item.tag_name?.trim() || APP_VERSION,
          date: formatDate(item.published_at),
          notes: notesFromBody(item.body),
          url: item.html_url,
        }))

        if (!cancelled && mapped.length > 0) setEntries(mapped)
      } catch {
        // Riwayat dari config sudah tampil; tidak perlu mengganggu pengunjung.
      } finally {
        window.clearTimeout(timeoutId)
      }
    }

    void loadHistory()

    return () => {
      cancelled = true
      controller.abort()
      window.clearTimeout(timeoutId)
    }
  }, [])

  return entries
}
