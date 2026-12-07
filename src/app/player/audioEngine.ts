import {
  EQ_BAND_FREQUENCIES,
  EQ_PRESETS,
  type AudioQuality,
} from '../../../shared/types'
import { isDesktopApp, isOffline, localStreamPath, offlineStreamPath, streamPath, warmStreamMetadata } from '../lib/api'
import { openQuickSearch, openShortcutGuide } from '../lib/modalEvents'
import { isPlayableId, trackNeedsResolve } from '../lib/spotify'
import { selectCurrentTrack, selectNextIndex, usePlayerStore } from '../store/playerStore'
import { installMediaActions, removeMediaActions, syncMediaMetadata, syncMediaPosition, syncMediaState } from './mediaSession'
import { publishPlaybackProgress, resetPlaybackProgress } from './playbackProgress'
import { ensureResolved, tryResolve } from './resolveTrack'

type Cleanup = () => void
type Track = ReturnType<typeof selectCurrentTrack>

interface Crossfade {
  from: HTMLAudioElement
  to: HTMLAudioElement
  key: string
  startedAt: number
  durationMs: number
  /** Indeks antrean yang sudah dipilih saat transisi dimulai. */
  nextIndex: number
}

const SLEEP_FADE_MS = 2000
/** Store Zustand dipersistenkan; progres ditulis hanya pada laju rendah. */
const STORE_TIME_INTERVAL_MS = 12_000
/**
 * Ambang aman sebelum UI menawarkan Coba Lagi / Lewati. Timer ini hanya
 * memberi status ramah dan tidak pernah menghentikan stream yang sehat.
 */
const LOAD_GUARD_MS = 18_000
/**
 * Di ekor lagu, `timeupdate` bisa berhenti tanpa `ended` (stream terpotong
 * atau rentang hulu menolak byte terakhir). Watchdog ini hanya mengamati
 * posisi dan tidak pernah menyentuh stream yang masih maju.
 */
const TAIL_WATCHDOG_MS = 2_800
/** Jeda antar percobaan saat sumber lagu benar-benar gagal. */
const FAILURE_BACKOFF_MS = 1_600
/** Batas kegagalan beruntun sebelum antrean dihentikan dengan Coba Lagi. */
const MAX_CONSECUTIVE_FAILURES = 3

const AUDIO_DEBUG = (() => {
  try {
    if (import.meta.env.DEV) return true
    return typeof window !== 'undefined' && window.localStorage.getItem('soniv:audio-debug') === '1'
  } catch {
    return Boolean(import.meta.env.DEV)
  }
})()

/**
 * Satu graf Web Audio dipakai dua elemen audio: satu lagu aktif dan satu
 * elemen cadangan untuk crossfade. Rantai sinyalnya:
 *
 *   audio aktif / cadangan → Gain per lagu → 5 BiquadFilter → Gain utama → output
 *
 * Master gain membawa volume pengguna dan fade timer tidur; gain per lagu
 * hanya dipakai untuk menyilangkan dua lagu. Semua sumber tetap memakai
 * `/api/stream` dengan HTTP 206, sehingga tidak ada byte audio yang diunduh
 * penuh atau disimpan di memori.
 */
export class AudioEngine {
  private audio: HTMLAudioElement | null = null
  private partner: HTMLAudioElement | null = null
  private refCount = 0
  private token = 0
  private resumeAt = 0
  private recordedHistory = new Set<string>()
  private resolvingNext = new Set<string>()
  private listenedMs = 0
  private lastTime = 0
  private lastStoredTimeAt = 0
  private cleanups: Cleanup[] = []
  private pendingLoadKey = ''
  private bound = new Set<HTMLAudioElement>()
  private playPending: Promise<void> | null = null
  /** Pemulihan hanya dipakai pada error media nyata, bukan waiting/stalled. */
  private recoveryTimer: number | null = null
  private recoveryAttempts = new Map<string, number>()
  private recoveryExcludes = new Map<string, string[]>()
  private recovering = new Set<string>()
  private failureStreak = 0
  private lastFailureKey = ''
  private recoveryTrackId = ''
  /** Saat offline, lagu ditahan di tempatnya: tidak ada next() otomatis. */
  private offlineHeld = false
  /** Timer status "lambat" non-destruktif; dibersihkan pada setiap terminal. */
  private loadGuardTimer: number | null = null
  /** Generasi pemutaran; satu lagu hanya boleh maju sekali per generasi. */
  private playbackGeneration = 0
  private advancedGeneration = -1
  /** Watchdog ekor lagu; terpisah dari load guard yang hanya soal buffering. */
  private tailWatchTimer: number | null = null
  private tailWatchAnchor = 0

  private logTransition(
    event: 'load' | 'waiting' | 'stalled' | 'error' | 'recovered' | 'failed' | 'tail' | 'breaker',
    detail = '',
  ): void {
    if (!AUDIO_DEBUG) return
    try {
      const state = usePlayerStore.getState()
      const track = selectCurrentTrack(state)
      console.debug(`[soniv:audio] ${event}`, {
        track: track?.id ?? '',
        quality: state.quality,
        loading: state.isLoading,
        stalled: state.loadingStalled,
        ...(detail ? { detail } : {}),
      })
    } catch {
      // Logging tidak boleh mengganggu pemutaran.
    }
  }

  private clearLoadGuard(): void {
    if (this.loadGuardTimer !== null) {
      window.clearTimeout(this.loadGuardTimer)
      this.loadGuardTimer = null
    }
  }

  private clearTailWatchdog(): void {
    if (this.tailWatchTimer !== null) {
      window.clearTimeout(this.tailWatchTimer)
      this.tailWatchTimer = null
    }
    this.tailWatchAnchor = 0
  }

  /** Satu lagu hanya boleh memicu satu perpindahan, baik `ended` maupun watchdog. */
  private claimAdvance(): boolean {
    if (this.playbackGeneration === this.advancedGeneration) return false
    this.advancedGeneration = this.playbackGeneration
    return true
  }

  /**
   * Amati posisi ekor. Timer hanya dipasang saat lagu benar-benar berada di
   * 0,75 detik terakhir dan sedang berjalan; bila posisi maju, timer dipasang
   * ulang. `ended` normal tetap menjadi jalur utama.
   */
  private updateTailWatchdog(audio: HTMLAudioElement, state: ReturnType<typeof usePlayerStore.getState>): void {
    const duration = Number.isFinite(audio.duration) ? audio.duration : state.duration
    const remaining = duration - audio.currentTime
    const eligible = duration > 0
      && remaining <= 0.75
      && !audio.paused
      && !audio.seeking
      && !audio.ended
      && state.isPlaying
      && !this.transition
    if (!eligible) {
      this.clearTailWatchdog()
      return
    }
    if (this.tailWatchTimer !== null) return
    this.tailWatchAnchor = audio.currentTime
    const generation = this.playbackGeneration
    this.tailWatchTimer = window.setTimeout(() => {
      this.tailWatchTimer = null
      const latest = usePlayerStore.getState()
      const element = this.audio
      if (!element || generation !== this.playbackGeneration) return
      const total = Number.isFinite(element.duration) ? element.duration : latest.duration
      const left = total - element.currentTime
      if (!latest.isPlaying || element.paused || element.seeking || element.ended || this.transition) return
      if (total <= 0 || left > 0.75) return
      // Masih ada kemajuan: beri kesempatan `ended` normal.
      if (element.currentTime - this.tailWatchAnchor > 0.05) {
        this.updateTailWatchdog(element, latest)
        return
      }
      this.clearTailWatchdog()
      if (!this.claimAdvance()) return
      this.logTransition('tail', `watchdog t=${element.currentTime.toFixed(2)}/${total.toFixed(2)}`)
      this.finishTailPlayback(latest)
    }, TAIL_WATCHDOG_MS)
  }

