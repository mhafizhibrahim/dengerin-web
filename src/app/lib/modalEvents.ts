export type SettingsModalTab = 'audio' | 'equalizer' | 'timer' | 'appearance' | 'lyrics' | 'collection' | 'account' | 'about'
export type ProfileAccountTab = 'profile' | 'account' | 'settings' | 'about' | 'developer'

const OPEN_DOWNLOAD_EVENT = 'soniv:open-download-apk-modal'
const OPEN_SETTINGS_EVENT = 'soniv:open-settings-modal'
const OPEN_QUICK_SEARCH_EVENT = 'soniv:open-quick-search'
const OPEN_SHORTCUT_GUIDE_EVENT = 'soniv:open-shortcut-guide'
const OPEN_STATS_EVENT = 'soniv:open-stats'
const OPEN_AUTH_EVENT = 'soniv:open-auth-modal'
const OPEN_DEV_PANEL_EVENT = 'soniv:open-dev-panel'
const OPEN_WRAPPED_EVENT = 'soniv:open-wrapped-modal'
const OPEN_PROFILE_ACCOUNT_EVENT = 'soniv:open-profile-account-modal'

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

export function openAuthModal(): void {
  window.dispatchEvent(new Event(OPEN_AUTH_EVENT))
}

export function openDeveloperPanel(): void {
  window.dispatchEvent(new Event(OPEN_DEV_PANEL_EVENT))
}

export function openWrappedModal(year?: number): void {
  window.dispatchEvent(new CustomEvent<number | undefined>(OPEN_WRAPPED_EVENT, { detail: year }))
}

export function openProfileAccountModal(tab: ProfileAccountTab = 'profile'): void {
  window.dispatchEvent(new CustomEvent<ProfileAccountTab>(OPEN_PROFILE_ACCOUNT_EVENT, { detail: tab }))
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

export function onOpenAuthModal(handler: () => void): () => void {
  return onEvent(OPEN_AUTH_EVENT, handler)
}

export function onOpenDeveloperPanel(handler: () => void): () => void {
  return onEvent(OPEN_DEV_PANEL_EVENT, handler)
}

export function onOpenWrappedModal(handler: (year?: number) => void): () => void {
  const listener = (event: Event) => {
    handler((event as CustomEvent<number | undefined>).detail)
  }
  window.addEventListener(OPEN_WRAPPED_EVENT, listener)
  return () => window.removeEventListener(OPEN_WRAPPED_EVENT, listener)
}

export function onOpenSettingsModal(handler: (tab: SettingsModalTab) => void): () => void {
  const listener = (event: Event) => {
    handler((event as CustomEvent<SettingsModalTab>).detail ?? 'audio')
  }
  window.addEventListener(OPEN_SETTINGS_EVENT, listener)
  return () => window.removeEventListener(OPEN_SETTINGS_EVENT, listener)
}

export function onOpenProfileAccountModal(handler: (tab: ProfileAccountTab) => void): () => void {
  const listener = (event: Event) => {
    handler((event as CustomEvent<ProfileAccountTab>).detail ?? 'profile')
  }
  window.addEventListener(OPEN_PROFILE_ACCOUNT_EVENT, listener)
  return () => window.removeEventListener(OPEN_PROFILE_ACCOUNT_EVENT, listener)
}