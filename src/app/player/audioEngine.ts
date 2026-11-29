import {
  EQ_BAND_FREQUENCIES,
  EQ_PRESETS,
  type AudioQuality,
} from '../../../shared/types'
import { apiPath } from '../lib/api'
import { isPlayableId, trackNeedsResolve } from '../lib/spotify'
import { selectCurrentTrack, usePlayerStore } from '../store/playerStore'
import { ensureResolved } from './resolveTrack'

type Cleanup = () => void
type Track = ReturnType<typeof selectCurrentTrack>

interface Crossfade {
  from: HTMLAudioElement
  to: HTMLAudioElement
  key: string
  startedAt: number
  durationMs: number
}

const RETRY_DELAYS = [500, 1500, 3000]
/** `stalled` singkat adalah bagian dari buffering, bukan kegagalan stream. */
const STALLED_WATCHDOG_MS = 4000
const SLEEP_FADE_MS = 8000
/** Metadata lagu berikutnya disiapkan lebih awal agar pergantian lagu tidak menunggu resolve. */
const PREWARM_LEAD_SECONDS = 25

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
class AudioEngine {
  private audio: HTMLAudioElement | null = null
  private partner: HTMLAudioElement | null = null
  private refCount = 0
  private token = 0
  private retryCount = 0
  private retryTimer: number | null = null
  private stalledTimer: number | null = null
  private resumeAt = 0
  private warmed = new Set<string>()
  private recordedHistory = new Set<string>()
  private resolvingNext = new Set<string>()
  private listenedMs = 0
  private lastTime = 0
  private cleanups: Cleanup[] = []
  private pendingLoadKey = ''
  private bound = new Set<HTMLAudioElement>()
  private playPending: Promise<void> | null = null

  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private filters: BiquadFilterNode[] = []
  private sources = new WeakMap<HTMLAudioElement, MediaElementAudioSourceNode>()
  private gains = new WeakMap<HTMLAudioElement, GainNode>()

