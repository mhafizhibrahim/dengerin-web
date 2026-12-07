import { create } from 'zustand'
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth'
import { doc, getDoc, serverTimestamp, setDoc, Timestamp } from 'firebase/firestore'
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
  bio: string
  bannerColor: string
  createdAt: string | null
  updatedAt: string | null
}

export interface ProfilePatch {
  displayName: string
  bio: string
  bannerColor: string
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
  updateProfile: (patch: ProfilePatch) => Promise<{ error?: string }>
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

function docString(data: FirebaseProfileDoc | null, ...keys: string[]): string {
  if (!data) return ''
  const values = data as unknown as Record<string, unknown>
  for (const key of keys) {
    const value = values[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return ''
}

function tsToIso(value: unknown): string | null {
  if (!value) return null
  if (typeof value === 'string') {
    const d = new Date(value)
    return Number.isFinite(d.getTime()) ? d.toISOString() : null
  }
  if (value instanceof Timestamp) return value.toDate().toISOString()
  if (typeof value === 'object' && value && 'seconds' in (value as Record<string, unknown>)) {
    const seconds = Number((value as { seconds?: unknown }).seconds)
    if (Number.isFinite(seconds)) return new Date(seconds * 1000).toISOString()
  }
  return null
}

export const BANNER_PRESETS = [
  { id: 'soniv', label: 'Soniv', value: 'linear-gradient(135deg, #173D2A 0%, #25D865 100%)' },
  { id: 'violet', label: 'Ungu Gelap', value: 'linear-gradient(135deg, #2A1748 0%, #7C4DFF 100%)' },
  { id: 'midnight', label: 'Biru Tengah Malam', value: 'linear-gradient(135deg, #10233F 0%, #3B82F6 100%)' },
  { id: 'charcoal', label: 'Arang Minimal', value: 'linear-gradient(135deg, #1F1F1F 0%, #4A4A4A 100%)' },
  { id: 'amber', label: 'Amber Hangat', value: 'linear-gradient(135deg, #3A2412 0%, #F59E0B 100%)' },
] as const

export const DEFAULT_BANNER = BANNER_PRESETS[0].value
const GUEST_PROFILE_KEY = 'soniv-guest-profile-v1'

function readGuestProfile(): Partial<ProfilePatch> {
  try {
    const raw = localStorage.getItem(GUEST_PROFILE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, unknown>
    return {
      displayName: typeof parsed.displayName === 'string' ? parsed.displayName : '',
      bio: typeof parsed.bio === 'string' ? parsed.bio : '',
      bannerColor: typeof parsed.bannerColor === 'string' ? parsed.bannerColor : DEFAULT_BANNER,
    }
  } catch {
    return {}
  }
}

function writeGuestProfile(patch: ProfilePatch) {
  localStorage.setItem(GUEST_PROFILE_KEY, JSON.stringify(patch))
}

function profileFrom(data: FirebaseProfileDoc | null, user: User | null): AuthProfile {
  const developerDoc = data?.role === 'developer'
  const guest = user ? {} : readGuestProfile()
  const values = data as unknown as Record<string, unknown> | null
  return {
    displayName: docName(data) || guest.displayName || fallbackName(user),
    avatarUrl: docPhoto(data) || user?.photoURL || '',
    role: developerDoc || isDeveloperUser(user) ? 'developer' : 'user',
    bio: docString(data, 'bio') || guest.bio || '',
    bannerColor: docString(data, 'bannerColor', 'banner_color') || guest.bannerColor || DEFAULT_BANNER,
    createdAt: tsToIso(values?.createdAt ?? values?.created_at ?? null),
    updatedAt: tsToIso(values?.updatedAt ?? values?.updated_at ?? values?.profileUpdatedAt ?? null),
  }
}

function guestProfile(): AuthProfile | null {
  const guest = readGuestProfile()
  if (!guest.displayName && !guest.bio && !guest.bannerColor) return null
  return {
    displayName: guest.displayName || 'Pengguna soniv',
    avatarUrl: '',
    role: 'user',
    bio: guest.bio || '',
    bannerColor: guest.bannerColor || DEFAULT_BANNER,
    createdAt: null,
    updatedAt: null,
  }
}

function blankState() {
  return {
    userId: null,
    email: null,
    emailVerified: false,
    profile: guestProfile(),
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
        // Sesi anonim hanya dipakai untuk signaling Connect. Akun ini bukan
        // pengguna Google: jangan buat profil `users/{uid}` atau unggah aktivitas.
        if (!user || user.isAnonymous) {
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
            // Sesi anonim dari Connect tidak boleh "ditingkatkan" menjadi akun
            // Google; keluarkan dulu agar login memakai akun Google yang benar.
            if (auth.currentUser?.isAnonymous) {
              try { await firebaseSignOut(auth) } catch { /* lanjutkan login */ }
            }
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
          return get().updateProfile({
            displayName,
            bio: get().profile?.bio ?? '',
            bannerColor: get().profile?.bannerColor ?? DEFAULT_BANNER,
          })
        },

        updateProfile: async (patch) => {
          const clean: ProfilePatch = {
            displayName: patch.displayName.trim().slice(0, 60),
            bio: patch.bio.trim().slice(0, 120),
            bannerColor: patch.bannerColor || DEFAULT_BANNER,
          }
          if (!clean.displayName) return { error: 'Nama tampilan tidak boleh kosong.' }
          const db = getFirestoreDb()
          const userId = get().userId
          if (!db || !userId) {
            try { writeGuestProfile(clean) } catch { /* penyimpanan lokal tidak tersedia */ }
            set((state) => ({
              profile: state.profile
                ? { ...state.profile, ...clean, updatedAt: new Date().toISOString() }
                : { ...clean, avatarUrl: '', role: 'user', createdAt: null, updatedAt: new Date().toISOString() },
              status: 'guest',
            }))
            return {}
          }
          try {
            await setDoc(doc(db, 'users', userId), {
              displayName: clean.displayName,
              bio: clean.bio,
              bannerColor: clean.bannerColor,
              updatedAt: serverTimestamp(),
            }, { merge: true })
            set((state) => ({
              profile: state.profile
                ? { ...state.profile, ...clean, updatedAt: new Date().toISOString() }
                : state.profile,
            }))
            return {}
          } catch (error) {
            return { error: error instanceof Error ? error.message : 'Profil gagal disimpan.' }
          }
        },

      setSyncState: (patch) => set(patch),
    }
  },
)