  /** Tindakan akhir lagu yang dipakai bersama oleh `ended` dan watchdog. */
  private finishTailPlayback(state: ReturnType<typeof usePlayerStore.getState>): void {
    state.markTrackEnded()
    if (state.sleepTimerMode === 'end_of_track') {
      state.setPlaying(false)
      state.clearSleepTimer()
      return
    }
    state.next(true)
  }

  private holdCurrentTrack(trackId: string, message: string): void {
    const state = usePlayerStore.getState()
    if (selectCurrentTrack(state)?.id !== trackId) return
    if (this.recoveryTimer !== null) {
      window.clearTimeout(this.recoveryTimer)
      this.recoveryTimer = null
    }
    this.clearTailWatchdog()
    this.finishLoading()
    state.setLoading(false)
    state.setPlaybackError(message)
    state.setPlaying(false)
    this.logTransition('failed', 'resolve-hold')
  }

  /** Mulai timer status lambat sekali; tidak memotong stream yang sedang sehat. */
  private armLoadGuard(): void {
    if (this.loadGuardTimer !== null) return
    const token = this.token
    this.loadGuardTimer = window.setTimeout(() => {
      this.loadGuardTimer = null
      if (token !== this.token) return
      const state = usePlayerStore.getState()
      if (!state.isLoading) return
      if (this.isHoldingOffline()) return
      const audio = this.audio
      // Audio yang benar-benar mengalir tidak perlu dinyatakan macet.
      if (audio && !audio.paused && !audio.seeking && audio.readyState >= 3) return
      state.setLoadingStalled(true)
      this.logTransition('stalled', 'guard-timeout')
    }, LOAD_GUARD_MS)
  }

  private finishLoading(): void {
    this.clearLoadGuard()
    usePlayerStore.getState().setLoading(false)
  }

  private ctx: AudioContext | null = null
  /** Faktor timer tidur; berlaku ke speaker komputer dan stream ponsel. */
  private sleepGain: GainNode | null = null
  /** Volume komputer × mute × status output ponsel. */
  private localGain: GainNode | null = null
  /** Stream khusus ponsel; tidak terpengaruh volume/mute komputer. */
  private phoneGain: GainNode | null = null
  private phoneDest: MediaStreamAudioDestinationNode | null = null
  private remotePlaybackActive = false
  private analyser: AnalyserNode | null = null
  private filters: BiquadFilterNode[] = []
  private sources = new WeakMap<HTMLAudioElement, MediaElementAudioSourceNode>()
  private gains = new WeakMap<HTMLAudioElement, GainNode>()

  private transition: Crossfade | null = null
  private crossfadeTimer: number | null = null
  private crossfadeArmedKey = ''
  private sleepTimer: number | null = null
  private sleepFactor = 1

  private isHoldingOffline(): boolean {
    const track = selectCurrentTrack(usePlayerStore.getState())
    // Lagu lokal dan lagu yang sudah diunduh tetap bisa diputar tanpa jaringan.
    if (track && (track.localId || track.offlineReady)) return false
    return this.offlineHeld || isOffline()
  }

  /** Tahan spinner dan niat putar tanpa mengganti lagu atau membersihkan src. */
  holdForOffline(): void {
    this.offlineHeld = true
    this.clearLoadGuard()
    if (this.recoveryTimer !== null) {
      window.clearTimeout(this.recoveryTimer)
      this.recoveryTimer = null
    }
    const state = usePlayerStore.getState()
    if (state.isPlaying || state.resumePending || state.isLoading) state.setLoadingPhase('loading')
    else state.setLoading(false)
    syncMediaState(this.audio)
  }

  releaseOfflineHold(): void {
    this.offlineHeld = false
  }

  attach(): void {
    this.refCount += 1
    if (this.refCount > 1) return

    const audio = this.audio ?? new Audio()
    const partner = this.partner ?? new Audio()
    // Sumber desktop berada di origin lain (127.0.0.1:3001). Tanpa permintaan
    // CORS, Web Audio menganggap media tercemar dan keluarannya menjadi senyap.
    audio.crossOrigin = 'anonymous'
    partner.crossOrigin = 'anonymous'
    audio.preload = 'auto'
    partner.preload = 'auto'
    this.audio = audio
    this.partner = partner

    this.bindElement(audio)
    this.bindElement(partner)
    this.ensureContext(false)
    this.cleanups.push(this.installKeyboard())

    const onOffline = () => this.holdForOffline()
    const onOnline = () => {
      this.releaseOfflineHold()
      const state = usePlayerStore.getState()
      if (state.isPlaying || state.resumePending) {
        state.setLoadingPhase('loading')
        this.armLoadGuard()
      }
    }
    window.addEventListener('offline', onOffline)
    window.addEventListener('online', onOnline)
    this.cleanups.push(() => {
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('online', onOnline)
    })
    if (isOffline()) this.holdForOffline()

    installMediaActions()
    this.applyAudioSettings()
    this.applyVolume()
    void this.applyOutputSink()
    syncMediaState(audio)
    this.loadCurrent()
  }

  loadCurrent(): void {
    const state = usePlayerStore.getState()
    if (this.isHoldingOffline() && (state.isPlaying || state.resumePending)) {
      this.clearLoadGuard()
      state.setLoadingPhase('loading')
      syncMediaMetadata(selectCurrentTrack(state))
      return
    }
    const track = selectCurrentTrack(state)
    const id = this.mediaId(track)
    const loadKey = track && id ? `${track.id}:${id}:${state.quality}` : ''
    const source = track ? this.sourceFor(track, state.quality) : ''
    const currentSource = this.audio?.currentSrc || this.audio?.src || ''
    // Lagu yang sama sudah dimuat/dalam proses. Memuat ulang akan membatalkan
    // play() yang sedang berjalan dan membuat tombol tampak berhenti.
    if (loadKey && loadKey === this.pendingLoadKey && source && currentSource.includes(source)) {
      syncMediaMetadata(track)
      return
    }
    this.load(track, state.quality, state.isPlaying)
    syncMediaMetadata(track)
  }

  /** Dipakai AudioBridge agar commit crossfade tidak memicu spinner singkat. */
  matchesCurrent(track: Track): boolean {
    const state = usePlayerStore.getState()
    const id = this.mediaId(track)
    if (!track || !id || !this.audio) return false
    const source = this.sourceFor(track, state.quality)
    return this.pendingLoadKey === `${track.id}:${id}:${state.quality}`
      && (this.audio.currentSrc || this.audio.src).includes(source)
  }

