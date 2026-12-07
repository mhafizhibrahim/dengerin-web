import { readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * Vercel Hobby menolak deployment bila ada lebih dari 12 Serverless Function.
 * Setiap file sumber di `api/` menjadi satu fungsi, kecuali file/folder yang
 * diawali `_`. Penjaga ini mencegah rute ke-13 masuk tanpa disadari lagi.
 */
const API_DIR = fileURLToPath(new URL('..', import.meta.url))
const FUNCTION_EXTENSIONS = new Set(['.js', '.mjs', '.cjs', '.ts', '.mts', '.cts', '.tsx', '.jsx'])
const HOBBY_FUNCTION_LIMIT = 12

function listFunctions(dir: string): string[] {
  const found: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('_') || entry.name === 'node_modules') continue
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      found.push(...listFunctions(fullPath))
      continue
    }
    const extension = path.extname(entry.name)
    if (FUNCTION_EXTENSIONS.has(extension)) found.push(fullPath)
  }
  return found
}

describe('anggaran Serverless Function Vercel', () => {
  it('tidak melebihi batas 12 fungsi pada paket Hobby', () => {
    const functions = listFunctions(API_DIR)
    expect(functions.length, functions.map((file) => path.relative(API_DIR, file)).join(', ')).toBeLessThanOrEqual(
      HOBBY_FUNCTION_LIMIT,
    )
  })
})
