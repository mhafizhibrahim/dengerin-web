import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'

let cachedRoot = ''

/**
 * Folder data milik pengguna. Desktop mengirim `SONIV_DATA_DIR` dari Rust agar
 * sama dengan lokasi `backend.log`, sedangkan mode pengembangan memakai
 * `%APPDATA%/soniv` (Windows) atau `~/.local/share/soniv`.
 */
export function dataDir(): string {
  if (cachedRoot) return cachedRoot
  const explicit = process.env.SONIV_DATA_DIR?.trim()
  if (explicit) {
    cachedRoot = path.resolve(explicit)
  } else if (process.platform === 'win32') {
    const appData = process.env.APPDATA?.trim() || path.join(homedir(), 'AppData', 'Roaming')
    cachedRoot = path.join(appData, 'soniv')
  } else if (process.platform === 'darwin') {
    cachedRoot = path.join(homedir(), 'Library', 'Application Support', 'soniv')
  } else {
    cachedRoot = path.join(process.env.XDG_DATA_HOME?.trim() || path.join(homedir(), '.local', 'share'), 'soniv')
  }
  return cachedRoot
}

/** Subfolder data yang dibuat otomatis saat pertama dibutuhkan. */
export function ensureDir(...segments: string[]): string {
  const target = path.join(dataDir(), ...segments)
  mkdirSync(target, { recursive: true })
  return target
}
