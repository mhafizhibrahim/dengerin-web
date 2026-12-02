import { useEffect } from 'react'
import { listen } from '@tauri-apps/api/event'
import { isDesktopApp } from '../lib/api'
import {
  loadLyricsOverlaySettings,
  saveLyricsOverlaySettings,
  setLyricsOverlayClickthrough,
} from '../lib/lyricsOverlay'
import { openSettingsModal } from '../lib/modalEvents'
import { usePlayerStore, type PanelMode } from '../store/playerStore'

function isEditable(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null
  return Boolean(
    element
    && (element.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName)),
  )
}

function isBrowserChromeShortcut(event: KeyboardEvent): boolean {
  const key = event.key.toLowerCase()
  const control = event.ctrlKey || event.metaKey

  if (['F5', 'F11', 'F12'].includes(event.key)) return true
  if (event.altKey && ['ArrowLeft', 'ArrowRight'].includes(event.key)) return true
  if (!control) return false
  if (event.shiftKey) return ['c', 'i', 'j', 'n', 't'].includes(key)
  return ['l', 'n', 'p', 'r', 's', 't', 'u', 'w'].includes(key)
}

/**
 * Shortcut khusus desktop dan penguncian perilaku browser pada jendela .exe.
 * Shortcut pemutaran tetap dimiliki audioEngine agar web player tidak berubah.
 */
export function useDesktopShortcuts(): void {
  useEffect(() => {
    if (!isDesktopApp) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return

      const editable = isEditable(event.target)
      if (!editable && isBrowserChromeShortcut(event)) {
        event.preventDefault()
        event.stopPropagation()
        return
      }
      if (editable || document.querySelector('[data-overlay="true"]')) return

      const key = event.key.toLowerCase()
      const control = event.ctrlKey || event.metaKey
      if (!control || event.shiftKey || event.altKey) return

      if (key === ',') {
        event.preventDefault()
        event.stopPropagation()
        openSettingsModal('audio')
        return
      }

      const mode: PanelMode | null = key === '1' ? 'info' : key === '2' ? 'queue' : key === '3' ? 'connect' : null
      if (!mode) return
      event.preventDefault()
      event.stopPropagation()
      const state = usePlayerStore.getState()
      if (state.panelOpen && state.panelMode === mode) state.closePanel()
      else state.setPanel(mode)
    }

    const onContextMenu = (event: MouseEvent) => {
      if (event.shiftKey) return
      const target = event.target as HTMLElement | null
      if (isEditable(target)) return
      if (target?.closest('[data-overlay="true"], [data-soniv-context="true"]')) return
      event.preventDefault()
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('contextmenu', onContextMenu)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('contextmenu', onContextMenu)
    }
  }, [])

  useEffect(() => {
    if (!isDesktopApp) return
    let active = true
    let unlisten: (() => void) | undefined

    void listen<string>('soniv:global-shortcut', (event) => {
      if (!active) return
      const state = usePlayerStore.getState()
      if (event.payload === 'play-pause') {
        state.togglePlay()
      } else if (event.payload === 'next') {
        state.next()
      } else if (event.payload === 'previous') {
        state.previous()
      } else if (event.payload === 'toggle-lock') {
        const current = loadLyricsOverlaySettings()
        const locked = !current.locked
        saveLyricsOverlaySettings({ ...current, locked })
        void setLyricsOverlayClickthrough(locked).catch(() => {})
      }
    }).then((stop) => {
      unlisten = stop
    })

    return () => {
      active = false
      unlisten?.()
    }
  }, [])
}
