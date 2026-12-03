export type PersistenceFailureReason = 'quota' | 'write'

export interface PersistenceHealth {
  /** true setelah ada kegagalan tulis yang tidak bisa dipulihkan. */
  persistenceDegraded: boolean
  reason: PersistenceFailureReason | null
  detail: string
  /** Waktu kegagalan terakhir (epoch ms). */
  lastAt: number | null
  /** true setelah satu-satunya notifikasi ditutup pengguna. */
  noticeDismissed: boolean
}

const initial: PersistenceHealth = {
  persistenceDegraded: false,
  reason: null,
  detail: '',
  lastAt: null,
  noticeDismissed: false,
}

let state: PersistenceHealth = { ...initial }
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) {
    try { listener() } catch { /* listener rusak tidak boleh memicu error baru */ }
  }
}

export function getPersistenceHealth(): PersistenceHealth {
  return state
}

export function subscribePersistenceHealth(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Notifikasi hanya layak tampil sekali sampai pengguna menutupnya. */
export function shouldShowPersistenceNotice(): boolean {
  return state.persistenceDegraded && !state.noticeDismissed
}

export function describePersistenceError(error: unknown): { reason: PersistenceFailureReason; detail: string } {
  if (error && typeof error === 'object') {
    const record = error as { name?: unknown; message?: unknown }
    const name = typeof record.name === 'string' ? record.name : ''
    const message = typeof record.message === 'string' ? record.message : ''
    if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED' || /quota/i.test(message)) {
      return { reason: 'quota', detail: (message || 'Kapasitas penyimpanan penuh').slice(0, 200) }
    }
    if (name || message) {
      return { reason: 'write', detail: `${name}${name && message ? ': ' : ''}${message}`.slice(0, 200) }
    }
  }
  return {
    reason: 'write',
    detail: (typeof error === 'string' ? error : 'Penyimpanan tidak dapat ditulis').slice(0, 200),
  }
}

export function markPersistenceDegraded(reason: PersistenceFailureReason, detail: string): void {
  // Hanya transisi pertama yang memicu notifikasi; kegagalan berikutnya cukup
  // memperbarui detail agar UI tidak menampilkan peringatan berulang.
  const firstFailure = !state.persistenceDegraded
  state = {
    persistenceDegraded: true,
    reason,
    detail: detail.slice(0, 200),
    lastAt: Date.now(),
    noticeDismissed: state.noticeDismissed,
  }
  if (firstFailure) emit()
}

export function dismissPersistenceNotice(): void {
  if (state.noticeDismissed) return
  state = { ...state, noticeDismissed: true }
  emit()
}

export function resetPersistenceHealth(): void {
  state = { ...initial }
  emit()
}
