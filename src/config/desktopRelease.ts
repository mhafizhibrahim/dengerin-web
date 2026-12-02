/**
 * Repo pembaruan desktop terpisah dari repo APK Android.
 * Ganti nilai ini setelah repo GitHub desktop di-rename.
 */
export const DESKTOP_GITHUB_REPO = 'mhafizhibrahim/dengerin-web'
export const DESKTOP_RELEASES_PAGE_URL = `https://github.com/${DESKTOP_GITHUB_REPO}/releases/latest`
export const DESKTOP_RELEASES_API_URL = `https://api.github.com/repos/${DESKTOP_GITHUB_REPO}/releases/latest`
export const DESKTOP_UPDATE_TIMEOUT_MS = 6000

/** Fallback bila `getVersion()` tidak tersedia saat pengecekan awal. */
export const DESKTOP_FALLBACK_VERSION = '1.0.0'
