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
import {
  firebaseConfig,
  firebaseConfigured,
  firebaseMissingEnv,
  firebaseTarget,
  googleOAuthClientId,
  logFirebaseStartupStatus,
} from './firebaseConfig'

export {
  firebaseConfig,
  firebaseConfigured,
  firebaseMissingEnv,
  firebaseTarget,
  googleOAuthClientId,
  logFirebaseStartupStatus,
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
