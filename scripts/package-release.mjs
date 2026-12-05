import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
  writeSync,
} from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateRawSync } from 'node:zlib'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const releaseDir = path.join(root, 'release')
const targetRelease = path.join(root, 'src-tauri', 'target', 'release')
const backendDir = path.join(root, 'src-tauri', 'resources', 'backend')
const installerPath = path.join(releaseDir, 'soniv-setup.exe')
const portableExePath = path.join(targetRelease, 'soniv-desktop.exe')
const licensePath = path.join(root, 'THIRD_PARTY_LICENSES.txt')
const portableZipPath = path.join(releaseDir, 'soniv-portable.zip')
const checksumsPath = path.join(releaseDir, 'SHA256SUMS.txt')

const arch = process.arch === 'x64' ? 'x86_64' : process.arch
const sidecarName = process.platform === 'win32'
  ? `node-${arch}-pc-windows-msvc.exe`
  : process.platform === 'darwin'
    ? `node-${arch}-apple-darwin`
    : `node-${arch}-unknown-linux-gnu`

function fail(message) {
  console.error(`[package] ${message}`)
  process.exit(1)
}

function findNodeRuntime() {
  for (const candidate of [
    path.join(targetRelease, 'node.exe'),
    path.join(targetRelease, sidecarName),
    path.join(root, 'src-tauri', 'binaries', sidecarName),
  ]) {
    if (existsSync(candidate)) return candidate
  }
  fail('runtime Node tidak ditemukan; jalankan npm run tauri:build terlebih dahulu')
}

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex')
}

function sha256File(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex')
}

function listBackendFiles(directory, prefix) {
  const entries = []
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === '.gitkeep' || entry.name === '.DS_Store') continue
    const relative = `${prefix}${entry.name}`
    if (entry.isDirectory()) {
      entries.push(...listBackendFiles(path.join(directory, entry.name), `${relative}/`))
    } else if (entry.isFile()) {
      entries.push({
        name: relative,
        data: readFileSync(path.join(directory, entry.name)),
      })
    }
  }
  return entries
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let index = 0; index < 256; index += 1) {
    let value = index
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb8_8320 ^ (value >>> 1) : value >>> 1
    }
    table[index] = value >>> 0
  }
  return table
})()

