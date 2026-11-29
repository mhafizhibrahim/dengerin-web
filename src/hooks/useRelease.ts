import { useEffect, useState } from 'react'
import {
  APK_FILENAME,
  FALLBACK_RELEASE,
  GITHUB_API_TIMEOUT_MS,
  GITHUB_REPO,
  buildReleasesUrl,
  formatSizeLabel,
  isPlaceholderRepo,
  type ReleaseInfo,
} from '../config/release'

export type ReleaseState = {
  release: ReleaseInfo
  loading: boolean
}

type GithubAsset = {
  name: string
  size: number
  download_count?: number
  browser_download_url: string
}

type GithubReleaseResponse = {
  tag_name?: string
  assets?: GithubAsset[]
}

export function useRelease(): ReleaseState {
  const [state, setState] = useState<ReleaseState>(() => ({
    release: FALLBACK_RELEASE,
    loading: !isPlaceholderRepo(GITHUB_REPO),
  }))

  useEffect(() => {
    // Belum dikonfigurasi: pakai fallback tanpa menyentuh jaringan.
    if (isPlaceholderRepo(GITHUB_REPO)) return

    let cancelled = false
    const controller = new AbortController()
    const timeoutId = window.setTimeout(() => controller.abort(), GITHUB_API_TIMEOUT_MS)

    async function loadRelease() {
      try {
        const response = await fetch(buildReleasesUrl(GITHUB_REPO), {
          signal: controller.signal,
          headers: { Accept: 'application/vnd.github+json' },
        })
        if (!response.ok) return

        const data = (await response.json()) as GithubReleaseResponse
        const assets = data.assets ?? []
        const apk =
          assets.find((asset) => asset.name === APK_FILENAME) ??
          assets.find((asset) => asset.name.toLowerCase().endsWith('.apk'))

        if (!apk) return

        const checksumAsset =
          assets.find((asset) => asset.name === `${APK_FILENAME}.sha256`) ??
          assets.find((asset) => asset.name.toLowerCase().includes('sha256'))

        let sha256 = FALLBACK_RELEASE.sha256
        if (checksumAsset) {
          try {
            const checksumResponse = await fetch(checksumAsset.browser_download_url, {
              signal: controller.signal,
            })
            if (checksumResponse.ok) {
              const text = await checksumResponse.text()
              const match = text.trim().match(/^[a-fA-F0-9]{64}/)
              if (match) sha256 = match[0].toLowerCase()
            }
          } catch {
            // Checksum bersifat opsional; nilai dari config tetap dipakai.
          }
        }

        if (cancelled) return

        setState({
          release: {
            version: data.tag_name?.trim() || FALLBACK_RELEASE.version,
            sizeLabel: formatSizeLabel(apk.size),
            androidLabel: FALLBACK_RELEASE.androidLabel,
            apkUrl: apk.browser_download_url,
            sha256,
            downloadCount: apk.download_count,
            source: 'github',
          },
          loading: false,
        })
      } catch {
        if (!cancelled) setState((prev) => ({ ...prev, loading: false }))
      } finally {
        window.clearTimeout(timeoutId)
      }
    }

    void loadRelease()

    return () => {
      cancelled = true
      controller.abort()
      window.clearTimeout(timeoutId)
    }
  }, [])

  return state
}
