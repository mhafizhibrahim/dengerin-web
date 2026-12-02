export type SettingsModalTab = 'audio' | 'equalizer' | 'timer' | 'lyrics' | 'collection' | 'about'

const OPEN_DOWNLOAD_EVENT = 'soniv:open-download-apk-modal'
const OPEN_SETTINGS_EVENT = 'soniv:open-settings-modal'

export function openDownloadApkModal(): void {
  window.dispatchEvent(new Event(OPEN_DOWNLOAD_EVENT))
}

export function openSettingsModal(tab: SettingsModalTab = 'audio'): void {
  window.dispatchEvent(new CustomEvent<SettingsModalTab>(OPEN_SETTINGS_EVENT, { detail: tab }))
}

export function onOpenDownloadApkModal(handler: () => void): () => void {
  window.addEventListener(OPEN_DOWNLOAD_EVENT, handler)
  return () => window.removeEventListener(OPEN_DOWNLOAD_EVENT, handler)
}

export function onOpenSettingsModal(handler: (tab: SettingsModalTab) => void): () => void {
  const listener = (event: Event) => {
    handler((event as CustomEvent<SettingsModalTab>).detail ?? 'audio')
  }
  window.addEventListener(OPEN_SETTINGS_EVENT, listener)
  return () => window.removeEventListener(OPEN_SETTINGS_EVENT, listener)
}
