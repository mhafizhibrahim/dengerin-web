/**
 * Konfigurasi Firebase dipisah dari SDK agar bundel awal tidak memuat
 * `firebase/app`, `firebase/auth`, dan `firebase/firestore`. Modul ini hanya
 * membaca env publik dan aman diimpor saat boot di halaman mana pun.
 */

function env(name: string): string {
  const value = (import.meta.env as Record<string, unknown>)[name]
  return typeof value === 'string' ? value.trim() : ''
}

export const firebaseConfig = {
  apiKey: env('VITE_FIREBASE_API_KEY'),
  authDomain: env('VITE_FIREBASE_AUTH_DOMAIN'),
  projectId: env('VITE_FIREBASE_PROJECT_ID'),
  storageBucket: env('VITE_FIREBASE_STORAGE_BUCKET'),
  messagingSenderId: env('VITE_FIREBASE_MESSAGING_SENDER_ID'),
  appId: env('VITE_FIREBASE_APP_ID'),
}

export const googleOAuthClientId = env('VITE_GOOGLE_OAUTH_CLIENT_ID')

const FIREBASE_REQUIRED_ENV = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_APP_ID',
] as const
const FIREBASE_OPTIONAL_ENV = [
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
] as const

export const firebaseMissingEnv = [...FIREBASE_REQUIRED_ENV, ...FIREBASE_OPTIONAL_ENV]
  .filter((name) => !env(name))

export const firebaseConfigured = FIREBASE_REQUIRED_ENV.every((name) => Boolean(env(name)))

let startupStatusLogged = false
/**
 * Satu baris status saat boot. Tidak pernah mencetak nilai kredensial: hanya
 * nama kunci yang belum diisi dan nama proyek publik.
 */
export function logFirebaseStartupStatus(): void {
  if (startupStatusLogged) return
  startupStatusLogged = true
  if (firebaseConfigured) {
    const optionalMissing = FIREBASE_OPTIONAL_ENV.filter((name) => !env(name))
    const suffix = optionalMissing.length ? ` | opsional belum diisi: ${optionalMissing.join(', ')}` : ''
    console.info(`[soniv:firebase] Konfigurasi aktif untuk proyek ${firebaseConfig.projectId}.${suffix}`)
    return
  }
  console.warn(
    '[soniv:firebase] Konfigurasi belum lengkap'
    + ` (${firebaseMissingEnv.join(', ') || 'tidak diketahui'}).`
    + ' Aplikasi tetap berjalan dalam mode tamu/lokal.',
  )
}

/** Untuk diagnostik Developer Panel tanpa membocorkan kredensial. */
export function firebaseTarget(): string {
  if (!firebaseConfigured) return 'belum'
  return firebaseConfig.projectId || 'terkonfigurasi'
}