function crc32(buffer) {
  let crc = 0xffff_ffff
  for (let index = 0; index < buffer.length; index += 1) {
    crc = CRC_TABLE[(crc ^ buffer[index]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffff_ffff) >>> 0
}

function dosTimestamp(date) {
  const time = ((date.getHours() & 0x1f) << 11)
    | ((date.getMinutes() & 0x3f) << 5)
    | (Math.floor(date.getSeconds() / 2) & 0x1f)
  const day = (((date.getFullYear() - 1980) & 0x7f) << 9)
    | (((date.getMonth() + 1) & 0x0f) << 5)
    | (date.getDate() & 0x1f)
  return { time, day }
}

/** Penulis ZIP minimal (deflate/store) agar packaging tidak butuh dependensi tambahan. */
function writeZip(zipPath, entries) {
  const { time, day } = dosTimestamp(new Date())
  const file = openSync(zipPath, 'w')
  const central = []
  let offset = 0

  try {
    for (const entry of entries) {
      const name = Buffer.from(entry.name, 'utf8')
      const compressed = deflateRawSync(entry.data, { level: 9 })
      const useDeflate = compressed.length < entry.data.length
      const payload = useDeflate ? compressed : entry.data
      const method = useDeflate ? 8 : 0
      const crc = crc32(entry.data)

      const header = Buffer.alloc(30)
      header.writeUInt32LE(0x0403_4b50, 0)
      header.writeUInt16LE(20, 4)
      header.writeUInt16LE(0x0800, 6)
      header.writeUInt16LE(method, 8)
      header.writeUInt16LE(time, 10)
      header.writeUInt16LE(day, 12)
      header.writeUInt32LE(crc, 14)
      header.writeUInt32LE(payload.length, 18)
      header.writeUInt32LE(entry.data.length, 22)
      header.writeUInt16LE(name.length, 26)
      header.writeUInt16LE(0, 28)

      writeSync(file, header)
      writeSync(file, name)
      writeSync(file, payload)

      central.push({ name, method, crc, compressedSize: payload.length, size: entry.data.length, offset })
      offset += header.length + name.length + payload.length
    }

    const centralStart = offset
    for (const entry of central) {
      const header = Buffer.alloc(46)
      header.writeUInt32LE(0x0201_4b50, 0)
      header.writeUInt16LE(20, 4)
      header.writeUInt16LE(20, 6)
      header.writeUInt16LE(0x0800, 8)
      header.writeUInt16LE(entry.method, 10)
      header.writeUInt16LE(time, 12)
      header.writeUInt16LE(day, 14)
      header.writeUInt32LE(entry.crc, 16)
      header.writeUInt32LE(entry.compressedSize, 20)
      header.writeUInt32LE(entry.size, 24)
      header.writeUInt16LE(entry.name.length, 28)
      header.writeUInt16LE(0, 30)
      header.writeUInt16LE(0, 32)
      header.writeUInt16LE(0, 34)
      header.writeUInt16LE(0, 36)
      header.writeUInt32LE(0, 38)
      header.writeUInt32LE(entry.offset, 42)

      writeSync(file, header)
      writeSync(file, entry.name)
      offset += header.length + entry.name.length
    }

    const end = Buffer.alloc(22)
    end.writeUInt32LE(0x0605_4b50, 0)
    end.writeUInt16LE(0, 4)
    end.writeUInt16LE(0, 6)
    end.writeUInt16LE(central.length, 8)
    end.writeUInt16LE(central.length, 10)
    end.writeUInt32LE(offset - centralStart, 12)
    end.writeUInt32LE(centralStart, 16)
    end.writeUInt16LE(0, 20)
    writeSync(file, end)
  } finally {
    closeSync(file)
  }
}

if (!existsSync(installerPath)) fail('release/soniv-setup.exe belum ada; jalankan npm run tauri:build')
if (!existsSync(portableExePath)) fail('src-tauri/target/release/soniv-desktop.exe belum ada')
if (!existsSync(path.join(backendDir, 'standalone.mjs'))) fail('bundel backend belum dibangun')
if (!existsSync(path.join(backendDir, 'build-info.json'))) fail('build-info.json belum dibuat')
if (!existsSync(licensePath)) fail('THIRD_PARTY_LICENSES.txt tidak ditemukan di root')

const nodeRuntime = findNodeRuntime()

const buildInfo = JSON.parse(readFileSync(path.join(backendDir, 'build-info.json'), 'utf8'))
let head = 'unknown'
try {
  head = execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim()
} catch {
  head = 'unknown'
}
const packageVersion = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).version
if (buildInfo.version !== packageVersion) {
  fail(`build-info version ${buildInfo.version} tidak cocok dengan package.json ${packageVersion}`)
}
if (head !== 'unknown' && buildInfo.buildId !== head) {
  fail(`build-info buildId ${buildInfo.buildId} tidak cocok dengan HEAD ${head}; build ulang setelah commit terakhir`)
}

const backendFiles = listBackendFiles(backendDir, 'resources/backend/')
const entries = [
  { name: 'soniv.exe', data: readFileSync(portableExePath) },
  { name: 'node.exe', data: readFileSync(nodeRuntime) },
  ...backendFiles,
  { name: 'THIRD_PARTY_LICENSES.txt', data: readFileSync(licensePath) },
]

mkdirSync(releaseDir, { recursive: true })
for (const stale of [portableZipPath, checksumsPath]) {
  if (existsSync(stale)) unlinkSync(stale)
}

writeZip(portableZipPath, entries)

const setupHash = sha256File(installerPath)
const zipHash = sha256File(portableZipPath)
writeFileSync(
  checksumsPath,
  `${setupHash}  soniv-setup.exe\n${zipHash}  soniv-portable.zip\n`,
  'utf8',
)

const size = (file) => `${(statSync(file).size / 1024 / 1024).toFixed(2)} MB`
console.log(`[package] soniv-setup.exe     ${size(installerPath)}  sha256 ${setupHash}`)
console.log(`[package] soniv-portable.zip  ${size(portableZipPath)}  sha256 ${zipHash}`)
console.log(`[package] runtime Node        ${nodeRuntime}`)
console.log(`[package] build-info          v${buildInfo.version} (${buildInfo.buildId}) vs HEAD ${head}`)
console.log(`[package] entri ZIP           ${entries.map((entry) => entry.name).join(', ')}`)
console.log(`[package] checksum            ${path.relative(root, checksumsPath)}`)
