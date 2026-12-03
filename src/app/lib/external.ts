import { invoke } from '@tauri-apps/api/core'
import { isDesktopApp } from './api'

export class ExternalUrlError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ExternalUrlError'
  }
}

/**
 * Validasi URL tanpa mengubah encoding query. `new URL` menormalkan bentuk
 * tetapi tidak men-decode atau meng-encode ulang parameter yang sudah benar.
 */
export function normalizeExternalUrl(raw: string): string {
  const value = raw.trim()
  if (!value) throw new ExternalUrlError('Tautan kosong.')

  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    throw new ExternalUrlError('Tautan tidak valid.')
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new ExternalUrlError('Hanya tautan HTTP(S) yang dapat dibuka.')
  }
  if (parsed.username || parsed.password) {
    throw new ExternalUrlError('Tautan tidak boleh memuat kredensial.')
  }

  return parsed.toString()
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  if (typeof error === 'string' && error) return error
  return 'Penyebab tidak diketahui.'
}

/** Buka tautan di browser sistem, termasuk saat pemutar .exe aktif. */
export async function openExternalUrl(rawUrl: string): Promise<void> {
  const url = normalizeExternalUrl(rawUrl)

  if (isDesktopApp) {
    try {
      await invoke('open_external_url', { url })
    } catch (error) {
      throw new ExternalUrlError(`Browser tidak dapat dibuka: ${errorMessage(error)}`)
    }
    return
  }

  // Web: buka tab baru tanpa membocorkan opener. `noopener` membuat nilai balik
  // window.open selalu null, jadi null tidak dipakai sebagai penanda blokir.
  const popup = window.open(url, '_blank')
  if (!popup) throw new ExternalUrlError('Browser memblokir tautan. Izinkan popup lalu coba lagi.')
  popup.opener = null
}
