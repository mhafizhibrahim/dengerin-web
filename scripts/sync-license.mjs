import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const source = path.join(root, 'THIRD_PARTY_LICENSES.txt')
const targetDir = path.join(root, 'src-tauri', 'resources')
const target = path.join(targetDir, 'THIRD_PARTY_LICENSES.txt')

if (!existsSync(source)) {
  throw new Error('[license] THIRD_PARTY_LICENSES.txt tidak ditemukan di root proyek')
}

mkdirSync(targetDir, { recursive: true })
copyFileSync(source, target)
console.log('[license] THIRD_PARTY_LICENSES.txt disalin ke src-tauri/resources/')
