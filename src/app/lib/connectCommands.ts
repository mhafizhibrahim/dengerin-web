import type {
  ApiTrack,
  ConnectOutputTarget,
  ConnectSessionCommand,
  ConnectSessionPlaylist,
  ConnectSessionTrack,
  ConnectRepeatMode,
} from '../../../shared/types'
import { importSpotifyPlaylist } from './api'
import { importedTracks } from './spotify'
import { selectCurrentTrack, usePlayerStore } from '../store/playerStore'
import { audioEngine } from '../player/audioEngine'

/** Potong payload agar tetap di bawah batas dokumen/HTTP sesi (64 KB). */
export function toSessionTrack(item: ApiTrack): ConnectSessionTrack {
  return {
    id: (item.localId || item.videoId || item.id).slice(0, 120),
    videoId: (item.videoId ?? '').slice(0, 60),
    title: item.title.slice(0, 140),
    artist: item.artist.slice(0, 100),
    coverUrl: (item.coverUrl || item.thumbnail || '').slice(0, 240),
    duration: item.duration || 0,
    source: item.localId ? 'local' : item.offlineReady ? 'offline' : 'online',
  }
}

export function sessionSnapshot() {
  const state = usePlayerStore.getState()
  const track = selectCurrentTrack(state)
  const engineTime = audioEngine.getCurrentTime()
  const positionSec = Number.isFinite(engineTime) ? engineTime : state.currentTime
  return {
    hostName: state.connectHostName,
    outputTarget: state.connectOutputTarget,
    positionSec,
    isPlaying: state.isPlaying,
    shuffle: state.shuffle,
    repeat: state.repeat,
    volume: state.volume,
    queue: state.queue.slice(0, 40).map(toSessionTrack),
    playlists: state.playlists.slice(0, 20).map<ConnectSessionPlaylist>((playlist) => ({
      id: playlist.id.slice(0, 120),
      name: playlist.name.slice(0, 140),
      coverUrl: (playlist.coverUrl || playlist.tracks[0]?.coverUrl || playlist.tracks[0]?.thumbnail || '').slice(0, 240),
      trackCount: playlist.tracks.length,
    })),
    track: track ? toSessionTrack(track) : null,
  }
}

export type ConnectCommandExtras = {
  track?: ConnectSessionTrack | null
  playlistId?: string
  shuffle?: boolean
  repeat?: ConnectRepeatMode
  output?: ConnectOutputTarget
  spotify?: ConnectSessionCommand['spotify']
}

/** Bangun perintah dengan id unik; dipakai jalur LAN (HTTP) dan cloud. */
export function createConnectCommand(
  type: ConnectSessionCommand['type'],
  value?: number,
  extras?: ConnectCommandExtras,
): ConnectSessionCommand {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type,
    ...(typeof value === 'number' ? { value } : {}),
    ...(extras ?? {}),
  }
}

/**
 * Terapkan perintah ponsel ke pemutar desktop. Fungsi murni terhadap store;
 * tidak melakukan I/O sehingga aman dipakai dari jalur HTTP maupun Firestore.
 */
export function applyConnectCommand(command: ConnectSessionCommand): void {
  const state = usePlayerStore.getState()
  if (command.type === 'play') state.setPlaying(true)
  else if (command.type === 'pause') state.setPlaying(false)
  else if (command.type === 'next') state.next()
  else if (command.type === 'prev') state.previous()
  else if (command.type === 'seek') state.seek(command.value ?? 0)
  else if (command.type === 'shuffle' && typeof command.shuffle === 'boolean') state.setShuffle(command.shuffle)
  else if (command.type === 'repeat' && command.repeat) state.setRepeat(command.repeat)
  else if (command.type === 'volume' && typeof command.value === 'number') state.setVolume(command.value)
  else if (command.type === 'output' && command.output) {
    // Posisi ikut dikirim saat pindah output supaya suara lanjut di detik yang sama.
    if (typeof command.value === 'number' && Number.isFinite(command.value)) state.seek(command.value)
    // Ponsel sudah berhenti lebih dulu sebelum mengirim perintah ini.
    state.setConnectOutputHold(false)
    state.setConnectOutputTarget(command.output)
  } else if (command.type === 'playTrack' && command.track) {
    const track = command.track
    state.playTrack({
      id: track.id || track.videoId,
      title: track.title,
      artist: track.artist,
      artists: [track.artist],
      duration: track.duration,
      thumbnail: track.coverUrl,
      coverUrl: track.coverUrl,
      videoId: track.videoId || undefined,
    })
  } else if (command.type === 'playPlaylist' && command.playlistId) {
    const playlist = state.playlists.find((item) => item.id === command.playlistId)
    if (playlist?.tracks.length) {
      state.playQueue(playlist.tracks, 0, { name: playlist.name, path: `/app/playlist/${playlist.id}` })
    }
  } else if (command.type === 'importPlaylist' && command.spotify) {
    const spotify = command.spotify
    const save = (playlist: {
      id: string
      name: string
      coverUrl?: string
      description?: string
      tracks: Array<{ title: string; artist: string; durationMs: number; coverUrl: string }>
    }) => {
      usePlayerStore.getState().addImportedPlaylist({
        id: `spotify-${playlist.id}`,
        name: playlist.name,
        tracks: importedTracks({
          id: playlist.id,
          name: playlist.name,
          coverUrl: playlist.coverUrl ?? '',
          description: playlist.description,
          source: 'spotify_import',
          tracks: playlist.tracks,
        }),
        createdAt: Date.now(),
        source: 'spotify_import',
        spotifyId: playlist.id,
        coverUrl: playlist.coverUrl,
        description: playlist.description,
      })
    }
    if (spotify.url) {
      // Payload tetap kecil: desktop yang mengunduh detail playlist dari tautan.
      void importSpotifyPlaylist(spotify.url).then(save).catch(() => {})
    } else if (spotify.id && spotify.name && spotify.tracks?.length) {
      save({
        id: spotify.id,
        name: spotify.name,
        coverUrl: spotify.coverUrl,
        description: spotify.description,
        tracks: spotify.tracks,
      })
    }
  }
}
