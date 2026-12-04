import { invoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'

export type BackendStatusValue = 'starting' | 'ready' | 'error'

export interface BackendStatus {
  status: BackendStatusValue
  message: string
}

/** Status backend lokal dari sisi Rust, bukan dari server itu sendiri. */
export function getBackendStatus(): Promise<BackendStatus> {
  return invoke<BackendStatus>('get_backend_status')
}

/**
 * Minta Rust menghentikan sidecar lama, menyalakan ulang dengan konfigurasi
 * yang sama, lalu menunggu /health siap sebelum menjawab.
 */
export function restartBackend(): Promise<BackendStatus> {
  return invoke<BackendStatus>('restart_backend')
}

/** Pantau status watchdog backend dari Rust. */
export function onBackendStatus(handler: (status: BackendStatus) => void): Promise<UnlistenFn> {
  return listen<BackendStatus>('soniv:backend-status', (event) => handler(event.payload))
}

/** Buka `%APPDATA%/soniv/backend.log` di aplikasi bawaan sistem. */
export function openBackendLog(): Promise<void> {
  return invoke('open_backend_log')
}

/** Matikan backend dengan bersih sebelum menutup jendela desktop. */
export function quitApp(): Promise<void> {
  return invoke('quit_app')
}

/** Dialog folder musik bawaan sistem; null bila pengguna membatalkan. */
export function pickMusicFolder(): Promise<string | null> {
  return invoke<string | null>('pick_music_folder')
}
