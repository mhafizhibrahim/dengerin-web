export type SettingsModalTab = 'audio' | 'equalizer' | 'timer' | 'appearance' | 'lyrics' | 'collection' | 'about'

const OPEN_DOWNLOAD_EVENT = 'soniv:open-download-apk-modal'
const OPEN_SETTINGS_EVENT = 'soniv:open-settings-modal'
const OPEN_QUICK_SEARCH_EVENT = 'soniv:open-quick-search'
const OPEN_SHORTCUT_GUIDE_EVENT = 'soniv:open-shortcut-guide'
const OPEN_STATS_EVENT = 'soniv:open-stats'

export function openDownloadApkModal(): void {
  window.dispatchEvent(new Event(OPEN_DOWNLOAD_EVENT))
}

export function openSettingsModal(tab: SettingsModalTab = 'audio'): void {
  window.dispatchEvent(new CustomEvent<SettingsModalTab>(OPEN_SETTINGS_EVENT, { detail: tab }))
}

export function openQuickSearch(): void {
  window.dispatchEvent(new Event(OPEN_QUICK_SEARCH_EVENT))
}

export function openShortcutGuide(): void {
  window.dispatchEvent(new Event(OPEN_SHORTCUT_GUIDE_EVENT))
}

export function openStats(): void {
  window.dispatchEvent(new Event(OPEN_STATS_EVENT))
}

function onEvent(name: string, handler: () => void): () => void {
  window.addEventListener(name, handler)
  return () => window.removeEventListener(name, handler)
}

export function onOpenDownloadApkModal(handler: () => void): () => void {
  return onEvent(OPEN_DOWNLOAD_EVENT, handler)
}

export function onOpenQuickSearch(handler: () => void): () => void {
  return onEvent(OPEN_QUICK_SEARCH_EVENT, handler)
}

export function onOpenShortcutGuide(handler: () => void): () => void {
  return onEvent(OPEN_SHORTCUT_GUIDE_EVENT, handler)
}

export function onOpenStats(handler: () => void): () => void {
  return onEvent(OPEN_STATS_EVENT, handler)
}

export function onOpenSettingsModal(handler: (tab: SettingsModalTab) => void): () => void {
  const listener = (event: Event) => {
    handler((event as CustomEvent<SettingsModalTab>).detail ?? 'audio')
  }
  window.addEventListener(OPEN_SETTINGS_EVENT, listener)
  return () => window.removeEventListener(OPEN_SETTINGS_EVENT, listener)
}
