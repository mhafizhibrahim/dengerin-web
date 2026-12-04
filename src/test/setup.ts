/**
 * Lingkungan tes Node tidak menyediakan `localStorage`/`window`. Stub in-memory
 * minimal ini hanya untuk modul yang mengakses penyimpanan saat impor; setiap
 * suite tetap membersihkan state-nya sendiri.
 */
class MemoryStorage implements Storage {
  private readonly entries = new Map<string, string>()

  get length(): number {
    return this.entries.size
  }

  clear(): void {
    this.entries.clear()
  }

  getItem(key: string): string | null {
    return this.entries.get(key) ?? null
  }

  key(index: number): string | null {
    return [...this.entries.keys()][index] ?? null
  }

  removeItem(key: string): void {
    this.entries.delete(key)
  }

  setItem(key: string, value: string): void {
    this.entries.set(String(key), String(value))
  }
}

const memoryStorage = new MemoryStorage()

Object.defineProperty(globalThis, 'localStorage', {
  value: memoryStorage,
  configurable: true,
  writable: true,
})

type Listener = (event: unknown) => void

if (typeof globalThis.window === 'undefined') {
  const listeners = new Map<string, Set<Listener>>()
  const fakeWindow = {
    localStorage: memoryStorage,
    setTimeout: (...args: Parameters<typeof setTimeout>) => globalThis.setTimeout(...args),
    clearTimeout: (...args: Parameters<typeof clearTimeout>) => globalThis.clearTimeout(...args),
    setInterval: (...args: Parameters<typeof setInterval>) => globalThis.setInterval(...args),
    clearInterval: (...args: Parameters<typeof clearInterval>) => globalThis.clearInterval(...args),
    addEventListener(type: string, listener: Listener) {
      const bucket = listeners.get(type) ?? new Set<Listener>()
      bucket.add(listener)
      listeners.set(type, bucket)
    },
    removeEventListener(type: string, listener: Listener) {
      listeners.get(type)?.delete(listener)
    },
    dispatchEvent(event: { type?: string }) {
      const type = event?.type ?? ''
      for (const listener of listeners.get(type) ?? []) listener(event)
      return true
    },
    matchMedia() {
      return { matches: false, addEventListener() {}, removeEventListener() {} }
    },
    navigator: globalThis.navigator,
  }
  Object.defineProperty(globalThis, 'window', {
    value: fakeWindow,
    configurable: true,
    writable: true,
  })
}
