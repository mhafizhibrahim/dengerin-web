import { useEffect, useRef, useState } from 'react'
import type { ConnectSpotifyImport, SpotifyPlaylist } from '../../../shared/types'
import { clearConnectCommand, fetchConnectSession, importSpotifyPlaylist, isDesktopApp, isOffline, isOfflineLikeError, updateConnectSession, warmStreamMetadata } from '../lib/api'
import { discordArtworkFor } from '../lib/artwork'
import { clearDiscordPresence, updateDiscordPresence } from '../lib/discord'
import { importedTracks, trackNeedsResolve } from '../lib/spotify'
import { recordListeningEvent } from '../store/activityStore'
import { shouldRecordListening } from '../lib/activityEvents'
import { flushPlayerPersistence, selectCurrentTrack, usePlayerStore } from '../store/playerStore'
import { audioEngine } from './audioEngine'
import { connectPollDelayMs, resetConnectPollingStatus, setConnectPollingStatus } from './connectPolling'
import { resetResolveFailures, tryResolve } from './resolveTrack'

const SAVE_MS = 12_000
const DISCORD_SEEK_DEBOUNCE_MS = 800
const DISCORD_IDLE_MS = 120_000
const CHANNEL_NAME = 'soniv-playback-sync'

function saveResumePosition(): void {
  const state = usePlayerStore.getState()
  const track = selectCurrentTrack(state)
  if (!track) return
  const audio = audioEngine.getCurrentTime()
  const next = Number.isFinite(audio) ? audio : state.currentTime
  if (next >= 0) {
    state.setResumeTime(next)
    flushPlayerPersistence()
  }
}

function sendDiscordPresence(artworkUrl: string | undefined): void {
  const state = usePlayerStore.getState()
  const track = selectCurrentTrack(state)
  void updateDiscordPresence({
    title: track?.title,
    artist: track?.artist,
    album: track?.album,
    artworkUrl,
    isPlaying: state.isPlaying,
    elapsedSec: state.currentTime,
    durationSec: state.duration || track?.duration || 0,
  }).catch(() => {})
}

function pushDiscordPresence(): void {
  if (!isDesktopApp) return
  const track = selectCurrentTrack(usePlayerStore.getState())
  if (!track) {
    sendDiscordPresence(undefined)
    return
  }

  const artwork = discordArtworkFor(track)
  sendDiscordPresence(artwork.immediate || undefined)
  if (!artwork.deferred) return

  const trackId = track.id
  void artwork.deferred.then((url) => {
    if (!url) return
    const latest = usePlayerStore.getState()
    if (!latest.discordRpcEnabled || selectCurrentTrack(latest)?.id !== trackId) return
    sendDiscordPresence(url)
  })
}

function deviceName(): string {
  if (isDesktopApp) return 'soniv PC (Windows)'
  if (typeof navigator === 'undefined') return 'soniv Web'
  const ua = navigator.userAgent
  if (/Android/i.test(ua)) return 'soniv Android'
  if (/iPhone|iPad|iPod/i.test(ua)) return 'soniv iOS'
  return 'soniv Web'
}