  private transition: Crossfade | null = null
  private crossfadeTimer: number | null = null
  private crossfadeArmedKey = ''
  private sleepTimer: number | null = null
  private sleepFactor = 1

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
    this.installMediaActions()
    this.applyAudioSettings()
    this.applyVolume()
    void this.applyOutputSink()
    this.syncMediaState()
    this.loadCurrent()
  }

  loadCurrent(): void {
    const state = usePlayerStore.getState()
    const track = selectCurrentTrack(state)
    const id = this.mediaId(track)
    const loadKey = track && id ? `${track.id}:${id}:${state.quality}` : ''
    const source = id ? this.sourceFor(id, state.quality) : ''
    const currentSource = this.audio?.currentSrc || this.audio?.src || ''
    // Lagu yang sama sudah dimuat/dalam proses. Memuat ulang akan membatalkan
    // play() yang sedang berjalan dan membuat tombol tampak berhenti.
    if (loadKey && loadKey === this.pendingLoadKey && source && currentSource.includes(source)) {
      this.syncMediaMetadata(track)
      return
    }
    this.load(track, state.quality, state.isPlaying)
    this.syncMediaMetadata(track)
  }

  /** Dipakai AudioBridge agar commit crossfade tidak memicu spinner singkat. */
  matchesCurrent(track: Track): boolean {
    const state = usePlayerStore.getState()
    const id = this.mediaId(track)
    if (!track || !id || !this.audio) return false
    const source = this.sourceFor(id, state.quality)
    return this.pendingLoadKey === `${track.id}:${id}:${state.quality}`
      && (this.audio.currentSrc || this.audio.src).includes(source)
  }

  setPlaying(value: boolean): void {
    if (!this.audio) return
    if (value) {
      this.ensureContext(true)
      this.tickSleepTimer()
      this.ensureLoaded()
      void this.safePlay()
    } else {
      this.cancelCrossfade()
      this.token += 1
      this.playPending = null
      window.dispatchEvent(new CustomEvent('dengerin:save-resume'))
      this.audio.pause()
      usePlayerStore.getState().setLoading(false)
    }
    this.syncMediaState()
  }

  getCurrentTime(): number {
    return this.audio?.currentTime ?? 0
  }

  seekTo(seconds: number): void {
    const target = Math.max(0, seconds)
    this.ensureContext(true)
    this.cancelCrossfade()
    this.ensureLoaded()
    const audio = this.audio
    if (!audio) return
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      audio.currentTime = Math.min(target, audio.duration)
      if (usePlayerStore.getState().isPlaying && (audio.paused || audio.ended)) void this.safePlay()
      return
    }
    this.resumeAt = target
  }

  /** Menyambung efek store (EQ, crossfade, timer tidur) ke graf audio. */
  applyAudioSettings(): void {
    this.applyEq()
    const state = usePlayerStore.getState()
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
    if (this.sleepTimer !== null) window.clearInterval(this.sleepTimer)
    this.sleepTimer = null
    for (const cleanup of this.cleanups.splice(0)) cleanup()
    if (this.retryTimer !== null) window.clearTimeout(this.retryTimer)
    this.retryTimer = null
    this.removeMediaActions()
    if (this.ctx?.state === 'running') void this.ctx.suspend().catch(() => {})
    if (stop) {
      for (const element of [this.audio, this.partner]) {
        if (!element) continue
        element.pause()
        element.removeAttribute('src')
        element.load()
      }
      usePlayerStore.getState().setPlaying(false)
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
      this.publishBuffered(element)
    }
    const onCanPlay = () => {
      if (element !== this.audio) return
      this.clearStalledTimer()
      const duration = Number.isFinite(element.duration) ? element.duration : 0
      if (duration > 0) this.applyResume(duration, element)
      this.resumeIntendedPlayback(element)
    }
    const onProgress = () => {
      if (element !== this.audio) return
      this.clearStalledTimer()
      this.publishBuffered(element)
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
      this.clearStalledTimer()
      this.ensureContext(true)
      this.retryCount = 0
      usePlayerStore.getState().setLoading(false)
      this.maybeResolveNext(usePlayerStore.getState())
      this.resumeIntendedPlayback(element)
      this.syncMediaState()
    }
    const onWaiting = () => {
      // Hanya indikator buffer. isPlaying tetap menjadi niat pengguna.
      if (element !== this.audio) return
      usePlayerStore.getState().setLoading(true)
      this.armStalledWatchdog(element)
    }
    const onStalled = () => {
      // `stalled` wajar saat browser menunggu potongan Range berikutnya.
      // Memuat ulang src di sini yang menyebabkan suara patah-patah.
      if (element !== this.audio) return
      usePlayerStore.getState().setLoading(true)
      this.armStalledWatchdog(element)
    }
    const onError = () => {
      if (this.transition?.to === element) {
        this.cancelCrossfade()
        return
      }
      if (element === this.audio && element.currentSrc) {
        this.clearStalledTimer()
        this.scheduleRetry()
      }
    }
    const onEnded = () => {
      if (element !== this.audio) return
      // Lagu lama mencapai akhir lebih dulu saat crossfade masih berjalan.
      if (this.transition?.from === element) return
      const state = usePlayerStore.getState()
      if (state.sleepTimerMode === 'end_of_track') {
        state.setPlaying(false)
        state.clearSleepTimer()
        return
      }
      state.next(true)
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
      this.clearStalledTimer()
      this.bound.delete(element)
    })
  }

  private onActiveTimeUpdate(): void {
    const audio = this.audio
    if (!audio) return
    const state = usePlayerStore.getState()
    state.setCurrentTime(audio.currentTime)
    this.publishBuffered(audio)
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
    if (!current.isPlaying) return
    const duration = Number.isFinite(audio.duration) ? audio.duration : current.duration
    if (duration > 0) this.maybeStartCrossfade(current, duration - audio.currentTime)
    this.maybeResolveNext(current)
    this.maybeWarmNext(current)
  }

  private maybeStartCrossfade(state: ReturnType<typeof usePlayerStore.getState>, remaining: number): void {
    const seconds = state.crossfadeEnabled ? state.crossfadeSeconds : 0
    if (seconds <= 0 || this.transition || this.crossfadeArmedKey) return
    if (state.repeat === 'one' || state.sleepTimerMode === 'end_of_track') return
    const next = state.queue[state.index + 1]
    if (!next) return
    const id = this.mediaId(next)
    if (!id) return
    if (remaining > seconds + 0.4 || remaining <= 0.15) return

    const key = `${next.id}:${id}:${state.quality}`
    this.crossfadeArmedKey = key
    const begin = () => {
      const current = usePlayerStore.getState()
      const incoming = current.queue[current.index + 1]
      if (incoming?.id !== next.id || !current.crossfadeEnabled || current.crossfadeSeconds <= 0 || current.repeat === 'one'
        || current.sleepTimerMode === 'end_of_track') {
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
      this.startCrossfade(next, current.crossfadeSeconds, key)
    }

    if (trackNeedsResolve(next)) {
      void ensureResolved(next).then(begin).catch(() => { this.crossfadeArmedKey = '' })
    } else {
      begin()
    }
  }

  private startCrossfade(next: Track, seconds: number, key: string): void {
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
    to.src = this.sourceFor(id, state.quality)
    to.load()
    this.setTrackGain(from, 1)
    this.setTrackGain(to, 0)
    if (this.ctx) {
      this.rampTrackGain(from, 0, seconds)
      this.rampTrackGain(to, 1, seconds)
    }

    this.crossfadeArmedKey = key
    this.transition = {
      from,
      to,
      key,
      startedAt: Date.now(),
      durationMs: seconds * 1000,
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

    const { from, to, key } = transition
    this.setTrackGain(to, 1)
    this.setTrackGain(from, 0)
    from.pause()
    from.removeAttribute('src')
    from.load()

    this.audio = to
    this.partner = from
    this.pendingLoadKey = key
    this.resumeAt = 0
    this.recordedHistory.clear()
    this.listenedMs = 0
    this.lastTime = 0
    const duration = Number.isFinite(to.duration) ? to.duration : to.currentTime
    usePlayerStore.getState().advanceForCrossfade(Math.min(to.currentTime, duration))
    this.publishBuffered(to)
    this.applyVolume()
  }

  private cancelCrossfade(): void {
    if (this.crossfadeTimer !== null) window.clearTimeout(this.crossfadeTimer)
    this.crossfadeTimer = null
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
    this.sleepFactor = 1
    state.setPlaying(false)
    state.clearSleepTimer()
    this.applyVolume()
  }

  /** Ujung rentang yang sudah ter-buffer, dipakai sebagai buffered bar seekbar. */
  private publishBuffered(element: HTMLAudioElement | null = this.audio): void {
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
    usePlayerStore.getState().setBufferedRatio(ratio)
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
    usePlayerStore.getState().clearResumePending()
  }

  private ensureLoaded(): void {
    const state = usePlayerStore.getState()
    const track = selectCurrentTrack(state)
    const audio = this.audio
    const id = this.mediaId(track)
    if (!track || !id || !audio) return
    const source = this.sourceFor(id, state.quality)
    const currentSource = audio.currentSrc || audio.src
    if (!currentSource || !currentSource.includes(source)) {
      this.load(track, state.quality, state.isPlaying)
    }
  }

  private sourceFor(id: string, quality: AudioQuality): string {
    return apiPath(`/api/stream?id=${encodeURIComponent(id)}&quality=${quality}`)
  }

  private mediaId(track: Track): string {
    if (!track) return ''
    if (isPlayableId(track.videoId)) return track.videoId as string
    return isPlayableId(track.id) ? track.id : ''
  }

  private load(track: Track, quality: AudioQuality, autoplay: boolean): void {
    const audio = this.audio
    if (!audio) return
    const store = usePlayerStore.getState()
    this.cancelCrossfade()
    this.token += 1
    this.playPending = null
    if (this.retryTimer !== null) window.clearTimeout(this.retryTimer)
    this.retryTimer = null
    this.clearStalledTimer()
    this.retryCount = 0
    const id = this.mediaId(track)
    const loadKey = track && id ? `${track.id}:${id}:${quality}` : ''
    const isSameTrack = loadKey !== '' && loadKey === this.pendingLoadKey
    this.resumeAt = isSameTrack ? 0 : (store.resumePending ? store.resumeTime : 0)

    audio.pause()
    audio.removeAttribute('src')
    audio.load()
    this.pendingLoadKey = ''
    this.recordedHistory.clear()
    this.listenedMs = 0
    this.lastTime = 0
    usePlayerStore.getState().setBufferedRatio(0)
    if (!track || !id) {
      // Lagu impor masih menunggu resolusi: indikator loading tetap menyala.
      usePlayerStore.getState().setLoading(Boolean(track && (autoplay || this.resumeAt > 0)))
      return
    }
    this.pendingLoadKey = loadKey
    audio.src = this.sourceFor(id, quality)
    audio.load()
    usePlayerStore.getState().setLoading(Boolean(autoplay || this.resumeAt > 0))
    if (autoplay) void this.safePlay()
  }

  /**
   * Benekan buffer tidak boleh mengubah niat pengguna. Bila browser sempat
   * menghentikan elemen sementara store masih meminta putar, lanjutkan dengan
   * aman setelah data tersedia lagi.
   */
  private resumeIntendedPlayback(element: HTMLAudioElement): void {
    if (element !== this.audio) return
    if (!usePlayerStore.getState().isPlaying) return
    if (!element.paused || element.ended) return
    this.ensureContext(true)
    void this.safePlay()
  }

  private async safePlay(): Promise<void> {
    if (this.playPending) return this.playPending
    const audio = this.audio
    if (!audio || !audio.src) return
    const attempt = this.token
    const play = (async () => {
      usePlayerStore.getState().setLoading(true)
      try {
        await audio.play()
        if (attempt === this.token) usePlayerStore.getState().setLoading(false)
      } catch {
        // Percobaan lama sudah digantikan lagu/sumber baru; abaikan.
        if (attempt !== this.token) return
        if (audio.error) {
          this.scheduleRetry()
          return
        }
        // play() dibatalkan buffer atau perpindahan sumber. Pertahankan niat
        // bermain dan biarkan spinner sampai peristiwa playing benar-benar terjadi.
        usePlayerStore.getState().setLoading(true)
      }
    })()
    this.playPending = play
    try {
      await play
    } finally {
      if (this.playPending === play) this.playPending = null
    }
  }

  /** Arahkan kedua elemen audio ke perangkat keluaran yang dipilih pengguna. */
  async applyOutputSink(): Promise<void> {
    const deviceId = usePlayerStore.getState().connectSinkId
    if (!deviceId) return
    type SinkElement = HTMLAudioElement & { setSinkId?: (sinkId: string) => Promise<void> }
    for (const element of [this.audio, this.partner]) {
      if (!element) continue
      const setSinkId = (element as SinkElement).setSinkId
      if (typeof setSinkId !== 'function') continue
      try {
        await setSinkId.call(element, deviceId)
      } catch {
        // Perangkat bisa dicabut atau browser bisa menolak pilihan keluaran.
      }
    }
  }

  applyVolume(): void {
    const state = usePlayerStore.getState()
    const phoneSpeaker = state.connectOutputTarget === 'phone'
    const base = phoneSpeaker || state.muted
      ? 0
      : Math.max(0, Math.min(1, state.volume)) * this.sleepFactor
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(base, this.ctx.currentTime, 0.02)
      for (const element of [this.audio, this.partner]) {
        if (!element) continue
        element.volume = 1
        element.muted = false
      }
      return
    }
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
        const master = ctx.createGain()
        master.gain.value = 0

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
        filters[filters.length - 1]?.connect(master)
        master.connect(ctx.destination)

        this.ctx = ctx
        this.master = master
        this.filters = filters
        this.connectElement(this.audio)
        this.connectElement(this.partner)
        this.applyEq()
        this.applyVolume()
      } catch {
        this.ctx = null
        this.master = null
        this.filters = []
        return null
      }
    }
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
      gain.connect(this.filters[0] ?? this.master!)
      this.sources.set(element, source)
      this.gains.set(element, gain)
    } catch {
      // Elemen sudah terhubung ke konteks lain (misalnya saat hot reload).
    }
  }

  private clearStalledTimer(): void {
    if (this.stalledTimer === null) return
    window.clearTimeout(this.stalledTimer)
    this.stalledTimer = null
  }

  private hasBufferedAhead(element: HTMLAudioElement): boolean {
    const target = element.currentTime + 0.5
    for (let index = 0; index < element.buffered.length; index += 1) {
      if (element.buffered.start(index) <= target && element.buffered.end(index) > target) {
        return true
      }
    }
    return false
  }

  /**
   * Hanya bereaksi bila buffer benar-benar habis beberapa detik. `stalled` yang
   * singkat dibiarkan selesai dengan sendirinya supaya tidak ada jeda audio.
   */
  private armStalledWatchdog(element: HTMLAudioElement): void {
    if (element !== this.audio || this.stalledTimer !== null) return
    this.stalledTimer = window.setTimeout(() => {
      this.stalledTimer = null
      const audio = this.audio
      if (!audio || !usePlayerStore.getState().isPlaying) return
      if (audio.readyState >= 3 || this.hasBufferedAhead(audio)) return
      this.scheduleRetry()
    }, STALLED_WATCHDOG_MS)
  }

  private scheduleRetry(): void {
    this.clearStalledTimer()
    if (this.retryTimer !== null || this.retryCount >= RETRY_DELAYS.length) {
      usePlayerStore.getState().setLoading(false)
      return
    }
    const state = usePlayerStore.getState()
    const track = selectCurrentTrack(state)
    const id = this.mediaId(track)
    if (!track || !id || !this.audio) return
    this.resumeAt = this.audio.currentTime || state.currentTime
    const delay = RETRY_DELAYS[this.retryCount]
    this.retryCount += 1
    this.retryTimer = window.setTimeout(() => {
      this.retryTimer = null
      this.token += 1
      this.playPending = null
      const audio = this.audio
      if (!audio) return
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
      audio.src = this.sourceFor(id, state.quality)
      audio.load()
      usePlayerStore.getState().setBufferedRatio(0)
      usePlayerStore.getState().setLoading(true)
      void this.safePlay()
    }, delay)
  }

  private maybeResolveNext(state: ReturnType<typeof usePlayerStore.getState>): void {
    if (!state.preResolve) return
    const next = state.queue[state.index + 1]
    if (!next || !trackNeedsResolve(next) || this.resolvingNext.has(next.id)) return
    this.resolvingNext.add(next.id)
    void ensureResolved(next).finally(() => this.resolvingNext.delete(next.id))
  }

  private maybeWarmNext(state: ReturnType<typeof usePlayerStore.getState>): void {
    const next = state.queue[state.index + 1]
    if (!next) return
    const id = this.mediaId(next)
    if (!id) return
    const total = state.duration || this.audio?.duration || 0
    if (!total) return
    const remaining = total - (this.audio?.currentTime ?? state.currentTime)
    if (remaining <= 0 || remaining > PREWARM_LEAD_SECONDS) return
    const key = `${id}:${state.quality}`
    if (this.warmed.has(key)) return
    this.warmed.add(key)
    // Permintaan ini hanya mengisi metadata/cached stream URL, bukan byte audio.
    void fetch(apiPath(`/api/stream?id=${encodeURIComponent(id)}&quality=${state.quality}&warm=1`), {
      method: 'GET',
      keepalive: true,
    }).catch(() => this.warmed.delete(key))
  }

  private installKeyboard(): Cleanup {
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase()
      if ((event.ctrlKey || event.metaKey) && key === 'k') {
        event.preventDefault()
        document.getElementById('dengerin-search')?.focus()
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
        window.dispatchEvent(new CustomEvent('dengerin:open-lyrics'))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }

  private syncMediaMetadata(track: Track): void {
    if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return
    if (!track) {
      navigator.mediaSession.metadata = null
      return
    }
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artist,
      album: track.album || 'Dengerin',
      artwork: [
        { src: track.thumbnail, sizes: '96x96', type: 'image/jpeg' },
        { src: track.thumbnail, sizes: '192x192', type: 'image/jpeg' },
        { src: track.thumbnail, sizes: '512x512', type: 'image/jpeg' },
      ],
    })
  }

  private syncMediaState(): void {
    if (!('mediaSession' in navigator)) return
    navigator.mediaSession.playbackState = usePlayerStore.getState().isPlaying ? 'playing' : 'paused'
  }

  private installMediaActions(): void {
    if (!('mediaSession' in navigator)) return
    const set = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        navigator.mediaSession.setActionHandler(action, handler)
      } catch {
        // Aksi tidak didukung oleh perangkat.
      }
    }
    set('play', () => usePlayerStore.getState().setPlaying(true))
    set('pause', () => usePlayerStore.getState().setPlaying(false))
    set('previoustrack', () => usePlayerStore.getState().previous())
    set('nexttrack', () => usePlayerStore.getState().next())
    set('seekto', (details) => {
      if (details.seekTime !== undefined) usePlayerStore.getState().seek(details.seekTime)
    })
    set('seekbackward', (details) => {
      usePlayerStore.getState().seek(usePlayerStore.getState().currentTime - (details.seekOffset || 10))
    })
    set('seekforward', (details) => {
      usePlayerStore.getState().seek(usePlayerStore.getState().currentTime + (details.seekOffset || 10))
    })
  }

  private removeMediaActions(): void {
    if (!('mediaSession' in navigator)) return
    const actions: MediaSessionAction[] = [
      'play',
      'pause',
      'previoustrack',
      'nexttrack',
      'seekto',
      'seekbackward',
      'seekforward',
    ]
    for (const action of actions) {
      try {
        navigator.mediaSession.setActionHandler(action, null)
      } catch {
        // Aksi tidak didukung oleh perangkat.
      }
    }
  }
}

export const audioEngine = new AudioEngine()
