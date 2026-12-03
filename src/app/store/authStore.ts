import { create } from 'zustand'
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth'
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import {
  ensureAuthPersistence,
  firebaseConfig,
  getFirebaseAuth,
  getFirestoreDb,
  type FirebaseProfileDoc,
} from '../lib/firebase'
import {
  beginDesktopGoogleSignIn,
  cancelDesktopGoogleSignIn,
  pollDesktopGoogleCredential,
} from '../lib/desktopGoogleAuth'
import { isDesktopApp } from '../lib/api'

export type AuthStatus = 'loading' | 'authenticated' | 'guest'
export type SyncStatus = 'idle' | 'syncing' | 'success' | 'error' | 'offline' | 'auth-missing'

export interface AuthProfile {
  displayName: string
  avatarUrl: string
  role: 'user' | 'developer'
}

interface AuthState {
  userId: string | null
  email: string | null
  emailVerified: boolean
  profile: AuthProfile | null
  status: AuthStatus
  syncStatus: SyncStatus
  lastSyncedAt: string | null
  syncError: string | null
  unsyncedCount: number
  initialize: () => Promise<void>
  signInWithGoogle: () => Promise<{ error?: string }>
  cancelGoogleSignIn: () => Promise<void>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
  updateDisplayName: (displayName: string) => Promise<{ error?: string }>
  setSyncState: (patch: Partial<Pick<AuthState, 'syncStatus' | 'lastSyncedAt' | 'syncError' | 'unsyncedCount'>>) => void
}

/** Email pengembang yang selalu mendapat akses Developer Panel setelah verifikasi. */
export const DEVELOPER_EMAIL = 'ibrahimhafiz840@gmail.com'

let authUnsubscribe: (() => void) | null = null
let desktopAbort: AbortController | null = null
let desktopState = ''

/**
 * Versi monotonik untuk setiap penerapan user. `applyUser` melakukan await
 * (profil Firestore) sebelum menulis state, sehingga hasil lama bisa datang
 * terlambat dan menimpa akun yang lebih baru. Setiap penerapan menaikkan versi
 * dan hanya versi terbaru yang boleh menulis. Sign-out juga menaikkan versi
 * agar permintaan profil yang sedang berjalan tidak menghidupkan sesi lama.
 */
let authApplyVersion = 0

function isDeveloperUser(user: User | null): boolean {
  return Boolean(
    user
    && user.emailVerified
    && user.email
    && user.email.trim().toLowerCase() === DEVELOPER_EMAIL,
  )
}

function fallbackName(user: User | null): string {
  return user?.displayName?.trim()
    || user?.email?.split('@')[0]?.trim()
    || 'Pengguna soniv'
}

function docName(data: FirebaseProfileDoc | null): string {
  return String(data?.displayName ?? data?.display_name ?? '').trim()
}

function docPhoto(data: FirebaseProfileDoc | null): string {
  return String(data?.photoUrl ?? data?.photo_url ?? data?.avatarUrl ?? data?.avatar_url ?? '').trim()
}

function profileFrom(data: FirebaseProfileDoc | null, user: User | null): AuthProfile {
  const developerDoc = data?.role === 'developer'
  return {
    displayName: docName(data) || fallbackName(user),
    avatarUrl: docPhoto(data) || user?.photoURL || '',
    role: developerDoc || isDeveloperUser(user) ? 'developer' : 'user',
  }
}

function blankState() {
  return {
    userId: null,
    email: null,
    emailVerified: false,
    profile: null,
    status: 'guest' as AuthStatus,
    syncStatus: 'idle' as SyncStatus,
    lastSyncedAt: null,
    syncError: null,
    unsyncedCount: 0,
  }
}

async function ensureProfile(user: User): Promise<AuthProfile> {
  const db = getFirestoreDb()
  if (!db) return profileFrom(null, user)
  const ref = doc(db, 'users', user.uid)
  const snapshot = await getDoc(ref)
  const cleanEmail = user.email ?? null
  const cleanName = fallbackName(user)

  if (!snapshot.exists()) {
    const role = isDeveloperUser(user) ? 'developer' : 'user'
    const created = {
      uid: user.uid,
      email: cleanEmail,
      displayName: cleanName,
      photoUrl: user.photoURL || '',
      role,
      totalXp: 0,
      level: 1,
      createdAt: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
      lastWebLoginAt: serverTimestamp(),
      lastPlatform: 'web',
    }
    await setDoc(ref, created)
    return profileFrom(created as FirebaseProfileDoc, user)
  }

  const data = snapshot.data() as FirebaseProfileDoc
  // Hanya isi field yang belum ada. Field Android (photoUrl, totalXp, level,
  // devBadge, spotifyDisplayName, role, dst.) tidak pernah ditimpa.
  const patch: Record<string, unknown> = {
    lastWebLoginAt: serverTimestamp(),
    lastPlatform: 'web',
  }
  if (!data.email && cleanEmail) patch.email = cleanEmail
  if (!docName(data) && cleanName) patch.displayName = cleanName
  if (!docPhoto(data) && user.photoURL) patch.photoUrl = user.photoURL
  await setDoc(ref, patch, { merge: true })
  return profileFrom({ ...data, ...patch } as FirebaseProfileDoc, user)
}