export default function AudioBridge() {
  const trackId = usePlayerStore((state) => state.queue[state.index]?.id)
  const trackVideoId = usePlayerStore((state) => state.queue[state.index]?.videoId ?? '')
  const quality = usePlayerStore((state) => state.quality)
  const discordRpcEnabled = usePlayerStore((state) => state.discordRpcEnabled)
  const isPlaying = usePlayerStore((state) => state.isPlaying)
  const seekToken = usePlayerStore((state) => state.seekToken)
  const duration = usePlayerStore((state) => state.duration)
  const volume = usePlayerStore((state) => state.volume)
  const muted = usePlayerStore((state) => state.muted)
  const eqEnabled = usePlayerStore((state) => state.eqEnabled)
  const eqPreset = usePlayerStore((state) => state.eqPreset)
  const eqBands = usePlayerStore((state) => state.eqBands)
  const crossfadeEnabled = usePlayerStore((state) => state.crossfadeEnabled)
  const crossfadeSeconds = usePlayerStore((state) => state.crossfadeSeconds)
  const sleepTimerMode = usePlayerStore((state) => state.sleepTimerMode)
  const sleepTimerEndAt = usePlayerStore((state) => state.sleepTimerEndAt)
  const connectCode = usePlayerStore((state) => state.connectCode)
  const connectOutputTarget = usePlayerStore((state) => state.connectOutputTarget)
  const connectOutputHold = usePlayerStore((state) => state.connectOutputHold)
  const connectSinkId = usePlayerStore((state) => state.connectSinkId)
  const [networkToken, setNetworkToken] = useState(0)
  const listenRef = useRef({ sessionId: '', trackId: '', listenedSec: 0, lastAt: 0, recorded: false, startedAt: '' })
  const resolvedTrackRef = useRef('')

  useEffect(() => {
    const refresh = () => {
      // Koneksi kembali: penanda gagal lama tidak boleh menahan lagu.
      resetResolveFailures()
      setNetworkToken((value) => value + 1)
    }
    window.addEventListener('online', refresh)
    window.addEventListener('offline', refresh)
    return () => {
      window.removeEventListener('online', refresh)
      window.removeEventListener('offline', refresh)
    }
  }, [])

  useEffect(() => {
    audioEngine.attach()
    return () => audioEngine.detach(true)
  }, [])

  useEffect(() => {
    let cancelled = false
    const state = usePlayerStore.getState()
    const track = state.queue[state.index] ?? null
    if (listenRef.current.trackId !== (track?.id ?? '')) {
      listenRef.current = { sessionId: `${track?.id ?? 'none'}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`, trackId: track?.id ?? '', listenedSec: 0, lastAt: 0, recorded: false, startedAt: new Date().toISOString() }
    }
    if (!track) {
      audioEngine.loadCurrent()
      return () => { cancelled = true }
    }
    if (resolvedTrackRef.current !== track.id) {
      // Antrean/lagu berganti: kegagalan lama tidak relevan lagi.
      resolvedTrackRef.current = track.id
      resetResolveFailures()
    }
    if ((state.isPlaying || state.resumePending) && !audioEngine.matchesCurrent(track)) audioEngine.markLoadingPending()
    if (isOffline() && !track.localId && !track.offlineReady) {
      audioEngine.holdForOffline()
      return () => { cancelled = true }
    }
    const warm = (candidate: typeof track) => {
      const id = candidate.localId ? '' : (candidate.videoId || candidate.id)
      if (!id || candidate.localId || candidate.offlineReady) return
      void warmStreamMetadata(id, quality, { title: candidate.title, artist: candidate.artist, duration: candidate.duration })
    }
    void tryResolve(track).then((outcome) => {
      if (cancelled) return
      if (outcome.offline) {
        audioEngine.holdForOffline()
        return
      }
      if (!outcome.ok || trackNeedsResolve(outcome.track)) {
        audioEngine.notifyUnplayable(track.id)
        return
      }
      // Deterministik: begitu sumber siap (termasuk cache hit), pasang & mainkan.
      const latest = usePlayerStore.getState()
      const active = latest.queue[latest.index] ?? null
      if (!active || active.id !== track.id) return
      audioEngine.loadCurrent()
      warm(outcome.track)
    }).catch((error) => {
      if (cancelled) return
      if (isOfflineLikeError(error)) {
        audioEngine.holdForOffline()
        return
      }
      audioEngine.notifyUnplayable(track.id)
    })
    return () => { cancelled = true }
  }, [trackId, trackVideoId, quality, networkToken])

  useEffect(() => {
    audioEngine.setPlaying(isPlaying)
  }, [isPlaying])

  useEffect(() => {
    if (!isDesktopApp) return
    if (!discordRpcEnabled) {
      void clearDiscordPresence().catch(() => {})
      return
    }
    pushDiscordPresence()
  }, [discordRpcEnabled, isPlaying, trackId, duration])

  useEffect(() => {
    if (!isDesktopApp || !discordRpcEnabled || isPlaying) return
    const timer = window.setTimeout(() => {
      const state = usePlayerStore.getState()
      if (!state.isPlaying && state.discordRpcEnabled) {
        void clearDiscordPresence().catch(() => {})
      }
    }, DISCORD_IDLE_MS)
    return () => window.clearTimeout(timer)
  }, [discordRpcEnabled, isPlaying, trackId])

  useEffect(() => {
    audioEngine.seekTo(usePlayerStore.getState().currentTime)
  }, [seekToken])

  useEffect(() => {
    if (!isDesktopApp || !discordRpcEnabled) return
    const timer = window.setTimeout(pushDiscordPresence, DISCORD_SEEK_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [seekToken, discordRpcEnabled])

  useEffect(() => {
    audioEngine.applyVolume()
  }, [volume, muted, connectOutputTarget, connectOutputHold])

  useEffect(() => {
    if (!connectOutputHold) return
    // Jaring aman: desktop tidak boleh bisu selamanya bila ponsel menghilang.
    const timer = window.setTimeout(() => {
      usePlayerStore.getState().setConnectOutputHold(false)
    }, 5000)
    return () => window.clearTimeout(timer)
  }, [connectOutputHold])

  useEffect(() => {
    void audioEngine.applyOutputSink()
  }, [connectSinkId])

  useEffect(() => {
    audioEngine.applyAudioSettings()
  }, [eqEnabled, eqPreset, eqBands, crossfadeEnabled, crossfadeSeconds, sleepTimerMode, sleepTimerEndAt])

  useEffect(() => {
    const interval = window.setInterval(() => {
      const state = usePlayerStore.getState()
      const track = selectCurrentTrack(state)
      const listen = listenRef.current
      if (!track || !state.isPlaying || state.isLoading) {
        listen.lastAt = 0
        return
      }
      if (listen.trackId !== track.id) return
      const nowMs = Date.now()
      if (listen.lastAt > 0) {
        const delta = Math.max(0, Math.min(2, (nowMs - listen.lastAt) / 1000))
        listen.listenedSec += delta
      }
      listen.lastAt = nowMs
      const durationSec = Math.max(0, Math.round(state.duration || track.duration || 0))
      if (!listen.recorded && shouldRecordListening(listen.listenedSec, durationSec)) {
        listen.recorded = true
        recordListeningEvent({
          trackId: track.localId || track.videoId || track.id,
          title: track.title,
          artist: track.artist,
          artwork: track.coverUrl || track.thumbnail || '',
          videoId: track.videoId || '',
          durationSec,
          listenedSec: Math.round(listen.listenedSec),
          audioSource: track.localId ? 'local' : track.offlineReady ? 'offline' : 'online',
          playedAt: listen.startedAt || new Date().toISOString(),
          deviceType: isDesktopApp ? 'pc' : 'web',
          deviceName: deviceName(),
        })
      }
    }, 1000)
    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    if (!/^\d{6}$/.test(connectCode)) {
      resetConnectPollingStatus()
      return
    }
    let cancelled = false
    let inFlight = false
    let failures = 0
    let timer = 0
    let wakeRequested = false
    let lastCommandId = ''

    const receiverActive = () => Boolean(usePlayerStore.getState().connectReceiverName)
    const isHidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden'

    const applyCommand = (command: {
      id: string
      type: string
      value?: number
      track?: { id: string; videoId: string; title: string; artist: string; coverUrl: string; duration: number } | null
      playlistId?: string
      shuffle?: boolean
      repeat?: 'off' | 'all' | 'one'
      output?: 'host' | 'phone'
      spotify?: ConnectSpotifyImport
    }) => {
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
      }
      else if (command.type === 'playTrack' && command.track) {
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
        const save = (playlist: SpotifyPlaylist) => {
          usePlayerStore.getState().addImportedPlaylist({
            id: `spotify-${playlist.id}`,
            name: playlist.name,
            tracks: importedTracks(playlist),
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
            coverUrl: spotify.coverUrl ?? '',
            description: spotify.description,
            source: 'spotify_import',
            tracks: spotify.tracks,
          })
        }
      }
    }

    function schedule(delay: number): void {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => { void publish() }, delay)
    }

    async function publish(): Promise<void> {
      if (cancelled || inFlight) return
      inFlight = true
      try {
        const state = usePlayerStore.getState()
        const track = selectCurrentTrack(state)
        const engineTime = audioEngine.getCurrentTime()
        const positionSec = Number.isFinite(engineTime) ? engineTime : state.currentTime
        // Payload sesi dijaga ringkas: backend menolak body di atas 64 KB.
        const toSessionTrack = (item: (typeof state.queue)[number]) => ({
          id: item.id.slice(0, 120),
          videoId: (item.videoId ?? '').slice(0, 60),
          title: item.title.slice(0, 140),
          artist: item.artist.slice(0, 100),
          coverUrl: (item.coverUrl || item.thumbnail || '').slice(0, 240),
          duration: item.duration || 0,
        })
        await updateConnectSession({
          code: connectCode,
          hostName: state.connectHostName,
          outputTarget: state.connectOutputTarget,
          positionSec,
          isPlaying: state.isPlaying,
          shuffle: state.shuffle,
          repeat: state.repeat,
          volume: state.volume,
          queue: state.queue.slice(0, 40).map(toSessionTrack),
          playlists: state.playlists.slice(0, 20).map((playlist) => ({
            id: playlist.id.slice(0, 120),
            name: playlist.name.slice(0, 140),
            coverUrl: (playlist.coverUrl || playlist.tracks[0]?.coverUrl || playlist.tracks[0]?.thumbnail || '').slice(0, 240),
            trackCount: playlist.tracks.length,
          })),
          track: track ? {
            id: track.id,
            videoId: track.videoId ?? '',
            title: track.title,
            artist: track.artist,
            coverUrl: track.coverUrl || track.thumbnail || '',
            duration: track.duration || state.duration || 0,
          } : null,
        })

        const response = await fetchConnectSession(connectCode)
        const session = response.session
        if (cancelled || !session) return
        const latest = usePlayerStore.getState()
        if (session.receiverName !== latest.connectReceiverName) {
          latest.setConnectReceiverName(session.receiverName)
        }
        if (session.outputTarget !== latest.connectOutputTarget) {
          latest.setConnectOutputTarget(session.outputTarget)
        }
        // Jangan bunyikan desktop sampai ponsel mengaku sudah berhenti.
        if (latest.connectOutputHold && (!session.receiverName || session.receiverOutput === 'host')) {
          latest.setConnectOutputHold(false)
        }
        const command = session.command
        if (command && command.id !== lastCommandId) {
          lastCommandId = command.id
          applyCommand(command)
          void clearConnectCommand(connectCode).catch(() => {})
        }
        failures = 0
        const hiddenPaused = isHidden() && !receiverActive()
        setConnectPollingStatus({
          phase: hiddenPaused ? 'paused' : 'active',
          failures: 0,
          nextDelayMs: connectPollDelayMs(0, { hidden: hiddenPaused, receiverActive: receiverActive() }),
          lastSuccessAt: Date.now(),
          lastError: '',
        })
      } catch (error) {
        if (cancelled) return
        failures += 1
        const hiddenPaused = isHidden() && !receiverActive()
        setConnectPollingStatus({
          phase: hiddenPaused ? 'paused' : 'backoff',
          failures,
          nextDelayMs: connectPollDelayMs(failures, { hidden: hiddenPaused, receiverActive: receiverActive() }),
          lastError: error instanceof Error ? error.message : 'Gagal menghubungi backend.',
        })
      } finally {
        inFlight = false
        if (cancelled) return
        const hiddenPaused = isHidden() && !receiverActive()
        const delay = connectPollDelayMs(failures, { hidden: hiddenPaused, receiverActive: receiverActive() })
        setConnectPollingStatus({
          phase: hiddenPaused ? 'paused' : failures > 0 ? 'backoff' : 'active',
          failures,
          nextDelayMs: delay,
        })
        if (wakeRequested) {
          wakeRequested = false
          schedule(0)
        } else {
          schedule(delay)
        }
      }
    }

    function wake(): void {
      if (cancelled) return
      if (inFlight) {
        wakeRequested = true
        return
      }
      window.clearTimeout(timer)
      void publish()
    }

    const onVisibility = () => {
      if (cancelled) return
      if (document.visibilityState === 'visible') {
        wake()
        return
      }
      if (inFlight || receiverActive()) return
      const delay = connectPollDelayMs(failures, { hidden: true, receiverActive: false })
      setConnectPollingStatus({ phase: 'paused', failures, nextDelayMs: delay })
      window.clearTimeout(timer)
      schedule(delay)
    }

    void publish()
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('online', wake)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('online', wake)
      resetConnectPollingStatus()
    }
  }, [connectCode])

  useEffect(() => {
    if (!isPlaying) return
    const timer = window.setInterval(saveResumePosition, SAVE_MS)
    return () => window.clearInterval(timer)
  }, [isPlaying, trackId])

  useEffect(() => {
    const onPause = () => saveResumePosition()
    const onPageHide = () => saveResumePosition()
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') saveResumePosition()
    }
    window.addEventListener('soniv:save-resume', onPause)
    window.addEventListener('pagehide', onPageHide)
    window.addEventListener('beforeunload', onPageHide)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('soniv:save-resume', onPause)
      window.removeEventListener('pagehide', onPageHide)
      window.removeEventListener('beforeunload', onPageHide)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return
    const tabId = `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
    const channel = new BroadcastChannel(CHANNEL_NAME)
    const onMessage = (event: MessageEvent<{ type?: string; sender?: string }>) => {
      if (event.data?.type !== 'play' || event.data.sender === tabId) return
      const state = usePlayerStore.getState()
      if (state.isPlaying) {
        saveResumePosition()
        state.setPlaying(false)
      }
    }
    channel.addEventListener('message', onMessage)
    if (isPlaying) channel.postMessage({ type: 'play', sender: tabId })
    return () => {
      channel.removeEventListener('message', onMessage)
      channel.close()
    }
  }, [isPlaying])

  return null
}
