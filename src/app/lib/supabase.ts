import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? ''
const key = (
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)
  || (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)
  || ''
).trim()

export const supabaseConfigured = Boolean(url && key)

let client: SupabaseClient | null = null

export function getSupabase(): SupabaseClient | null {
  if (!supabaseConfigured) return null
  if (client) return client
  client = createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  })
  return client
}

export type SupabaseProfileRow = {
  id: string
  display_name: string | null
  avatar_url: string | null
  role: 'user' | 'developer' | string | null
  created_at?: string
  updated_at?: string
}

export type SupabaseListeningEventRow = {
  user_id?: string
  client_event_id: string
  device_type: string
  device_name: string
  track_id: string
  title: string
  artist: string
  artwork: string | null
  video_id: string | null
  duration_sec: number
  listened_sec: number
  audio_source: string
  played_at: string
  is_mock: boolean
  created_at?: string
  updated_at?: string
}
