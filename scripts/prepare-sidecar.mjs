import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const binariesDir = path.join(root, 'src-tauri', 'binaries')
const backendDir = path.join(root, 'src-tauri', 'resources', 'backend')
const packageJson = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))

const arch = process.arch === 'x64' ? 'x86_64' : process.arch
const sidecarName = process.platform === 'win32'
  ? `node-${arch}-pc-windows-msvc.exe`
  : process.platform === 'darwin'
    ? `node-${arch}-apple-darwin`
    : `node-${arch}-unknown-linux-gnu`

if (!existsSync(process.execPath)) {
  throw new Error(`[sidecar] runtime Node tidak ditemukan: ${process.execPath}`)
}

mkdirSync(binariesDir, { recursive: true })
copyFileSync(process.execPath, path.join(binariesDir, sidecarName))
console.log(`[sidecar] runtime Node disalin ke src-tauri/binaries/${sidecarName}`)

let buildId = 'dev'
try {
  const output = execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  })
  buildId = output.trim() || 'dev'
} catch {
  buildId = 'dev'
}

mkdirSync(backendDir, { recursive: true })
const buildInfoPath = path.join(backendDir, 'build-info.json')
writeFileSync(
  buildInfoPath,
  `${JSON.stringify({
    version: packageJson.version,
    buildId,
    generatedAt: new Date().toISOString(),
  }, null, 2)}\n`,
)
console.log(`[sidecar] metadata build ditulis: v${packageJson.version} (${buildId})`)
