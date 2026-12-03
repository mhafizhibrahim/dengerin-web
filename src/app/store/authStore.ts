import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { getSupabase, type SupabaseProfileRow } from '../lib/supabase'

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
  profile: AuthProfile | null
  status: AuthStatus
  syncStatus: SyncStatus
  lastSyncedAt: string | null
  syncError: string | null
  unsyncedCount: number
  initialize: () => Promise<void>
  signIn: (email: string, password: string) => Promise<{ error?: string }>
  signUp: (email: string, password: string, displayName: string) => Promise<{ error?: string }>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
  updateDisplayName: (displayName: string) => Promise<{ error?: string }>
  setSyncState: (patch: Partial<Pick<AuthState, 'syncStatus' | 'lastSyncedAt' | 'syncError' | 'unsyncedCount'>>) => void
}

function normalizeRole(role: unknown): 'user' | 'developer' {
  return role === 'developer' ? 'developer' : 'user'
}

function profileFromRow(row: SupabaseProfileRow | null, fallbackName?: string | null, fallbackEmail?: string | null): AuthProfile {
  const emailName = fallbackEmail?.split('@')[0]?.trim() || 'Pengguna soniv'
  return {
    displayName: row?.display_name?.trim() || fallbackName?.trim() || emailName,
    avatarUrl: row?.avatar_url?.trim() || '',
    role: normalizeRole(row?.role),
  }
}

async function ensureProfile(userId: string, email: string | null, displayName?: string) {
  const supabase = getSupabase()
  if (!supabase) return null
  const { data } = await supabase.from('profiles').select('id, display_name, avatar_url, role').eq('id', userId).maybeSingle()
  if (data) return data as SupabaseProfileRow
  const fallbackName = displayName?.trim() || email?.split('@')[0]?.trim() || 'Pengguna soniv'
  const { data: inserted } = await supabase.from('profiles').upsert({
    id: userId,
    display_name: fallbackName,
    avatar_url: '',
  }, { onConflict: 'id' }).select('id, display_name, avatar_url, role').maybeSingle()
  return (inserted as SupabaseProfileRow | null) ?? null
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      userId: null,
      email: null,
      profile: null,
      status: 'loading',
      syncStatus: 'idle',
      lastSyncedAt: null,
      syncError: null,
      unsyncedCount: 0,

      initialize: async () => {
        const supabase = getSupabase()
        if (!supabase) {
          set({ status: 'guest', userId: null, email: null, profile: null, syncStatus: 'auth-missing' })
          return
        }
        set({ status: 'loading' })
        const { data } = await supabase.auth.getSession()
        const session = data.session
        if (!session?.user) {
          set({ status: 'guest', userId: null, email: null, profile: null, syncStatus: 'idle' })
          return
        }
        const row = await ensureProfile(session.user.id, session.user.email ?? null, session.user.user_metadata?.display_name as string | undefined)
        set({
          status: 'authenticated',
          userId: session.user.id,
          email: session.user.email ?? null,
          profile: profileFromRow(row, session.user.user_metadata?.display_name as string | undefined, session.user.email ?? null),
          syncStatus: 'idle',
        })

        supabase.auth.onAuthStateChange(async (_event, nextSession) => {
          if (!nextSession?.user) {
            set({ status: 'guest', userId: null, email: null, profile: null, syncStatus: 'idle', syncError: null, unsyncedCount: 0 })
            return
          }
          const nextRow = await ensureProfile(nextSession.user.id, nextSession.user.email ?? null, nextSession.user.user_metadata?.display_name as string | undefined)
          set({
            status: 'authenticated',
            userId: nextSession.user.id,
            email: nextSession.user.email ?? null,
            profile: profileFromRow(nextRow, nextSession.user.user_metadata?.display_name as string | undefined, nextSession.user.email ?? null),
          })
        })
      },

      signIn: async (email, password) => {
        const supabase = getSupabase()
        if (!supabase) return { error: 'Supabase belum dikonfigurasi.' }
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (error) return { error: error.message }
        await get().refreshProfile()
        return {}
      },

      signUp: async (email, password, displayName) => {
        const supabase = getSupabase()
        if (!supabase) return { error: 'Supabase belum dikonfigurasi.' }
        const cleanName = displayName.trim() || email.split('@')[0]?.trim() || 'Pengguna soniv'
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { display_name: cleanName } },
        })
        if (error) return { error: error.message }
        if (data.user) await ensureProfile(data.user.id, data.user.email ?? email, cleanName)
        await get().refreshProfile()
        return {}
      },

      signOut: async () => {
        const supabase = getSupabase()
        if (supabase) await supabase.auth.signOut()
        set({ status: 'guest', userId: null, email: null, profile: null, syncStatus: 'idle', syncError: null, unsyncedCount: 0 })
      },

      refreshProfile: async () => {
        const supabase = getSupabase()
        const userId = get().userId
        if (!supabase || !userId) return
        const { data } = await supabase.from('profiles').select('id, display_name, avatar_url, role').eq('id', userId).maybeSingle()
        if (data) set({ profile: profileFromRow(data as SupabaseProfileRow, get().profile?.displayName, get().email) })
      },

      updateDisplayName: async (displayName) => {
        const supabase = getSupabase()
        const userId = get().userId
        if (!supabase || !userId) return { error: 'Akun belum aktif.' }
        const clean = displayName.trim().slice(0, 60)
        if (!clean) return { error: 'Nama tampilan tidak boleh kosong.' }
        const { error } = await supabase.from('profiles').update({ display_name: clean }).eq('id', userId)
        if (error) return { error: error.message }
        set((state) => ({ profile: state.profile ? { ...state.profile, displayName: clean } : state.profile }))
        return {}
      },

      setSyncState: (patch) => set(patch),
    }),
    {
      name: 'soniv-auth-ui-v1',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        lastSyncedAt: state.lastSyncedAt,
      }),
    },
  ),
)
