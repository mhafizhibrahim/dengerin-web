import { apiPath } from './api'
import { openExternalUrl } from './external'

export type DesktopFirebaseConfig = {
  apiKey: string
  authDomain: string
  projectId: string
  storageBucket: string
  messagingSenderId: string
  appId: string
}

export type DesktopAuthStart = {
  state: string
  url: string
  expiresAt: number
}

const POLL_INTERVAL_MS = 1200
const POLL_BUDGET_MS = 180_000

async function readError(response: Response): Promise<string> {
  try {
    const body = await response.json() as { error?: string; code?: string }
    if (body.error) return body.code ? `${body.error} (${body.code})` : body.error
  } catch {
    // Respons bukan JSON.
  }
  return `Permintaan gagal (${response.status})`
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Dibatalkan', 'AbortError'))
      return
    }
    const timer = window.setTimeout(finish, ms)
    function finish() {
      window.clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }
    function onAbort() {
      window.clearTimeout(timer)
      reject(new DOMException('Dibatalkan', 'AbortError'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/** Memulai OAuth desktop: server loopback menyiapkan halaman login browser sistem. */
export async function beginDesktopGoogleSignIn(config: DesktopFirebaseConfig): Promise<DesktopAuthStart> {
  const response = await fetch(apiPath('/api/auth/google/start'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ firebaseConfig: config }),
    cache: 'no-store',
  })
  if (!response.ok) throw new Error(await readError(response))
  const payload = await response.json() as Partial<DesktopAuthStart>
  if (!payload.state || !payload.url) throw new Error('Server tidak mengembalikan sesi login.')
  try {
    await openExternalUrl(payload.url)
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Penyebab tidak diketahui.'
    throw new Error(`Browser login tidak dapat dibuka: ${reason}`)
  }
  return {
    state: payload.state,
    url: payload.url,
    expiresAt: typeof payload.expiresAt === 'number' ? payload.expiresAt : Date.now() + POLL_BUDGET_MS,
  }
}

export type DesktopGoogleCredential = {
  idToken: string
  accessToken: string
}

/** Menunggu kredensial Google dari callback loopback; maksimal 3 menit dan bisa dibatalkan. */
export async function pollDesktopGoogleCredential(state: string, signal?: AbortSignal): Promise<DesktopGoogleCredential> {
  const deadline = Date.now() + POLL_BUDGET_MS
  while (Date.now() < deadline) {
    if (signal?.aborted) throw new DOMException('Dibatalkan', 'AbortError')
    const response = await fetch(apiPath(`/api/auth/google/poll?state=${encodeURIComponent(state)}`), {
      cache: 'no-store',
      signal,
    })
    if (response.status === 410 || response.status === 404) throw new Error(await readError(response))
    if (!response.ok) throw new Error(await readError(response))
    const payload = await response.json() as {
      pending?: boolean
      idToken?: string
      accessToken?: string
      error?: string
    }
    if (payload.idToken || payload.accessToken) {
      return { idToken: payload.idToken ?? '', accessToken: payload.accessToken ?? '' }
    }
    if (payload.error) throw new Error(payload.error)
    await delay(POLL_INTERVAL_MS, signal)
  }
  throw new Error('Waktu login habis. Coba lagi.')
}

export async function cancelDesktopGoogleSignIn(state: string): Promise<void> {
  try {
    await fetch(apiPath(`/api/auth/google/start?state=${encodeURIComponent(state)}`), {
      method: 'DELETE',
      cache: 'no-store',
    })
  } catch {
    // Best-effort; server juga menghapus sesi kedaluwarsa.
  }
}
