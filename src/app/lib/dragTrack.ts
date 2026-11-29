import type { DragEvent } from 'react'
import type { ApiTrack as Track } from '../../../shared/types'

export const TRACK_DRAG_TYPE = 'application/x-dengerin-track'

/** Payload drag lintas komponen: baris tabel → item playlist di sidebar. */
export function setDraggedTrack(event: DragEvent, track: Track): void {
  event.dataTransfer.effectAllowed = 'copy'
  event.dataTransfer.setData(TRACK_DRAG_TYPE, JSON.stringify(track))
  event.dataTransfer.setData('text/plain', `${track.title} — ${track.artist}`)
}

export function hasDraggedTrack(event: DragEvent): boolean {
  return Array.from(event.dataTransfer.types).includes(TRACK_DRAG_TYPE)
}

export function readDraggedTrack(event: DragEvent): Track | null {
  const raw = event.dataTransfer.getData(TRACK_DRAG_TYPE)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<Track>
    if (typeof parsed.id !== 'string' || typeof parsed.title !== 'string' || typeof parsed.artist !== 'string') return null
    return {
      id: parsed.id,
      title: parsed.title,
      artist: parsed.artist,
      artists: Array.isArray(parsed.artists) ? parsed.artists : [parsed.artist],
      duration: typeof parsed.duration === 'number' ? parsed.duration : 0,
      thumbnail: typeof parsed.thumbnail === 'string' ? parsed.thumbnail : '',
      videoId: typeof parsed.videoId === 'string' ? parsed.videoId : undefined,
      coverUrl: typeof parsed.coverUrl === 'string' ? parsed.coverUrl : undefined,
      channelId: typeof parsed.channelId === 'string' ? parsed.channelId : undefined,
      source: typeof parsed.source === 'string' ? parsed.source : undefined,
    }
  } catch {
    return null
  }
}
