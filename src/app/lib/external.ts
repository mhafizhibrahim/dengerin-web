import { invoke } from '@tauri-apps/api/core'
import { isDesktopApp } from './api'

/** Buka tautan GitHub di browser sistem, termasuk saat pemutar .exe aktif. */
export async function openExternalUrl(url: string): Promise<void> {
  if (!/^https?:\/\//i.test(url)) return

  if (isDesktopApp) {
    await invoke('open_external_url', { url })
    return
  }

  window.open(url, '_blank', 'noopener,noreferrer')
}
