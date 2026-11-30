/**
 * Satu-satunya tempat untuk mengisi metadata rilis.
 * Ganti GITHUB_REPO dan FALLBACK_SHA256 di sini, lalu seluruh halaman ikut berubah.
 */

export type ReleaseInfo = {
  version: string
  sizeLabel: string
  androidLabel: string
  apkUrl: string
  sha256: string
  downloadCount?: number
  source: 'github' | 'fallback'
}

/** Satu-satunya repo rilis APK yang dipakai web dan desktop. */
export const GITHUB_REPO = 'mhafizhibrahim/dengerin'

export const APP_VERSION = 'v1.3.0'
export const APK_FILENAME = 'Dengerin-v1.3.0.apk'
export const LATEST_RELEASE_APK_URL = `https://github.com/${GITHUB_REPO}/releases/latest`
export const APK_SIZE_MB = 24.5
export const MIN_ANDROID = 'Android 8.0+'
export const MIN_SDK = 26
export const GITHUB_API_TIMEOUT_MS = 6000

/** Nilai asli dari RELEASE_NOTES_v1.3.0.md di proyek Android. */
export const FALLBACK_SHA256 =
  'E4C919F8798E61E31B1F5BB3913B1D51948E0830ECCB14C803B309963FE9763B'

export const FALLBACK_RELEASE: ReleaseInfo = {
  version: APP_VERSION,
  sizeLabel: `${APK_SIZE_MB.toString().replace('.', ',')} MB`,
  androidLabel: MIN_ANDROID,
  apkUrl: LATEST_RELEASE_APK_URL,
  sha256: FALLBACK_SHA256,
  source: 'fallback',
}

export const CHANGELOG: readonly string[] = [
  'Prefetch 0 MB: lagu berikutnya tidak diunduh lebih awal di antrean.',
  'Lirik sinkron lebih halus, hingga 60/90 FPS.',
  'Kontrol MediaSession di layar kunci dan notifikasi Android.',
  'Pencarian Top Result dengan profil artis lebih akurat.',
  'Sinkronisasi playlist lintas perangkat yang hemat baterai.',
]

export const RELEASES_PAGE_URL = isPlaceholderRepo(GITHUB_REPO)
  ? 'https://github.com'
  : `https://github.com/${GITHUB_REPO}/releases`

export const ISSUES_URL = isPlaceholderRepo(GITHUB_REPO)
  ? 'https://github.com'
  : `https://github.com/${GITHUB_REPO}/issues`

/**
 * Satu-satunya normalisasi URL APK. Nilai kosong, "#", "/", path lokal
 * `/downloads/...`, dan URL non-HTTPS selalu diganti halaman rilis terbaru.
 */
export function resolveApkUrl(url: string = FALLBACK_RELEASE.apkUrl): string {
  const target = url.trim()
  if (!target || target === '#' || target === '/' || /\/downloads\//i.test(target)) {
    return LATEST_RELEASE_APK_URL
  }
  if (/^https:\/\//i.test(target)) return target
  if (typeof window === 'undefined') return LATEST_RELEASE_APK_URL

  const resolved = new URL(target, window.location.origin).toString()
  if (resolved === `${window.location.origin}/` || /\/downloads\//i.test(resolved)) {
    return LATEST_RELEASE_APK_URL
  }
  return resolved.startsWith('https://') ? resolved : LATEST_RELEASE_APK_URL
}

export function isPlaceholderRepo(repo: string): boolean {
  const value = repo.trim().toLowerCase()
  return value === '' || value === 'owner/repo' || !value.includes('/')
}

export function buildReleasesUrl(repo: string): string {
  return `https://api.github.com/repos/${repo.trim()}/releases/latest`
}

export function buildReleasesListUrl(repo: string): string {
  return `https://api.github.com/repos/${repo.trim()}/releases?per_page=5`
}

export function formatSizeLabel(bytes?: number): string {
  if (!bytes || bytes <= 0) return FALLBACK_RELEASE.sizeLabel
  const megabytes = bytes / (1024 * 1024)
  return `${megabytes.toFixed(1).replace('.', ',')} MB`
}
