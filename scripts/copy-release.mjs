import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const releaseDir = path.join(root, 'release')
const portableSource = path.join(root, 'src-tauri', 'target', 'release', 'soniv-desktop.exe')
const nsisDir = path.join(root, 'src-tauri', 'target', 'release', 'bundle', 'nsis')
const backendSource = path.join(root, 'src-tauri', 'resources', 'backend', 'standalone.mjs')

const arch = process.arch === 'x64' ? 'x86_64' : process.arch
const sidecarName = process.platform === 'win32'
  ? `node-${arch}-pc-windows-msvc.exe`
  : process.platform === 'darwin'
    ? `node-${arch}-apple-darwin`
    : `node-${arch}-unknown-linux-gnu`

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

// Artefak paket lama dihapus agar hash yang tersisa selalu berasal dari build terbaru.
for (const stale of ['soniv-portable.zip', 'SHA256SUMS.txt', sidecarName]) {
  rmSync(path.join(releaseDir, stale), { force: true })
}

if (existsSync(portableSource)) {
  const target = path.join(releaseDir, 'soniv.exe')
  copyFileSync(portableSource, target)
  copied.push(path.relative(root, target))
} else {
  console.warn('[release] biner portable tidak ditemukan; lewati soniv.exe')
}

const installerSource = newestExecutable(nsisDir)
if (installerSource) {
  const target = path.join(releaseDir, 'soniv-setup.exe')
  copyFileSync(installerSource, target)
  copied.push(path.relative(root, target))
} else {
  console.warn('[release] installer NSIS tidak ditemukan; lewati salinan installer')
}

// Versi portabel memakai satu runtime Node (`node.exe`) dan backend di sebelah executable.
for (const source of [
  path.join(root, 'src-tauri', 'target', 'release', 'node.exe'),
  path.join(root, 'src-tauri', 'target', 'release', sidecarName),
  path.join(root, 'src-tauri', 'binaries', sidecarName),
]) {
  if (!existsSync(source)) continue
  const target = path.join(releaseDir, 'node.exe')
  copyFileSync(source, target)
  copied.push(path.relative(root, target))
  break
}

const licenseSource = path.join(root, 'THIRD_PARTY_LICENSES.txt')
if (existsSync(licenseSource)) {
  const target = path.join(releaseDir, 'THIRD_PARTY_LICENSES.txt')
  copyFileSync(licenseSource, target)
  copied.push(path.relative(root, target))
} else {
  console.warn('[release] THIRD_PARTY_LICENSES.txt tidak ditemukan; lewati salinan lisensi')
}

if (existsSync(backendSource)) {
  const backendDir = path.join(releaseDir, 'resources', 'backend')
  const target = path.join(backendDir, 'standalone.mjs')
  mkdirSync(backendDir, { recursive: true })
  copyFileSync(backendSource, target)
  copied.push(path.relative(root, target))

  const buildInfoSource = path.join(path.dirname(backendSource), 'build-info.json')
  if (existsSync(buildInfoSource)) {
    const buildInfoTarget = path.join(backendDir, 'build-info.json')
    copyFileSync(buildInfoSource, buildInfoTarget)
    copied.push(path.relative(root, buildInfoTarget))
  } else {
    console.warn('[release] metadata build tidak ditemukan; lewati salinan build-info.json')
  }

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
