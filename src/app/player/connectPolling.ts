/**
 * Status ringkas polling sesi Connect. Nilainya hanya untuk observability
 * (Developer Panel) dan tidak ikut dipersistensikan.
 */
export type ConnectPollingPhase = 'idle' | 'active' | 'backoff' | 'paused'

export interface ConnectPollingStatus {
  phase: ConnectPollingPhase
  failures: number
  nextDelayMs: number
  lastSuccessAt: number | null
  lastError: string
}

export const CONNECT_POLL_BASE_MS = 1_200
export const CONNECT_POLL_MAX_MS = 30_000
export const CONNECT_POLL_HIDDEN_MS = 20_000

const initial: ConnectPollingStatus = {
  phase: 'idle',
  failures: 0,
  nextDelayMs: 0,
  lastSuccessAt: null,
  lastError: '',
}

let state: ConnectPollingStatus = { ...initial }
const listeners = new Set<() => void>()

export function getConnectPollingStatus(): ConnectPollingStatus {
  return state
}

export function subscribeConnectPolling(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function emit(): void {
  for (const listener of listeners) {
    try { listener() } catch { /* listener rusak tidak boleh memicu error baru */ }
  }
}

function sameStatus(a: ConnectPollingStatus, b: ConnectPollingStatus): boolean {
  return a.phase === b.phase
    && a.failures === b.failures
    && a.nextDelayMs === b.nextDelayMs
    && a.lastSuccessAt === b.lastSuccessAt
    && a.lastError === b.lastError
}

/** Update status tanpa memicu render berulang bila nilainya identik. */
export function setConnectPollingStatus(next: Partial<ConnectPollingStatus>): void {
  const merged = { ...state, ...next }
  if (sameStatus(state, merged)) return
  state = merged
  emit()
}

export function resetConnectPollingStatus(): void {
  if (sameStatus(state, initial)) return
  state = { ...initial }
  emit()
}

/**
 * Delay dasar sebelum jitter. Siklus: 1,2 dtk → 2,4 → 4,8 → 9,6 → 19,2 →
 * maksimal 30 detik.
 */
export function connectPollBackoffMs(failures: number): number {
  const safe = Math.max(0, Math.min(6, Math.round(failures)))
  if (safe === 0) return CONNECT_POLL_BASE_MS
  return Math.min(CONNECT_POLL_MAX_MS, CONNECT_POLL_BASE_MS * 2 ** safe)
}

/**
 * Delay polling final. Saat tab hidden dan tidak ada receiver Connect aktif,
 * polling diperlambat drastis agar CPU/HTTP tetap hemat.
 */
export function connectPollDelayMs(
  failures: number,
  options: { hidden?: boolean; receiverActive?: boolean } = {},
  random: () => number = Math.random,
): number {
  const base = connectPollBackoffMs(failures)
  const jitter = failures > 0 ? 0.9 + random() * 0.2 : 1
  const jittered = Math.round(base * jitter)
  if (options.hidden && !options.receiverActive) {
    return Math.max(jittered, CONNECT_POLL_HIDDEN_MS)
  }
  return jittered
}
