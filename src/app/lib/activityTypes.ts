export type ActivityDeviceType = 'pc' | 'android' | 'web'
export type ActivityAudioSource = 'online' | 'local' | 'offline'

export interface ListeningEvent {
  clientEventId: string
  deviceType: ActivityDeviceType
  deviceName: string
  trackId: string
  title: string
  artist: string
  artwork: string
  videoId: string
  durationSec: number
  listenedSec: number
  audioSource: ActivityAudioSource
  playedAt: string
  isMock: boolean
  synced: boolean
  updatedAt?: string
}

export interface ActivityPayload {
  events: ListeningEvent[]
  updatedAt?: string
}

export interface ActivitySyncResult {
  pushed: number
  pulled: number
  merged: number
  unsynced: number
  lastSyncedAt: string | null
}
