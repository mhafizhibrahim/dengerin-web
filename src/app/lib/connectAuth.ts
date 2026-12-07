import type { User } from 'firebase/auth'
import { getFirebaseAuth } from './firebase'

export type ConnectAuthErrorCode = 'anonymous-disabled' | 'unavailable'

export class ConnectAuthError extends Error {
  readonly code: ConnectAuthErrorCode

  constructor(code: ConnectAuthErrorCode, message: string) {
    super(message)
    this.name = 'ConnectAuthError'
    this.code = code
  }
}

let pending: Promise<User> | null = null

function mapAuthError(error: unknown): ConnectAuthError {
  const code = (error as { code?: string } | null)?.code ?? ''
  if (code === 'auth/operation-not-allowed') {
    return new ConnectAuthError(
      'anonymous-disabled',
      'Aktifkan Anonymous Sign-in di Firebase Console → Authentication → Sign-in method.',
    )
  }
  return new ConnectAuthError('unavailable', 'Autentikasi sambung perangkat belum tersedia. Coba lagi.')
}

/**
 * Pastikan ada sesi Firebase untuk signaling Connect. Akun Google yang sudah
 * login tidak pernah ditimpa; sesi anonim dibuat sekali dan dipakai ulang.
 * Modul `firebase/auth` dimuat dinamis agar tidak menambah bundel awal.
 */
export function ensureConnectAuth(): Promise<User> {
  const auth = getFirebaseAuth()
  if (!auth) {
    return Promise.reject(new ConnectAuthError('unavailable', 'Firebase belum dikonfigurasi di build ini.'))
  }
  if (auth.currentUser) return Promise.resolve(auth.currentUser)
  if (!pending) {
    pending = import('firebase/auth')
      .then(({ signInAnonymously }) => signInAnonymously(auth))
      .then((credential) => credential.user)
      .catch((error) => {
        // Jangan cache kegagalan: setelah Anonymous Sign-in diaktifkan, percobaan
        // berikutnya harus bisa berhasil tanpa memuat ulang aplikasi.
        pending = null
        throw mapAuthError(error)
      })
  }
  return pending
}