  setPlaying(value: boolean): void {
    if (!this.audio) return
    if (value) {
      this.ensureContext(true)
      this.tickSleepTimer()
      if (this.isHoldingOffline()) {
        this.holdForOffline()
        syncMediaState(this.audio)
        return
      }
      this.ensureLoaded()
      void this.safePlay()
    } else {
      this.releaseOfflineHold()
      this.cancelCrossfade()
      this.token += 1
      this.playPending = null
      if (this.recoveryTimer !== null) {
        window.clearTimeout(this.recoveryTimer)
        this.recoveryTimer = null
      }
      window.dispatchEvent(new CustomEvent('soniv:save-resume'))
      this.audio.pause()
      this.finishLoading()
    }
    syncMediaState(this.audio)
  }

  getCurrentTime(): number {
    return this.audio?.currentTime ?? 0
  }

  /** Analyser untuk visualizer real-time; getter murni tanpa resume per frame. */
  getAudioAnalyser(): AnalyserNode | null {
    return this.analyser
  }

  /** Buat/pulihkan graf audio sekali saat play atau visualizer mulai aktif. */
  primeAudioGraph(): AnalyserNode | null {
    this.ensureContext(true)
    return this.analyser
  }

  /**
   * Siapkan cabang audio khusus ponsel. Idempoten: pemanggilan berulang
   * mengembalikan stream yang sama dan tidak pernah membuat
   * `MediaElementAudioSourceNode` kedua untuk elemen yang sama.
   */
  prepareRemoteAudioStream(): MediaStream | null {
    const ctx = this.ensureContext(true)
    if (!ctx || !this.phoneGain) return null
    if (!this.phoneDest) {
      try {
        const dest = ctx.createMediaStreamDestination()
        try {
          this.phoneGain.disconnect()
        } catch {
          // Belum tersambung ke apa pun; aman diabaikan.
        }
        this.phoneGain.connect(dest)
        this.phoneDest = dest
      } catch {
        this.phoneDest = null
        return null
      }
    }
    this.applyVolume()
    return this.phoneDest.stream
  }

  getRemoteAudioStream(): MediaStream | null {
    return this.phoneDest?.stream ?? null
  }

  /** Ponsel baru dianggap berbunyi setelah peer WebRTC benar-benar tersambung. */
  setRemotePlaybackActive(active: boolean): void {
    if (this.remotePlaybackActive === active) return
    this.remotePlaybackActive = active
    this.applyVolume()
  }

  /**
   * Jaring aman saat ponsel hilang di tengah lagu: hentikan pemutaran lebih
   * dulu, kembalikan output ke komputer, lalu beri tahu pengguna.
   */
  handleRemoteDisconnectFailsafe(): void {
    const state = usePlayerStore.getState()
    state.setPlaying(false)
    if (this.audio && !this.audio.paused) this.audio.pause()
    state.setConnectOutputHold(false)
    state.setConnectOutputTarget('host')
    this.remotePlaybackActive = false
    this.applyVolume()
    state.setConnectLinkState('disconnected')
    state.setConnectNotice('Ponsel terputus. Suara dikembalikan ke speaker komputer.')
  }

  /** Dipanggil bila resolve gagal/timeout: tahan lagu, tampilkan Coba Lagi. */
  notifyUnplayable(trackId: string): void {
    const state = usePlayerStore.getState()
    if (selectCurrentTrack(state)?.id !== trackId) return
    if (this.isHoldingOffline()) {
      this.holdForOffline()
      return
    }
    this.holdCurrentTrack(trackId, 'Sumber lagu ini belum bisa disiapkan.')
  }

  /** Jalur resolve eksternal (AudioBridge): tampilkan status resolving tanpa memblokir UI. */
  markLoadingPending(): void {
    usePlayerStore.getState().setLoadingPhase('resolving')
    this.armLoadGuard()
  }

  /** Dipicu tombol Coba Lagi: muat ulang lagu aktif tanpa menunggu pemulihan. */
  retryCurrentLoad(): void {
    const state = usePlayerStore.getState()
    const track = selectCurrentTrack(state)
    if (!track) return
    this.recoveryAttempts.delete(track.id)
    this.recoveryExcludes.delete(track.id)
    this.failureStreak = 0
    this.lastFailureKey = ''
    this.clearTailWatchdog()
    if (this.recoveryTimer !== null) {
      window.clearTimeout(this.recoveryTimer)
      this.recoveryTimer = null
    }
    // Batalkan token lama agar safePlay() pending tidak balapan dengan retry.
    this.token += 1
    this.playPending = null
    // Tombol Coba Lagi adalah niat memutar: jangan berhenti dalam keadaan pause.
    const autoplay = state.isPlaying || Boolean(state.playbackError)
    state.setPlaybackError(null)
    if (trackNeedsResolve(track)) {
      // Lagu impor butuh kandidat baru; resolusi lama tidak dipakai ulang.
      // Jangan nyalakan putar sebelum sumber benar-benar siap: elemen audio
      // masih menyimpan src lagu lama dan bisa memutar byte yang salah.
      state.setLoadingPhase('resolving')
      this.armLoadGuard()
      void tryResolve(track, { force: true }).then((outcome) => {
        const latest = usePlayerStore.getState()
        if (selectCurrentTrack(latest)?.id !== track.id) return
        if (outcome.offline) {
          this.holdForOffline()
          return
        }
        if (!outcome.ok || trackNeedsResolve(outcome.track)) {
          this.holdCurrentTrack(track.id, 'Sumber lagu ini belum bisa disiapkan.')
          return
        }
        if (autoplay) latest.setPlaying(true)
        this.loadCurrent()
        syncMediaMetadata(selectCurrentTrack(latest) ?? track)
      }).catch(() => {
        this.holdCurrentTrack(track.id, 'Sumber lagu ini belum bisa disiapkan.')
      })
      return
    }
    if (autoplay) state.setPlaying(true)
    this.load(track, state.quality, autoplay, true)
    syncMediaMetadata(track)
  }

