import { invoke } from '@tauri-apps/api/core'

type DiscordPresenceInput = {
  title?: string
  artist?: string
  album?: string
  artworkUrl?: string
  isPlaying: boolean
  elapsedSec: number
  durationSec: number
}

/** Presence Discord bersifat best-effort; Rust mengabaikannya bila Discord tidak aktif. */
export function updateDiscordPresence(input: DiscordPresenceInput): Promise<void> {
  return invoke('update_discord_presence', {
    title: input.title ?? '',
    artist: input.artist ?? '',
    album: input.album ?? null,
    artworkUrl: input.artworkUrl ?? null,
    isPlaying: input.isPlaying,
    elapsedSec: Math.max(0, Math.floor(input.elapsedSec || 0)),
    durationSec: Math.max(0, Math.floor(input.durationSec || 0)),
  })
}

/** Bersihkan activity dan tutup koneksi IPC. */
export function clearDiscordPresence(): Promise<void> {
  return invoke('clear_discord_presence')
}
