import { getApps, initializeApp, type FirebaseApp } from 'firebase/app'
import {
  browserLocalPersistence,
  getAuth,
  setPersistence,
  type Auth,
} from 'firebase/auth'
import {
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore'
import { isDesktopApp } from './api'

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

let app: FirebaseApp | null = null
let auth: Auth | null = null
let db: Firestore | null = null
let persistenceReady: Promise<void> | null = null

export function getFirebaseApp(): FirebaseApp | null {
  if (!firebaseConfigured) return null
  if (app) return app
  app = getApps()[0] ?? initializeApp(firebaseConfig)
  return app
}

export function getFirebaseAuth(): Auth | null {
  if (!firebaseConfigured) return null
  if (auth) return auth
  const instance = getFirebaseApp()
  if (!instance) return null
  auth = getAuth(instance)
  if (!persistenceReady) {
    persistenceReady = setPersistence(auth, browserLocalPersistence).catch(() => {
      // Webview tertentu memakai memori saja; sesi tetap berjalan selama tab hidup.
    })
  }
  return auth
}

export async function ensureAuthPersistence(): Promise<Auth | null> {
  const instance = getFirebaseAuth()
  if (!instance) return null
  try { await persistenceReady } catch { /* abaikan */ }
  return instance
}

export function getFirestoreDb(): Firestore | null {
  if (!firebaseConfigured) return null
  if (db) return db
  const instance = getFirebaseApp()
  if (!instance) return null
  db = isDesktopApp
    // WebChannel streaming bisa diblokir webview/CSP Tauri; long-polling lebih stabil.
    ? initializeFirestore(instance, { experimentalForceLongPolling: true })
    : getFirestore(instance)
  return db
}

/** Untuk diagnostik Developer Panel tanpa membocorkan kredensial. */
export function firebaseTarget(): string {
  if (!firebaseConfigured) return 'belum'
  return firebaseConfig.projectId || 'terkonfigurasi'
}

export type FirebaseProfileDoc = {
  uid?: string
  email?: string
  displayName?: string
  display_name?: string
  photoUrl?: string
  photo_url?: string
  avatarUrl?: string
  avatar_url?: string
  role?: string
  totalXp?: number
  total_xp?: number
  level?: number
  devBadge?: boolean
  dev_badge?: boolean
  spotifyDisplayName?: string
  spotify_display_name?: string
  [key: string]: unknown
}
