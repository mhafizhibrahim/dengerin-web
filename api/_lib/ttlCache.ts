export interface TtlEntry {
  expiresAt: number
}

/**
 * Cache TTL dengan batas jumlah entri. Map JavaScript mempertahankan urutan
 * sisip, dan `get()` memindahkan entri yang dibaca ke akhir, sehingga entri
 * paling depan selalu yang paling lama tidak dipakai (LRU). `sweep()` membuang
 * entri kedaluwarsa tanpa menunggu akses berikutnya.
 */
export class TtlCache<V extends TtlEntry> {
  private readonly entries = new Map<string, V>()

  constructor(
    private readonly maxEntries: number,
    private readonly ttlMs: number,
  ) {}

  get size(): number {
    return this.entries.size
  }

  get(key: string): V | undefined {
    const value = this.entries.get(key)
    if (!value) return undefined
    if (value.expiresAt <= Date.now()) {
      this.entries.delete(key)
      return undefined
    }
    this.entries.delete(key)
    this.entries.set(key, value)
    return value
  }

  set(key: string, value: V): void {
    const now = Date.now()
    // TTL entri tidak boleh melebihi batas cache, meski pemanggil lupa.
    const expiresAt = Math.min(value.expiresAt, now + this.ttlMs)
    const entry = expiresAt === value.expiresAt ? value : { ...value, expiresAt } as V
    this.entries.delete(key)
    this.entries.set(key, entry)
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value
      if (oldest === undefined) break
      this.entries.delete(oldest)
    }
  }

  delete(key: string): void {
    this.entries.delete(key)
  }

  clear(): void {
    this.entries.clear()
  }

  sweep(now = Date.now()): void {
    for (const [key, value] of this.entries) {
      if (value.expiresAt <= now) this.entries.delete(key)
    }
  }
}
