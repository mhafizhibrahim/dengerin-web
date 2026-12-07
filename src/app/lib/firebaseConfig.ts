/**
 * Konfigurasi Firebase dipisah dari SDK agar bundel awal tidak memuat
 * `firebase/app`, `firebase/auth`, dan `firebase/firestore`. Modul ini hanya
 * membaca env publik dan aman diimpor saat boot di halaman mana pun.
 */

function env(name: string): string {
  const value = (import.meta.env as Record<string, unknown>)[name]
  return typeof value === 'string' ? value.trim() : ''
}

/**
 * Kredensial web Firebase memang dirancang publik: keamanan data dijaga oleh
 * Firestore Rules, bukan dengan menyembunyikan nilai ini. Nilai cadangan
 * ditanam agar deployment Vercel tanpa env `VITE_FIREBASE_*` tetap memakai
 * jalur cloud (Firestore + WebRTC). Env tetap menang bila diisi, sehingga
 * pengembangan lokal dan project lain tidak terpengaruh.
 */
const PUBLIC_FIREBASE_FALLBACK = {
  VITE_FIREBASE_API_KEY: 'AIzaSyA6LtcsUQZlkeW4W4U28TriY_358YO6sjk',
  VITE_FIREBASE_AUTH_DOMAIN: 'dengerin-c2b40.firebaseapp.com',
  VITE_FIREBASE_PROJECT_ID: 'dengerin-c2b40',
  VITE_FIREBASE_STORAGE_BUCKET: 'dengerin-c2b40.firebasestorage.app',
  VITE_FIREBASE_MESSAGING_SENDER_ID: '133034370453',
  VITE_FIREBASE_APP_ID: '1:133034370453:web:5162f8b119bd177c0b429c',
} as const

const PUBLIC_GOOGLE_OAUTH_FALLBACK =
  '133034370453-tnqhvo2n5i0q9506j6fjd9dqbsomm6dp.apps.googleusercontent.com'

/** Nilai efektif: env lebih dulu, lalu cadangan publik. */
function value(name: keyof typeof PUBLIC_FIREBASE_FALLBACK): string {
  return env(name) || PUBLIC_FIREBASE_FALLBACK[name]
}

export const firebaseConfig = {
  apiKey: value('VITE_FIREBASE_API_KEY'),
  authDomain: value('VITE_FIREBASE_AUTH_DOMAIN'),
  projectId: value('VITE_FIREBASE_PROJECT_ID'),
  storageBucket: value('VITE_FIREBASE_STORAGE_BUCKET'),
  messagingSenderId: value('VITE_FIREBASE_MESSAGING_SENDER_ID'),
  appId: value('VITE_FIREBASE_APP_ID'),
}

export const googleOAuthClientId =
  env('VITE_GOOGLE_OAUTH_CLIENT_ID') || PUBLIC_GOOGLE_OAUTH_FALLBACK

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
  .filter((name) => !value(name as keyof typeof PUBLIC_FIREBASE_FALLBACK))

export const firebaseConfigured = FIREBASE_REQUIRED_ENV.every((name) =>
  Boolean(value(name as keyof typeof PUBLIC_FIREBASE_FALLBACK)),
)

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
