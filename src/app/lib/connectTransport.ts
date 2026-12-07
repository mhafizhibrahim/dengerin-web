import { firebaseConfigured } from './firebaseConfig'

export type ConnectTransportMode = 'cloud' | 'lan'

/**
 * `VITE_CONNECT_TRANSPORT` menang bila diisi valid. Tanpa flag, build dengan
 * Firebase memakai cloud dan build tanpa Firebase tetap memakai jalur LAN lama.
 */
export function resolveConnectTransport(
  env?: string,
  firebaseReady: boolean = firebaseConfigured,
): ConnectTransportMode {
  const value = (env ?? import.meta.env.VITE_CONNECT_TRANSPORT ?? '').trim().toLowerCase()
  if (value === 'lan') return 'lan'
  if (value === 'cloud') return 'cloud'
  return firebaseReady ? 'cloud' : 'lan'
}
