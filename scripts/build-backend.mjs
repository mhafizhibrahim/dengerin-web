import { build } from 'esbuild'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

/**
 * `music-metadata` membawa modul CommonJS (`debug`) yang memanggil
 * `require('tty')` saat inisialisasi. Output esbuild berformat ESM tidak punya
 * `require`, jadi helper bawaan esbuild melempar galat. Banner ini menyediakan
 * `require` asli lewat `createRequire` sebelum helper tersebut dipakai.
 */
const requireShim = [
  "import { createRequire as __sonivCreateRequire } from 'node:module';",
  'const require = __sonivCreateRequire(import.meta.url);',
].join('\n')

await build({
  entryPoints: [path.join(root, 'server', 'standalone.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  outfile: path.join(root, 'src-tauri', 'resources', 'backend', 'standalone.mjs'),
  banner: { js: requireShim },
  logLevel: 'warning',
})
