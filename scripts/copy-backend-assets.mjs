import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const distSource = path.join(root, 'dist')
const backendDir = path.join(root, 'src-tauri', 'resources', 'backend')
const distTarget = path.join(backendDir, 'dist')

if (!existsSync(path.join(distSource, 'index.html'))) {
  console.warn('[backend] dist belum ada; lewati salinan aset LAN')
  process.exit(0)
}

mkdirSync(backendDir, { recursive: true })
rmSync(distTarget, { recursive: true, force: true })
cpSync(distSource, distTarget, { recursive: true })
console.log(`[backend] aset LAN disalin ke ${path.relative(root, distTarget)}`)
