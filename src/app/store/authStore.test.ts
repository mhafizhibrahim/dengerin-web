import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setDoc } from 'firebase/firestore'

const hoisted = vi.hoisted(() => ({
  authCallbacks: [] as Array<(user: unknown) => void>,
  profileResolvers: [] as Array<(snapshot: unknown) => void>,
  signOutResolvers: [] as Array<() => void>,
  fakeAuth: { currentUser: null as unknown },
}))

vi.mock('firebase/auth', () => ({
  GoogleAuthProvider: class {
    static credential() { return {} }
    setCustomParameters() {}
  },
  onAuthStateChanged: vi.fn((_auth: unknown, callback: (user: unknown) => void) => {
    hoisted.authCallbacks.push(callback)
    return () => {}
  }),
  signInWithCredential: vi.fn(),
  signInWithPopup: vi.fn(),
  signOut: vi.fn(() => new Promise<void>((resolve) => {
    hoisted.signOutResolvers.push(resolve)
  })),
}))

vi.mock('firebase/firestore', () => ({
  Timestamp: class {
    constructor(readonly seconds: number) {}
    toDate() { return new Date(this.seconds * 1000) }
  },
  doc: vi.fn(() => ({})),
  getDoc: vi.fn(() => new Promise((resolve) => {
    hoisted.profileResolvers.push(resolve)
  })),
  serverTimestamp: vi.fn(() => 'timestamp'),
  setDoc: vi.fn(async () => undefined),
}))

vi.mock('../lib/firebase', () => ({
  ensureAuthPersistence: vi.fn(async () => null),
  firebaseConfig: { projectId: 'demo' },
  getFirebaseAuth: vi.fn(() => hoisted.fakeAuth),
  getFirestoreDb: vi.fn(() => ({})),
}))

vi.mock('../lib/desktopGoogleAuth', () => ({
  beginDesktopGoogleSignIn: vi.fn(),
  cancelDesktopGoogleSignIn: vi.fn(async () => undefined),
  pollDesktopGoogleCredential: vi.fn(),
}))

vi.mock('../lib/api', () => ({ isDesktopApp: false }))

interface TestUser {
  uid: string
  email: string
  emailVerified: boolean
  displayName: string
  photoURL: string
}

function user(uid: string, name: string): TestUser {
  return { uid, email: `${uid}@example.com`, emailVerified: true, displayName: name, photoURL: '' }
}

function snapshot(displayName: string) {
  return { exists: () => true, data: () => ({ displayName }) }
}

async function flush(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0))
}

async function loadStore() {
  vi.resetModules()
  const module = await import('./authStore')
  return module.useAuthStore
}

describe('authStore applyUser race guard', () => {
  beforeEach(() => {
    hoisted.authCallbacks.length = 0
    hoisted.profileResolvers.length = 0
    hoisted.signOutResolvers.length = 0
    hoisted.fakeAuth.currentUser = null
  })

  it('hasil profil user lama yang telat tidak menimpa user yang lebih baru', async () => {
    const store = await loadStore()
    await store.getState().initialize()
    const callback = hoisted.authCallbacks[0]

    callback(user('A', 'Akun A'))
    callback(user('B', 'Akun B'))
    expect(hoisted.profileResolvers).toHaveLength(2)

    // Profil B selesai lebih dulu.
    hoisted.profileResolvers[1](snapshot('Profil B'))
    await flush()
    expect(store.getState().userId).toBe('B')
    expect(store.getState().profile?.displayName).toBe('Profil B')

    // Profil A baru selesai setelahnya dan harus diabaikan.
    hoisted.profileResolvers[0](snapshot('Profil A'))
    await flush()
    expect(store.getState().userId).toBe('B')
    expect(store.getState().profile?.displayName).toBe('Profil B')
  })

  it('sign-out tidak dihidupkan kembali oleh profil yang sedang dimuat', async () => {
    const store = await loadStore()
    await store.getState().initialize()
    const callback = hoisted.authCallbacks[0]

    callback(user('C', 'Akun C'))
    expect(hoisted.profileResolvers).toHaveLength(1)

    const signingOut = store.getState().signOut()
    await flush()
    hoisted.signOutResolvers[0]()
    await signingOut
    expect(store.getState().status).toBe('guest')
    expect(store.getState().userId).toBeNull()

    hoisted.profileResolvers[0](snapshot('Profil C'))
    await flush()
    expect(store.getState().status).toBe('guest')
    expect(store.getState().userId).toBeNull()
    expect(store.getState().profile).toBeNull()
  })
})

describe('authStore updateProfile', () => {
  beforeEach(() => {
    hoisted.authCallbacks.length = 0
    hoisted.profileResolvers.length = 0
    hoisted.fakeAuth.currentUser = null
    vi.mocked(setDoc).mockClear()
  })

  it('hanya menulis field profil web dan memakai merge', async () => {
    const store = await loadStore()
    await store.getState().initialize()
    const callback = hoisted.authCallbacks[0]

    callback(user('D', 'Akun D'))
    hoisted.profileResolvers[0](snapshot('Profil D'))
    await flush()

    const result = await store.getState().updateProfile({
      displayName: '  Nama Baru  ',
      bio: 'Suka musik malam',
      bannerColor: 'linear-gradient(135deg, #2A1748 0%, #7C4DFF 100%)',
    })

    expect(result.error).toBeUndefined()
    const lastCall = vi.mocked(setDoc).mock.calls.at(-1)
    expect(lastCall).toBeDefined()
    const [, payload, options] = lastCall!
    expect(payload).toEqual({
      displayName: 'Nama Baru',
      bio: 'Suka musik malam',
      bannerColor: 'linear-gradient(135deg, #2A1748 0%, #7C4DFF 100%)',
      updatedAt: 'timestamp',
    })
    expect(payload).not.toHaveProperty('role')
    expect(payload).not.toHaveProperty('totalXp')
    expect(payload).not.toHaveProperty('level')
    expect(payload).not.toHaveProperty('photoUrl')
    expect(payload).not.toHaveProperty('devBadge')
    expect(payload).not.toHaveProperty('spotifyDisplayName')
    expect(options).toEqual({ merge: true })
    expect(store.getState().profile?.displayName).toBe('Nama Baru')
    expect(store.getState().profile?.bio).toBe('Suka musik malam')
  })
})
