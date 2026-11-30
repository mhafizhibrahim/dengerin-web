import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const releaseDir = path.join(root, 'release')
const portableSource = path.join(root, 'src-tauri', 'target', 'release', 'dengerin-desktop.exe')
const nsisDir = path.join(root, 'src-tauri', 'target', 'release', 'bundle', 'nsis')
const backendSource = path.join(root, 'src-tauri', 'resources', 'backend', 'standalone.mjs')

function newestExecutable(directory) {
  if (!existsSync(directory)) return null

  return readdirSync(directory)
    .filter((name) => name.toLowerCase().endsWith('.exe'))
    .map((name) => {
      const source = path.join(directory, name)
      return { source, modified: statSync(source).mtimeMs }
    })
    .sort((a, b) => b.modified - a.modified)[0]?.source ?? null
}

mkdirSync(releaseDir, { recursive: true })
const copied = []

if (existsSync(portableSource)) {
  const target = path.join(releaseDir, 'Dengerin.exe')
  copyFileSync(portableSource, target)
  copied.push(path.relative(root, target))
} else {
  console.warn('[release] biner portable tidak ditemukan; lewati Dengerin.exe')
}

const installerSource = newestExecutable(nsisDir)
if (installerSource) {
  const target = path.join(releaseDir, 'Dengerin-setup.exe')
  copyFileSync(installerSource, target)
  copied.push(path.relative(root, target))
} else {
  console.warn('[release] installer NSIS tidak ditemukan; lewati salinan installer')
}

// Versi portabel memakai backend di sebelah executable, bukan resources NSIS.
if (existsSync(backendSource)) {
  const backendDir = path.join(releaseDir, 'resources', 'backend')
  const target = path.join(backendDir, 'standalone.mjs')
  mkdirSync(backendDir, { recursive: true })
  copyFileSync(backendSource, target)
  copied.push(path.relative(root, target))

  const distSource = path.join(path.dirname(backendSource), 'dist')
  if (existsSync(path.join(distSource, 'index.html'))) {
    const distTarget = path.join(backendDir, 'dist')
    rmSync(distTarget, { recursive: true, force: true })
    cpSync(distSource, distTarget, { recursive: true })
    copied.push(path.relative(root, distTarget))
  } else {
    console.warn('[release] aset LAN tidak ditemukan; lewati salinan dist')
  }
} else {
  console.warn('[release] bundel backend tidak ditemukan; lewati salinan backend')
}

console.log(
  copied.length
    ? `[release] disalin: ${copied.join(', ')}`
    : '[release] tidak ada artefak untuk disalin',
)