  seekTo(seconds: number): void {
    const target = Math.max(0, seconds)
    this.ensureContext(true)
    this.cancelCrossfade()
    // Setiap lompatan posisi adalah segmen putar baru (termasuk ulang lagu
    // mode repeat-one), sehingga ia berhak memicu satu perpindahan sendiri.
    this.clearTailWatchdog()
    this.playbackGeneration += 1
    this.ensureLoaded()
    const audio = this.audio
    if (!audio) return
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      audio.currentTime = Math.min(target, audio.duration)
      publishPlaybackProgress(audio.currentTime, 0)
      this.lastStoredTimeAt = 0
      if (usePlayerStore.getState().isPlaying && (audio.paused || audio.ended)) void this.safePlay()
      return
    }
    this.resumeAt = target
    publishPlaybackProgress(target, 0)
    this.lastStoredTimeAt = 0
  }

  /** Menyambung efek store (EQ, crossfade, timer tidur) ke graf audio. */
  applyAudioSettings(): void {
    this.applyEq()
    const state = usePlayerStore.getState()
    // Crossfade dimatikan di tengah transisi: reset gain kedua deck agar tidak
    // ada elemen yang tertinggal bisu atau tetap berbunyi.
    if (this.transition && !state.automixEnabled && (!state.crossfadeEnabled || state.crossfadeSeconds <= 0)) {
      this.cancelCrossfade()
    }
    const timed = state.sleepTimerMode !== 'off'
      && state.sleepTimerMode !== 'end_of_track'
      && typeof state.sleepTimerEndAt === 'number'

    if (timed) {
      if (this.sleepTimer === null) {
        this.sleepTimer = window.setInterval(() => this.tickSleepTimer(), 250)
      }
      this.tickSleepTimer()
    } else {
      if (this.sleepTimer !== null) window.clearInterval(this.sleepTimer)
      this.sleepTimer = null
      if (this.sleepFactor !== 1) {
        this.sleepFactor = 1
        this.applyVolume()
      }
    }
  }

  detach(stop = false): void {
    this.refCount -= 1
    if (this.refCount > 0) return
    this.cancelCrossfade()
    this.clearLoadGuard()
    if (this.recoveryTimer !== null) {
      window.clearTimeout(this.recoveryTimer)
      this.recoveryTimer = null
    }
    if (this.sleepTimer !== null) window.clearInterval(this.sleepTimer)
    this.sleepTimer = null
    for (const cleanup of this.cleanups.splice(0)) cleanup()
    removeMediaActions()
    this.remotePlaybackActive = false
    if (this.phoneGain) {
      try {
        this.phoneGain.disconnect()
      } catch {
        // Sudah terlepas; aman diabaikan.
      }
    }
    this.phoneDest = null
    if (this.ctx?.state === 'running') void this.ctx.suspend().catch(() => {})
    if (stop) {
      for (const element of [this.audio, this.partner]) {
        if (!element) continue
        element.pause()
        element.removeAttribute('src')
        element.load()
      }
      usePlayerStore.getState().setPlaying(false)
      this.finishLoading()
    }
    this.token += 1
  }

  private bindElement(element: HTMLAudioElement): void {
    if (this.bound.has(element)) return
    this.bound.add(element)

    const onLoadedMetadata = () => {
      if (element !== this.audio) return
      const duration = Number.isFinite(element.duration) ? element.duration : 0
      usePlayerStore.getState().setDuration(duration)
      this.applyResume(duration, element)
      this.publishProgress(element)
    }
    const onCanPlay = () => {
      if (element !== this.audio) return
      const duration = Number.isFinite(element.duration) ? element.duration : 0
      if (duration > 0) this.applyResume(duration, element)
      this.publishProgress(element)
      this.resumeIntendedPlayback(element)
    }
    const onProgress = () => {
      if (element !== this.audio) return
      this.publishProgress(element)
      this.resumeIntendedPlayback(element)
    }
    const onTimeUpdate = () => {
      if (element === this.audio) this.onActiveTimeUpdate()
    }
    const onPlay = () => {
      // Browser bisa menangguhkan AudioContext saat latar belakang; pulihkan
      // setiap kali elemen mana pun mulai memutar audio.
      this.ensureContext(true)
    }
    const onPlaying = () => {
      if (element !== this.audio) return
      this.ensureContext(true)
      this.failureStreak = 0
      this.lastFailureKey = ''
      const current = usePlayerStore.getState()
      const wasLoading = current.isLoading || current.loadingStalled
      if (current.playbackError) current.setPlaybackError(null)
      this.finishLoading()
      if (wasLoading) this.logTransition('recovered')
      this.releaseOfflineHold()
      this.maybeResolveNext(usePlayerStore.getState())
      this.resumeIntendedPlayback(element)
      syncMediaState(this.audio)
    }
    const onWaiting = () => {
      // Buffer sementara bukan kegagalan; elemen native yang memulihkan sendiri.
      if (element !== this.audio) return
      usePlayerStore.getState().setLoadingPhase('loading')
      this.armLoadGuard()
      this.logTransition('waiting')
    }
    const onStalled = () => {
      if (element !== this.audio) return
      usePlayerStore.getState().setLoadingPhase('loading')
      this.armLoadGuard()
      this.logTransition('stalled', 'element')
    }
    const onError = () => {
      // waiting/stalled tetap tidak menyentuh src; hanya error nyata yang dipulihkan.
      if (this.transition?.to === element) this.cancelCrossfade()
      if (element !== this.audio) return
      this.logTransition('error', this.audio?.error?.message ?? '')
      this.handleMediaError()
    }
    const onEnded = () => {
      if (element !== this.audio) return
      // Lagu lama mencapai akhir lebih dulu saat crossfade masih berjalan.
      if (this.transition?.from === element) return
      // `ended` susulan setelah lagu diulang dari awal bukan akhir segmen ini.
      const total = Number.isFinite(element.duration) ? element.duration : 0
      if (total > 0 && element.currentTime < total - 0.75) return
      this.clearTailWatchdog()
      if (!this.claimAdvance()) return
      this.finishTailPlayback(usePlayerStore.getState())
    }
    const onPause = () => {
      if (element !== this.audio) return
      this.clearTailWatchdog()
    }
    const onSeeking = () => {
      if (element !== this.audio) return
      this.clearTailWatchdog()
    }

    element.addEventListener('loadedmetadata', onLoadedMetadata)
    element.addEventListener('canplay', onCanPlay)
    element.addEventListener('progress', onProgress)
    element.addEventListener('timeupdate', onTimeUpdate)
    element.addEventListener('play', onPlay)
    element.addEventListener('playing', onPlaying)
    element.addEventListener('waiting', onWaiting)
    element.addEventListener('stalled', onStalled)
    element.addEventListener('error', onError)
    element.addEventListener('ended', onEnded)
    element.addEventListener('pause', onPause)
    element.addEventListener('seeking', onSeeking)
    this.cleanups.push(() => {
      element.removeEventListener('loadedmetadata', onLoadedMetadata)
      element.removeEventListener('canplay', onCanPlay)
      element.removeEventListener('progress', onProgress)
      element.removeEventListener('timeupdate', onTimeUpdate)
      element.removeEventListener('play', onPlay)
      element.removeEventListener('playing', onPlaying)
      element.removeEventListener('waiting', onWaiting)
      element.removeEventListener('stalled', onStalled)
      element.removeEventListener('error', onError)
      element.removeEventListener('ended', onEnded)
      element.removeEventListener('pause', onPause)
      element.removeEventListener('seeking', onSeeking)
      this.bound.delete(element)
    })
  }

  private onActiveTimeUpdate(): void {
    const audio = this.audio
    if (!audio) return
    const state = usePlayerStore.getState()
    this.publishProgress(audio)
    syncMediaPosition(this.audio)
    const now = Date.now()
    if (now - this.lastStoredTimeAt >= STORE_TIME_INTERVAL_MS) {
      state.setCurrentTime(audio.currentTime)
      this.lastStoredTimeAt = now
    }
    const delta = audio.currentTime - this.lastTime
    if (delta > 0 && delta < 2) this.listenedMs += delta * 1000
    this.lastTime = audio.currentTime
    const track = selectCurrentTrack(state)
    if (track && this.listenedMs > 5000 && !this.recordedHistory.has(track.id)) {
      this.recordedHistory.add(track.id)
      state.recordHistory(track)
    }

    this.tickSleepTimer()
    const current = usePlayerStore.getState()
    if (!current.isPlaying) {
      this.clearTailWatchdog()
      return
    }
    this.updateTailWatchdog(audio, current)
    const duration = Number.isFinite(audio.duration) ? audio.duration : current.duration
    if (duration > 0) this.maybeStartCrossfade(current, duration - audio.currentTime)
    this.maybeResolveNext(current)
  }

  private maybeStartCrossfade(state: ReturnType<typeof usePlayerStore.getState>, remaining: number): void {
    const manual = state.crossfadeEnabled ? state.crossfadeSeconds : 0
    const smart = state.automixEnabled
    if ((!smart && manual <= 0) || this.transition || this.crossfadeArmedKey) return
    if (this.isHoldingOffline()) return
    if (state.repeat === 'one' || state.sleepTimerMode === 'end_of_track') return
    const nextIndex = selectNextIndex(state)
    if (nextIndex === null || nextIndex === state.index) return
    const next = state.queue[nextIndex]
    if (!next) return
    const id = this.mediaId(next)
    if (!id) return
    const seconds = smart ? this.automixWindow(next) : manual
    if (remaining > seconds + 0.4 || remaining <= 0.15) return
    // Smart Automix memakai energi outro: mulai lebih awal saat lagu sudah
    // mereda, tetapi tetap menunggu jendela bar bila masih penuh energi.
    if (smart && this.outroEnergy() > 0.05 && remaining > seconds * 0.55) return

    const key = `${next.id}:${id}:${state.quality}`
    this.crossfadeArmedKey = key
    const begin = () => {
      const current = usePlayerStore.getState()
      const targetIndex = selectNextIndex(current)
      if (targetIndex === null) {
        this.crossfadeArmedKey = ''
        return
      }
      const incoming = current.queue[targetIndex]
      if (!incoming || targetIndex === current.index || incoming.id !== next.id
        || (!current.automixEnabled && (!current.crossfadeEnabled || current.crossfadeSeconds <= 0))
        || current.repeat === 'one' || current.sleepTimerMode === 'end_of_track') {
        this.crossfadeArmedKey = ''
        return
      }
      const audio = this.audio
      const total = Number.isFinite(audio?.duration) ? Number(audio?.duration) : current.duration
      const left = total - (audio?.currentTime ?? current.currentTime)
      if (left <= 0.1) {
        this.crossfadeArmedKey = ''
        return
      }
      const activeSeconds = current.automixEnabled ? this.automixWindow(incoming) : current.crossfadeSeconds
      this.startCrossfade(next, activeSeconds, key, current.automixEnabled, targetIndex)
    }

    if (trackNeedsResolve(next) && !next.localId) {
      void ensureResolved(next).then(begin).catch(() => { this.crossfadeArmedKey = '' })
    } else {
      begin()
    }
  }

  /** Jendela dua bar berdasarkan BPM; jatuh ke 8 detik bila BPM tidak ada. */
  private automixWindow(track: Track): number {
    const bpm = Number(track?.bpm ?? 0)
    if (bpm >= 60 && bpm <= 200) {
      const bar = (60 / bpm) * 4
      return Math.max(4, Math.min(12, bar * 2))
    }
    return 8
  }

  /** RMS singkat sinyal aktif untuk mendeteksi outro yang sudah mereda. */
  private outroEnergy(): number {
    if (!this.analyser) return 0
    const data = new Uint8Array(this.analyser.fftSize)
    this.analyser.getByteTimeDomainData(data)
    let sum = 0
    for (let index = 0; index < data.length; index += 1) {
      const value = (data[index] - 128) / 128
      sum += value * value
    }
    return Math.sqrt(sum / data.length)
  }

  private startCrossfade(next: Track, seconds: number, key: string, equalPower = false, nextIndex = -1): void {
    const from = this.audio
    const to = this.partner
    const id = this.mediaId(next)
    if (!from || !to || !id || seconds <= 0) {
      this.crossfadeArmedKey = ''
      return
    }
    this.cancelCrossfade()
    const state = usePlayerStore.getState()
    to.pause()
    to.removeAttribute('src')
    to.src = this.sourceFor(next, state.quality)
    to.load()
    this.setTrackGain(from, 1)
    this.setTrackGain(to, 0)
    if (this.ctx) {
      if (equalPower) {
        this.rampEqualPower(from, false, seconds)
        this.rampEqualPower(to, true, seconds)
      } else {
        this.rampTrackGain(from, 0, seconds)
        this.rampTrackGain(to, 1, seconds)
      }
    }

    this.crossfadeArmedKey = key
    this.transition = {
      from,
      to,
      key,
      startedAt: Date.now(),
      durationMs: seconds * 1000,
      nextIndex,
    }
    this.crossfadeTimer = window.setTimeout(() => this.finishCrossfade(), seconds * 1000 + 60)
    void this.playElement(to)
  }

  private finishCrossfade(): void {
    const transition = this.transition
    if (!transition) return
    if (this.crossfadeTimer !== null) window.clearTimeout(this.crossfadeTimer)
    this.crossfadeTimer = null
    this.transition = null
    this.crossfadeArmedKey = ''
    // Lagu masuk menjadi generasi baru: ia berhak memicu `ended` sendiri.
    this.clearTailWatchdog()
    this.playbackGeneration += 1

    const { from, to, key, nextIndex } = transition
    this.setTrackGain(to, 1)
    this.setTrackGain(from, 0)
    from.pause()
    from.removeAttribute('src')
    from.load()

    this.audio = to
    this.partner = from
    this.pendingLoadKey = key
    this.clearLoadGuard()
    this.resumeAt = 0
    this.recordedHistory.clear()
    this.listenedMs = 0
    this.lastTime = 0
    this.lastStoredTimeAt = 0
    publishPlaybackProgress(to.currentTime, 0)
    const duration = Number.isFinite(to.duration) ? to.duration : to.currentTime
    usePlayerStore.getState().advanceForCrossfade(Math.min(to.currentTime, duration), nextIndex)
    this.publishProgress(to)
    this.applyVolume()
  }

  private cancelCrossfade(): void {
    if (this.crossfadeTimer !== null) window.clearTimeout(this.crossfadeTimer)
    this.crossfadeTimer = null
    this.clearTailWatchdog()
    const transition = this.transition
    this.transition = null
    this.crossfadeArmedKey = ''
    if (!transition) return
    this.setTrackGain(transition.from, 1)
    this.setTrackGain(transition.to, 0)
    transition.to.pause()
    transition.to.removeAttribute('src')
    transition.to.load()
    this.applyVolume()
  }

  private async playElement(element: HTMLAudioElement): Promise<void> {
    try {
      await element.play()
    } catch {
      // Elemen cadangan bisa ditolak bila sumber belum siap; onError membatalkan
      // crossfade bila memang gagal, jika tidak transisi tetap melanjutkan lagu.
    }
  }

  private setTrackGain(element: HTMLAudioElement, value: number): void {
    const gain = this.gains.get(element)
    if (!gain || !this.ctx) return
    const now = this.ctx.currentTime
    gain.gain.cancelScheduledValues(now)
    gain.gain.setValueAtTime(value, now)
  }

  private rampTrackGain(element: HTMLAudioElement, value: number, seconds: number): void {
    const gain = this.gains.get(element)
    if (!gain || !this.ctx) return
    const now = this.ctx.currentTime
    gain.gain.cancelScheduledValues(now)
    gain.gain.setValueAtTime(gain.gain.value, now)
    gain.gain.linearRampToValueAtTime(value, now + Math.max(0.05, seconds))
  }

  /** Kurva equal-power: jumlah energi dua lagu tetap terasa stabil. */
  private rampEqualPower(element: HTMLAudioElement, incoming: boolean, seconds: number): void {
    const gain = this.gains.get(element)
    if (!gain || !this.ctx) return
    const now = this.ctx.currentTime
    const duration = Math.max(0.05, seconds)
    const steps = 48
    const curve = new Float32Array(steps)
    for (let index = 0; index < steps; index += 1) {
      const progress = index / (steps - 1)
      curve[index] = incoming
        ? Math.sin(progress * Math.PI * 0.5)
        : Math.cos(progress * Math.PI * 0.5)
    }
    gain.gain.cancelScheduledValues(now)
    gain.gain.setValueAtTime(incoming ? 0 : 1, now)
    gain.gain.setValueCurveAtTime(curve, now, duration)
  }

  private tickSleepTimer(): void {
    const state = usePlayerStore.getState()
    const endAt = state.sleepTimerEndAt
    if (!endAt || state.sleepTimerMode === 'off' || state.sleepTimerMode === 'end_of_track') return
    const remaining = endAt - Date.now()
    if (remaining <= 0) {
      this.stopForSleep()
      return
    }
    const factor = remaining <= SLEEP_FADE_MS ? Math.max(0, remaining / SLEEP_FADE_MS) : 1
    if (Math.abs(factor - this.sleepFactor) > 0.001) {
      this.sleepFactor = factor
      this.applyVolume()
    } else if (!this.ctx && this.transition) {
      this.applyVolume()
    }
  }

  private stopForSleep(): void {
    const state = usePlayerStore.getState()
    state.setPlaying(false)
    state.clearSleepTimer()
    if (this.audio && !this.audio.paused) this.audio.pause()
    this.sleepFactor = 1
    this.applyVolume()
  }

  /** Progres dan buffer ditulis ke store ringan di luar pohon React. */
  private publishProgress(element: HTMLAudioElement | null = this.audio): void {
    if (!element) return
    const duration = Number.isFinite(element.duration) ? element.duration : 0
    let end = 0
    if (duration > 0) {
      for (let index = 0; index < element.buffered.length; index += 1) {
        const start = element.buffered.start(index)
        const bufferedEnd = element.buffered.end(index)
        if (start <= element.currentTime + 0.25 && bufferedEnd >= element.currentTime - 0.25) {
          end = Math.max(end, bufferedEnd)
        }
      }
      if (!end && element.buffered.length) end = element.buffered.end(0)
    }
    const ratio = duration > 0 && end > 0 ? Math.max(0, Math.min(1, end / duration)) : 0
    publishPlaybackProgress(element.currentTime, ratio)
  }

  private applyResume(duration: number, element: HTMLAudioElement | null = this.audio): void {
    if (!element || this.resumeAt <= 0) return
    if (!Number.isFinite(duration) || duration <= 0) return
    const target = Math.max(0, Math.min(this.resumeAt, Math.max(0, duration - 0.25)))
    if (Math.abs(element.currentTime - target) > 0.35) {
      try {
        element.currentTime = target
      } catch {
        return
      }
    }
    this.resumeAt = 0
    const state = usePlayerStore.getState()
    state.clearResumePending()
    // Resume sangat dekat ekor: biarkan `ended`/watchdog menutup lagu, bukan
    // menggantung di posisi terakhir.
    if (state.isPlaying && target >= duration - 0.75) this.updateTailWatchdog(element, state)
  }

  private ensureLoaded(): void {
    const state = usePlayerStore.getState()
    const track = selectCurrentTrack(state)
    const audio = this.audio
    const id = this.mediaId(track)
    if (!track || !id || !audio) return
    const source = this.sourceFor(track, state.quality)
    const currentSource = audio.currentSrc || audio.src
    if (!currentSource || !currentSource.includes(source)) {
      this.load(track, state.quality, state.isPlaying)
    }
  }

  private sourceFor(track: Track, quality: AudioQuality, retry = false): string {
    if (!track) return ''
    if (track.localId) return localStreamPath(track.localId)
    const id = this.mediaId(track)
    if (!id) return ''
    if (track.offlineReady && isDesktopApp) return offlineStreamPath(id)
    const path = streamPath(id, quality, {
      title: track.title,
      artist: track.artist,
      duration: track.duration,
    })
    return retry ? `${path}&retry=1` : path
  }

  private mediaId(track: Track): string {
    if (!track) return ''
    if (track.localId) return track.localId
    if (isPlayableId(track.videoId)) return track.videoId as string
    return isPlayableId(track.id) ? track.id : ''
  }

  private load(track: Track, quality: AudioQuality, autoplay: boolean, retry = false): void {
    const audio = this.audio
    if (!audio) return
    if (this.isHoldingOffline()) {
      this.holdForOffline()
      return
    }
    const store = usePlayerStore.getState()
    this.cancelCrossfade()
    if (store.playbackError) store.setPlaybackError(null)
    this.playbackGeneration += 1
    this.token += 1
    this.playPending = null
    const id = this.mediaId(track)
    const loadKey = track && id ? `${track.id}:${id}:${quality}` : ''
    const isSameTrack = loadKey !== '' && loadKey === this.pendingLoadKey
    // Percobaan pemulihan mengikuti identitas lagu, bukan videoId: setelah
    // kandidat baru gagal, exclude lama tetap dipakai sampai batas 2x.
    if ((track?.id ?? '') !== this.recoveryTrackId) {
      this.recoveryTrackId = track?.id ?? ''
      this.recoveryAttempts.clear()
      this.recoveryExcludes.clear()
      this.recovering.clear()
    }
    if (!isSameTrack && this.recoveryTimer !== null) {
      window.clearTimeout(this.recoveryTimer)
      this.recoveryTimer = null
    }
    this.resumeAt = isSameTrack ? 0 : (store.resumePending ? store.resumeTime : 0)

    audio.pause()
    audio.removeAttribute('src')
    audio.load()
    this.pendingLoadKey = ''
    this.recordedHistory.clear()
    this.listenedMs = 0
    this.lastTime = 0
    this.lastStoredTimeAt = 0
    resetPlaybackProgress()
    this.clearLoadGuard()
    this.logTransition('load', retry ? 'retry' : '')
    if (!track || !id) {
      // Lagu impor masih menunggu resolusi: indikator tetap menyala sebagai resolving.
      const pending = Boolean(track && (autoplay || this.resumeAt > 0))
      if (pending) {
        usePlayerStore.getState().setLoadingPhase('resolving')
        this.armLoadGuard()
      } else {
        usePlayerStore.getState().setLoading(false)
      }
      return
    }
    this.pendingLoadKey = loadKey
    audio.src = this.sourceFor(track, quality, retry)
    audio.load()
    const pending = Boolean(autoplay || this.resumeAt > 0)
    if (pending) {
      usePlayerStore.getState().setLoadingPhase('loading')
      this.armLoadGuard()
      if (autoplay) void this.safePlay()
    } else {
      // Pra-muat next-track: jangan nyalakan loading global.
      usePlayerStore.getState().setLoading(false)
    }
  }

  /**
   * Benekan buffer tidak boleh mengubah niat pengguna. Bila browser sempat
   * menghentikan elemen sementara store masih meminta putar, lanjutkan dengan
   * aman setelah data tersedia lagi.
   */
  private resumeIntendedPlayback(element: HTMLAudioElement): void {
    if (element !== this.audio) return
    if (this.isHoldingOffline()) return
    if (!usePlayerStore.getState().isPlaying) return
    if (!element.paused || element.ended) return
    this.ensureContext(true)
    void this.safePlay()
  }

  private async safePlay(): Promise<void> {
    if (this.isHoldingOffline()) {
      this.holdForOffline()
      return
    }
    if (this.playPending) return this.playPending
    const audio = this.audio
    if (!audio || !audio.src) return
    const attempt = this.token
    const play = (async () => {
      usePlayerStore.getState().setLoadingPhase('loading')
      this.armLoadGuard()
      try {
        await audio.play()
        if (attempt === this.token) this.finishLoading()
      } catch {
        // Percobaan lama sudah digantikan lagu/sumber baru; abaikan.
        if (attempt !== this.token) return
        // play() dibatalkan buffer atau perpindahan sumber. Pertahankan niat
        // bermain dan biarkan spinner sampai peristiwa playing benar-benar terjadi.
        usePlayerStore.getState().setLoadingPhase('loading')
        this.armLoadGuard()
      }
    })()
    this.playPending = play
    try {
      await play
    } finally {
      if (this.playPending === play) this.playPending = null
    }
  }

  /**
   * Hanya error media nyata yang masuk sini. Buffer sementara (waiting/stalled)
   * tetap diserahkan ke elemen native agar streaming zero-copy tidak terputus.
   */
  private handleMediaError(): void {
    const audio = this.audio
    if (!audio) return
    if (this.isHoldingOffline()) {
      this.holdForOffline()
      return
    }
    const state = usePlayerStore.getState()
    const track = selectCurrentTrack(state)
    const id = this.mediaId(track)
    const loadKey = track && id ? `${track.id}:${id}:${state.quality}` : ''
    if (!track || !id || this.pendingLoadKey !== loadKey) return
    if (!audio.src.includes(this.sourceFor(track, state.quality))) return
    if (this.transition) this.cancelCrossfade()

    const attempts = this.recoveryAttempts.get(track.id) ?? 0
    if (this.recoveryTimer !== null || this.recovering.has(track.id)) return

    if (track.source === 'spotify_import') {
      if (attempts >= 2) {
        this.failCurrentTrack(track.id)
        return
      }
      const previous = this.recoveryExcludes.get(track.id) ?? []
      const excludes = [...new Set([...previous, id])]
      this.recoveryExcludes.set(track.id, excludes)
      this.recoveryAttempts.set(track.id, attempts + 1)
      this.recovering.add(track.id)
      state.clearResolvedVideo(track.id, id)
      void tryResolve(track, { exclude: excludes.join(','), force: true })
        .then((outcome) => {
          this.recovering.delete(track.id)
          const latest = usePlayerStore.getState()
          const current = selectCurrentTrack(latest)
          if (current?.id !== track.id) return
          const nextId = this.mediaId(outcome.track)
          if (!outcome.ok || !nextId || nextId === id || excludes.includes(nextId)) {
            this.failCurrentTrack(track.id)
            return
          }
          this.failureStreak = 0
          this.lastFailureKey = ''
          this.logTransition('recovered', 'resolved-new-candidate')
          this.loadCurrent()
        })
        .catch(() => {
          this.recovering.delete(track.id)
          this.failCurrentTrack(track.id)
        })
      return
    }

    if (attempts >= 1) {
      this.failCurrentTrack(track.id)
      return
    }
    this.recoveryAttempts.set(track.id, 1)
    this.load(track, state.quality, state.isPlaying, true)
  }

  /**
   * Kegagalan sumber media nyata (setelah retry=1) boleh maju otomatis, tetapi
   * hanya sampai tiga kali beruntun. Setelah itu antrean dihentikan dan pengguna
   * mendapat tombol Coba Lagi, bukan iterasi tanpa akhir.
   */
  private failCurrentTrack(trackId: string): void {
    if (this.isHoldingOffline()) {
      this.holdForOffline()
      return
    }
    if (this.recoveryTimer !== null) {
      window.clearTimeout(this.recoveryTimer)
      this.recoveryTimer = null
    }
    const state = usePlayerStore.getState()
    if (selectCurrentTrack(state)?.id !== trackId) return
    this.clearTailWatchdog()
    this.logTransition('failed', 'no-playable-source')
    this.finishLoading()
    state.setLoading(false)
    if (!state.isPlaying) return

    if (this.lastFailureKey !== trackId) {
      this.failureStreak += 1
      this.lastFailureKey = trackId
    } else if (this.failureStreak === 0) {
      this.failureStreak = 1
    }
    if (this.failureStreak >= MAX_CONSECUTIVE_FAILURES) {
      state.setPlaybackError('Beberapa lagu gagal diputar. Periksa koneksi lalu coba lagi.')
      state.setPlaying(false)
      this.logTransition('breaker', `streak=${this.failureStreak}`)
      return
    }
    // Token generasi mencegah timer lama memajukan lagu baru pilihan pengguna.
    const generation = this.playbackGeneration
    this.recoveryTimer = window.setTimeout(() => {
      this.recoveryTimer = null
      const latest = usePlayerStore.getState()
      if (generation !== this.playbackGeneration) return
      if (!latest.isPlaying || selectCurrentTrack(latest)?.id !== trackId) return
      latest.next(false)
    }, FAILURE_BACKOFF_MS)
  }

  /** Arahkan graf audio ke perangkat keluaran yang dipilih pengguna. */
  async applyOutputSink(): Promise<void> {
    const deviceId = usePlayerStore.getState().connectSinkId
    if (!deviceId) return
    // Elemen <audio> sudah dirutekan lewat Web Audio, sehingga setSinkId pada
    // elemen tidak lagi mengubah keluaran. AudioContext.setSinkId adalah jalur
    // yang benar di Chromium/WebView2; elemen tetap dicoba sebagai fallback.
    type SinkableContext = AudioContext & { setSinkId?: (sinkId: string) => Promise<void> }
    const sinkContext = this.ctx as SinkableContext | null
    if (sinkContext && typeof sinkContext.setSinkId === 'function') {
      try {
        await sinkContext.setSinkId(deviceId)
        return
      } catch {
        // WebView bisa menolak; lanjut ke fallback elemen.
      }
    }
    type SinkElement = HTMLAudioElement & { setSinkId?: (sinkId: string) => Promise<void> }
    let supported = false
    for (const element of [this.audio, this.partner]) {
      if (!element) continue
      const setSinkId = (element as SinkElement).setSinkId
      if (typeof setSinkId !== 'function') continue
      supported = true
      try {
        await setSinkId.call(element, deviceId)
      } catch {
        // Perangkat bisa dicabut atau browser bisa menolak pilihan keluaran.
      }
    }
    if (!supported) {
      usePlayerStore.getState().setConnectNotice('Pemilihan speaker belum didukung di webview ini.')
    }
  }

  applyVolume(): void {
    const state = usePlayerStore.getState()
    // Ponsel hanya berbunyi saat output memang di ponsel dan WebRTC sudah aktif.
    // Volume dan mute komputer tidak boleh ikut memengaruhi stream ponsel.
    const phoneTarget = state.connectOutputTarget === 'phone'
      && this.phoneDest
      && this.remotePlaybackActive
      ? this.sleepFactor
      : 0
    const localTarget = state.muted
      || state.connectOutputTarget === 'phone'
      || state.connectOutputHold
      ? 0
      : Math.max(0, Math.min(1, state.volume)) * this.sleepFactor
    if (this.ctx && this.localGain) {
      const now = this.ctx.currentTime
      this.localGain.gain.setTargetAtTime(localTarget, now, 0.02)
      this.phoneGain?.gain.setTargetAtTime(phoneTarget, now, 0.02)
      this.sleepGain?.gain.setTargetAtTime(this.sleepFactor, now, 0.02)
      for (const element of [this.audio, this.partner]) {
        if (!element) continue
        element.volume = 1
        element.muted = false
      }
      return
    }
    const base = localTarget
    const progress = this.transition
      ? Math.max(0, Math.min(1, (Date.now() - this.transition.startedAt) / this.transition.durationMs))
      : 0
    if (this.audio) {
      this.audio.volume = this.transition ? base * (1 - progress) : base
      this.audio.muted = false
    }
    if (this.partner) {
      this.partner.volume = this.transition ? base * progress : 0
      this.partner.muted = false
    }
  }

  private applyEq(): void {
    if (!this.ctx) return
    const state = usePlayerStore.getState()
    const bands = state.eqEnabled ? state.eqBands : EQ_PRESETS.flat
    const now = this.ctx.currentTime
    this.filters.forEach((filter, index) => {
      filter.gain.setTargetAtTime(bands[index] ?? 0, now, 0.02)
    })
  }

  private ensureContext(resume: boolean): AudioContext | null {
    if (!this.ctx) {
      const AudioContextClass = window.AudioContext
        || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioContextClass) return null
      try {
        const ctx = new AudioContextClass()
        const sleepGain = ctx.createGain()
        sleepGain.gain.value = 1
        const localGain = ctx.createGain()
        localGain.gain.value = 0
        const phoneGain = ctx.createGain()
        phoneGain.gain.value = 0

        const filters: BiquadFilterNode[] = []
        for (const frequency of EQ_BAND_FREQUENCIES) {
          const filter = ctx.createBiquadFilter()
          filter.type = 'peaking'
          filter.frequency.value = frequency
          filter.Q.value = 1
          filter.gain.value = 0
          if (filters.length > 0) filters[filters.length - 1].connect(filter)
          filters.push(filter)
        }
        // Analyser disisipkan setelah EQ agar visualizer mengikuti warna suara
        // pengguna, tetapi tetap sebelum pembagi volume.
        const analyser = ctx.createAnalyser()
        analyser.fftSize = 2048
        analyser.smoothingTimeConstant = 0.78
        filters[filters.length - 1]?.connect(analyser)
        // Timer tidur membungkus kedua keluaran, sehingga fade juga terdengar
        // di ponsel. Setelah itu sinyal bercabang: speaker PC dan stream ponsel.
        analyser.connect(sleepGain)
        sleepGain.connect(localGain)
        localGain.connect(ctx.destination)
        sleepGain.connect(phoneGain)

        this.ctx = ctx
        this.sleepGain = sleepGain
        this.localGain = localGain
        this.phoneGain = phoneGain
        this.analyser = analyser
        this.filters = filters
        // Stream ponsel lama (jika ada) harus ikut memakai graf yang baru.
        if (this.phoneDest) {
          try {
            phoneGain.connect(this.phoneDest)
          } catch {
            this.phoneDest = null
          }
        }
        this.applyEq()
        this.applyVolume()
      } catch {
        this.ctx = null
        this.sleepGain = null
        this.localGain = null
        this.phoneGain = null
        this.phoneDest = null
        this.analyser = null
        this.filters = []
        return null
      }
    }
    if (!this.ctx) return null
    // Deck bisa di-assign setelah AudioContext dibuat (mis. visualizer prime
    // lebih dulu). Selalu pastikan kedua elemen terhubung; operasi idempoten.
    this.connectElement(this.audio)
    this.connectElement(this.partner)
    if (resume && this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
    return this.ctx
  }

  private connectElement(element: HTMLAudioElement | null): void {
    if (!element || !this.ctx || this.sources.has(element)) return
    try {
      const source = this.ctx.createMediaElementSource(element)
      const gain = this.ctx.createGain()
      gain.gain.value = element === this.partner ? 0 : 1
      source.connect(gain)
      gain.connect(this.filters[0] ?? this.sleepGain!)
      this.sources.set(element, source)
      this.gains.set(element, gain)
    } catch {
      // Elemen sudah terhubung ke konteks lain (misalnya saat hot reload).
    }
  }

  private maybeResolveNext(state: ReturnType<typeof usePlayerStore.getState>): void {
    if (!state.preResolve) return
    if (this.isHoldingOffline()) return
    const nextIndex = selectNextIndex(state)
    if (nextIndex === null || nextIndex === state.index) return
    const next = state.queue[nextIndex]
    if (!next || next.localId || this.resolvingNext.has(next.id)) return
    const id = this.mediaId(next)
    const key = next.id
    // Sudah playable: hangatkan metadata stream agar TTFA next-track rendah.
    if (!trackNeedsResolve(next) && isPlayableId(id) && !next.offlineReady) {
      this.resolvingNext.add(key)
      void warmStreamMetadata(id, state.quality, {
        title: next.title,
        artist: next.artist,
        duration: next.duration,
      }).finally(() => this.resolvingNext.delete(key))
      return
    }
    if (!trackNeedsResolve(next)) return
    this.resolvingNext.add(key)
    void ensureResolved(next).then((resolved) => {
      const latest = usePlayerStore.getState()
      const resolvedId = this.mediaId(resolved)
      if (isPlayableId(resolvedId) && !resolved.localId && !resolved.offlineReady) {
        void warmStreamMetadata(resolvedId, latest.quality, {
          title: resolved.title,
          artist: resolved.artist,
          duration: resolved.duration,
        })
      }
    }).finally(() => this.resolvingNext.delete(key))
  }

  private installKeyboard(): Cleanup {
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase()
      if ((event.ctrlKey || event.metaKey) && key === 'k') {
        event.preventDefault()
        openQuickSearch()
        return
      }
      if ((event.ctrlKey || event.metaKey) && key === '/') {
        event.preventDefault()
        openShortcutGuide()
        return
      }
      const target = event.target as HTMLElement | null
      if (
        target?.isContentEditable
        || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName ?? '')
      ) return

      const state = usePlayerStore.getState()
      if (event.code === 'Space') {
        event.preventDefault()
        state.togglePlay()
      } else if (key === 'arrowleft') {
        event.preventDefault()
        state.seek(state.currentTime - 5)
      } else if (key === 'arrowright') {
        event.preventDefault()
        state.seek(state.currentTime + 5)
      } else if (key === 'm') {
        state.toggleMute()
      } else if (key === 'l') {
        window.dispatchEvent(new CustomEvent('soniv:open-lyrics'))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }

}

export const audioEngine = new AudioEngine()