export const useAuthStore = create<AuthState>()(
  (set, get) => {
      const applyUser = async (user: User | null) => {
        const version = ++authApplyVersion
        if (!user) {
          set({ ...blankState() })
          return
        }
        let profile: AuthProfile
        let syncError: string | null = null
        try {
          profile = await ensureProfile(user)
        } catch (error) {
          profile = profileFrom(null, user)
          syncError = error instanceof Error ? error.message : 'Profil Firestore tidak dapat dimuat.'
        }
        // Ada penerapan user yang lebih baru (atau sign-out) selama await.
        // Hasil basi tidak boleh menimpa state akun aktif.
        if (version !== authApplyVersion) return
        set({
          status: 'authenticated',
          userId: user.uid,
          email: user.email ?? null,
          emailVerified: Boolean(user.emailVerified),
          profile,
          syncStatus: syncError ? 'error' : 'idle',
          syncError,
        })
      }

      return {
        ...blankState(),
        status: 'loading',

        initialize: async () => {
          const auth = getFirebaseAuth()
          if (!auth) {
            authApplyVersion += 1
            set({ ...blankState(), syncStatus: 'auth-missing' })
            return
          }
          set({ status: 'loading' })
          await ensureAuthPersistence()
          if (authUnsubscribe) {
            await applyUser(auth.currentUser)
            return
          }
          authUnsubscribe = onAuthStateChanged(auth, (user) => {
            void applyUser(user)
          })
        },

        signInWithGoogle: async () => {
          const auth = getFirebaseAuth()
          if (!auth) return { error: 'Firebase belum dikonfigurasi. Mode lokal tetap aktif.' }
          try {
            if (isDesktopApp) {
              desktopAbort?.abort()
              desktopAbort = new AbortController()
              const start = await beginDesktopGoogleSignIn(firebaseConfig)
              desktopState = start.state
              let googleCredential: { idToken: string; accessToken: string }
              try {
                googleCredential = await pollDesktopGoogleCredential(start.state, desktopAbort.signal)
              } finally {
                desktopState = ''
              }
              if (!googleCredential.idToken && !googleCredential.accessToken) {
                return { error: 'Google tidak mengembalikan kredensial login.' }
              }
              // idToken Google dipakai bila ada; access token menjadi fallback resmi Firebase.
              const credential = GoogleAuthProvider.credential(
                googleCredential.idToken || null,
                googleCredential.accessToken || null,
              )
              const result = await signInWithCredential(auth, credential)
              await applyUser(result.user)
            } else {
              const provider = new GoogleAuthProvider()
              provider.setCustomParameters({ prompt: 'select_account' })
              const result = await signInWithPopup(auth, provider)
              await applyUser(result.user)
            }
            return {}
          } catch (error) {
            const code = (error as { code?: string } | null)?.code ?? ''
            const message = (error as { message?: string } | null)?.message ?? ''
            if (code.includes('popup-closed-by-user') || code.includes('cancelled-popup-request')) {
              return { error: 'Login dibatalkan.' }
            }
            if (code.includes('popup-blocked')) {
              return { error: 'Popup login diblokir browser. Izinkan popup lalu coba lagi.' }
            }
            if (code.includes('unauthorized-domain')) {
              return { error: 'Domain ini belum diizinkan di Firebase Authentication.' }
            }
            if (code.includes('operation-not-allowed')) {
              return { error: 'Login Google belum diaktifkan di Firebase Authentication.' }
            }
            if ((error as Error)?.name === 'AbortError') return { error: 'Login dibatalkan.' }
            return { error: message || 'Login Google gagal. Coba lagi.' }
          } finally {
            desktopAbort = null
          }
        },

        cancelGoogleSignIn: async () => {
          desktopAbort?.abort()
          if (desktopState) {
            const state = desktopState
            desktopState = ''
            await cancelDesktopGoogleSignIn(state)
          }
        },

        signOut: async () => {
          const auth = getFirebaseAuth()
          // Naikkan versi lebih dulu agar profil yang sedang dimuat tidak
          // menghidupkan kembali sesi yang baru saja keluar.
          authApplyVersion += 1
          await get().cancelGoogleSignIn()
          if (auth) {
            try { await firebaseSignOut(auth) } catch { /* sesi lokal tetap dibersihkan */ }
          }
          set({ ...blankState() })
        },

        refreshProfile: async () => {
          const db = getFirestoreDb()
          const userId = get().userId
          if (!db || !userId) return
          try {
            const snapshot = await getDoc(doc(db, 'users', userId))
            if (snapshot.exists()) {
              set({ profile: profileFrom(snapshot.data() as FirebaseProfileDoc, getFirebaseAuth()?.currentUser ?? null) })
            }
          } catch (error) {
            set({ syncError: error instanceof Error ? error.message : 'Profil gagal dimuat.' })
          }
        },

        updateDisplayName: async (displayName) => {
          const db = getFirestoreDb()
          const userId = get().userId
          if (!db || !userId) return { error: 'Akun belum aktif.' }
          const clean = displayName.trim().slice(0, 60)
          if (!clean) return { error: 'Nama tampilan tidak boleh kosong.' }
          try {
            await setDoc(doc(db, 'users', userId), {
              displayName: clean,
              profileUpdatedBy: 'web',
              profileUpdatedAt: serverTimestamp(),
            }, { merge: true })
            set((state) => ({ profile: state.profile ? { ...state.profile, displayName: clean } : state.profile }))
            return {}
          } catch (error) {
            return { error: error instanceof Error ? error.message : 'Nama tampilan gagal disimpan.' }
          }
        },

      setSyncState: (patch) => set(patch),
    }
  },
)
