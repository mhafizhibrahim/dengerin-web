import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiTrack } from '../../../shared/types'
import { AudioEngine } from './audioEngine'
import { usePlayerStore } from '../store/playerStore'

vi.mock('./resolveTrack', () => ({
  ensureResolved: vi.fn(async (track: ApiTrack) => ({ ok: true, track })),
  tryResolve: vi.fn(async (track: ApiTrack) => ({ ok: false, track })),
}))

type Listener = () => void

class FakeAudio {
  static instances: FakeAudio[] = []

  src = ''
  currentSrc = ''
  crossOrigin: string | null = null
  preload = ''
  paused = true
  seeking = false
  ended = false
  readyState = 0
  duration = Number.NaN
  currentTime = 0
  volume = 1
  muted = false
  buffered = { length: 0, start: () => 0, end: () => 0 }
  error: { message: string } | null = null

  private readonly listeners = new Map<string, Set<Listener>>()

  constructor() {
    FakeAudio.instances.push(this)
  }

  addEventListener(type: string, listener: Listener): void {
    const bucket = this.listeners.get(type) ?? new Set<Listener>()
    bucket.add(listener)
    this.listeners.set(type, bucket)
  }

  removeEventListener(type: string, listener: Listener): void {
    this.listeners.get(type)?.delete(listener)
  }

  dispatch(type: string): void {
    for (const listener of this.listeners.get(type) ?? []) listener()
  }

  removeAttribute(name: string): void {
    if (name === 'src') {
      this.src = ''
      this.currentSrc = ''
    }
  }

  load(): void {}

  play(): Promise<void> {
    this.paused = false
    return Promise.resolve()
  }

  pause(): void {
    this.paused = true
  }
}

function track(overrides: Partial<ApiTrack> = {}): ApiTrack {
  return {
    id: 'aaaaaaaaaaa',
    title: 'Lagu Uji',
    artist: 'Artis Uji',
    artists: ['Artis Uji'],
    duration: 200,
    thumbnail: '',
    videoId: 'dQw4w9WgXcQ',
    ...overrides,
  }
}

type StoreState = ReturnType<typeof usePlayerStore.getState>

function resetStore(
  items: ApiTrack[],
  overrides: Partial<StoreState> = {},
) {
  usePlayerStore.setState((state) => ({
    ...state,
    queue: items,
    index: 0,
    isPlaying: false,
    isLoading: false,
    loadingPhase: 'idle',
    loadingStalled: false,
    playbackError: null,
    currentTime: 0,
    resumePending: false,
    resumeTime: 0,
    duration: 0,
    quality: 'standard',
    volume: 0.72,
    muted: false,
    repeat: 'off',
    connectSinkId: '',
    connectOutputTarget: 'host',
    sleepTimerMode: 'off',
    sleepTimerEndAt: null,
    crossfadeEnabled: false,
    automixEnabled: false,
    ...overrides,
  }))
}

function activeAudio(): FakeAudio {
  return FakeAudio.instances[0]
}

describe('AudioEngine state transitions', () => {
  beforeEach(() => {
    FakeAudio.instances = []
    vi.stubGlobal('Audio', FakeAudio)
    vi.stubGlobal('navigator', { onLine: true })
    vi.spyOn(console, 'debug').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('memuat sumber lalu mematikan spinner saat event playing tiba', () => {
    resetStore([track()], { resumePending: true, resumeTime: 12 })
    const engine = new AudioEngine()

    engine.attach()

    expect(usePlayerStore.getState().isLoading).toBe(true)
    expect(usePlayerStore.getState().loadingPhase).toBe('loading')
    expect(activeAudio().src).toContain('/api/stream')

    activeAudio().dispatch('playing')

    expect(usePlayerStore.getState().isLoading).toBe(false)
    expect(usePlayerStore.getState().loadingPhase).toBe('idle')
    expect(usePlayerStore.getState().loadingStalled).toBe(false)
  })

  it('menandai loading lambat tanpa mematikan stream, lalu membersihkan timer', () => {
    vi.useFakeTimers()
    resetStore([track()], { resumePending: true, resumeTime: 5 })
    const engine = new AudioEngine()
    engine.attach()

    expect(usePlayerStore.getState().isLoading).toBe(true)
    vi.advanceTimersByTime(17_999)
    expect(usePlayerStore.getState().loadingStalled).toBe(false)

    vi.advanceTimersByTime(1)
    expect(usePlayerStore.getState().isLoading).toBe(true)
    expect(usePlayerStore.getState().loadingStalled).toBe(true)

    activeAudio().dispatch('playing')
    expect(usePlayerStore.getState().isLoading).toBe(false)
    expect(usePlayerStore.getState().loadingStalled).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('error media memicu satu percobaan ulang lalu terminal tanpa spinner', () => {
    resetStore([track()])
    const engine = new AudioEngine()
    engine.attach()

    expect(usePlayerStore.getState().isLoading).toBe(false)

    activeAudio().dispatch('error')
    expect(activeAudio().src).toContain('retry=1')

    activeAudio().dispatch('error')
    expect(usePlayerStore.getState().isLoading).toBe(false)
    expect(usePlayerStore.getState().loadingStalled).toBe(false)
  })

  it('menahan lagu online saat offline dan memuat lagi setelah online', () => {
    vi.stubGlobal('navigator', { onLine: false })
    resetStore([track()], { isPlaying: true })
    const engine = new AudioEngine()
    engine.attach()

    expect(usePlayerStore.getState().isLoading).toBe(true)
    expect(activeAudio().src).toBe('')

    vi.stubGlobal('navigator', { onLine: true })
    const fakeWindow = globalThis.window as unknown as { dispatchEvent: (event: { type: string }) => void }
    fakeWindow.dispatchEvent({ type: 'online' })
    engine.loadCurrent()

    expect(activeAudio().src).toContain('/api/stream')
    activeAudio().dispatch('playing')
    expect(usePlayerStore.getState().isLoading).toBe(false)
  })

  it('detach membersihkan timer guard dan tidak meninggalkan timer yatim', () => {
    vi.useFakeTimers()
    resetStore([track()], { resumePending: true, resumeTime: 5 })
    const engine = new AudioEngine()
    engine.attach()

    expect(vi.getTimerCount()).toBeGreaterThan(0)
    engine.detach()

    expect(vi.getTimerCount()).toBe(0)
    expect(usePlayerStore.getState().isLoading).toBe(true)
  })


  it('pause tidak menghapus src sehingga play bisa lanjut cepat', () => {
    resetStore([track()], { isPlaying: true })
    const engine = new AudioEngine()
    engine.attach()
    const audio = activeAudio()
    audio.dispatch('playing')
    expect(audio.src).toContain('/api/stream')
    const srcBefore = audio.src

    engine.setPlaying(false)
    expect(audio.src).toBe(srcBefore)
    expect(usePlayerStore.getState().isLoading).toBe(false)

    engine.setPlaying(true)
    expect(audio.src).toBe(srcBefore)
  })

  it('track dengan id playable langsung dimuat tanpa menunggu resolve', () => {
    resetStore([track({ id: 'dQw4w9WgXcQ', videoId: undefined })], { isPlaying: true })
    const engine = new AudioEngine()
    engine.attach()
    expect(activeAudio().src).toContain('/api/stream?id=dQw4w9WgXcQ')
  })

  it('tidak reload saat source identik (matchesCurrent guard)', () => {
    resetStore([track()], { isPlaying: true })
    const engine = new AudioEngine()
    engine.attach()
    const audio = activeAudio()
    audio.dispatch('playing')
    const srcBefore = audio.src
    const loadSpy = vi.spyOn(audio, 'load')

    engine.loadCurrent()
    expect(audio.src).toBe(srcBefore)
    expect(loadSpy).not.toHaveBeenCalled()
  })

  it('watchdog ekor memajukan lagu tepat sekali saat timeupdate berhenti', () => {
    vi.useFakeTimers()
    resetStore([track(), track({ id: 'bbbbbbbbbbb' }), track({ id: 'ccccccccccc' })], { isPlaying: true })
    const engine = new AudioEngine()
    engine.attach()
    const audio = activeAudio()
    audio.dispatch('playing')

    audio.duration = 100
    audio.currentTime = 99.5
    audio.seeking = false
    audio.ended = false
    audio.paused = false
    audio.dispatch('timeupdate')
    expect(usePlayerStore.getState().index).toBe(0)

    vi.advanceTimersByTime(2_800)
    expect(usePlayerStore.getState().index).toBe(1)

    // `ended` yang datang terlambat tidak boleh memajukan lagu kedua kali.
    audio.dispatch('ended')
    expect(usePlayerStore.getState().index).toBe(1)
  })

  it('watchdog ekor menghormati timer tidur akhir lagu', () => {
    vi.useFakeTimers()
    resetStore([track(), track({ id: 'bbbbbbbbbbb' })], {
      isPlaying: true,
      sleepTimerMode: 'end_of_track',
    })
    const engine = new AudioEngine()
    engine.attach()
    const audio = activeAudio()
    audio.dispatch('playing')
    audio.duration = 100
    audio.currentTime = 99.6
    audio.paused = false
    audio.dispatch('timeupdate')

    vi.advanceTimersByTime(2_800)
    const state = usePlayerStore.getState()
    expect(state.index).toBe(0)
    expect(state.isPlaying).toBe(false)
    expect(state.sleepTimerMode).toBe('off')
  })

  it('resolve gagal menahan lagu dan menampilkan Coba Lagi tanpa auto-skip', () => {
    vi.useFakeTimers()
    resetStore([track(), track({ id: 'bbbbbbbbbbb' })], { isPlaying: true })
    const engine = new AudioEngine()
    engine.attach()
    activeAudio().dispatch('playing')

    engine.notifyUnplayable('aaaaaaaaaaa')
    vi.advanceTimersByTime(5_000)

    const state = usePlayerStore.getState()
    expect(state.index).toBe(0)
    expect(state.isPlaying).toBe(false)
    expect(state.playbackError).toBeTruthy()
    expect(state.isLoading).toBe(false)
  })

  it('circuit breaker berhenti setelah tiga kegagalan media beruntun', () => {
    vi.useFakeTimers()
    resetStore([
      track(),
      track({ id: 'bbbbbbbbbbb', videoId: 'bbbbbbbbbbb' }),
      track({ id: 'ccccccccccc', videoId: 'ccccccccccc' }),
    ], { isPlaying: true })
    const engine = new AudioEngine()
    engine.attach()
    const audio = activeAudio()
    audio.dispatch('playing')

    const failTrack = () => {
      audio.dispatch('error')
      audio.dispatch('error')
    }

    failTrack()
    vi.advanceTimersByTime(1_600)
    engine.loadCurrent()

    failTrack()
    vi.advanceTimersByTime(1_600)
    engine.loadCurrent()

    failTrack()
    const state = usePlayerStore.getState()
    expect(state.playbackError).toBeTruthy()
    expect(state.isPlaying).toBe(false)
  })

  it('watchdog ekor memajukan lagu panjang pada durasi 278 detik', () => {
    vi.useFakeTimers()
    resetStore([track(), track({ id: 'bbbbbbbbbbb' })], { isPlaying: true })
    const engine = new AudioEngine()
    engine.attach()
    const audio = activeAudio()
    audio.dispatch('playing')

    audio.duration = 278
    audio.currentTime = 277.9
    audio.paused = false
    audio.seeking = false
    audio.ended = false
    audio.dispatch('timeupdate')
    expect(usePlayerStore.getState().index).toBe(0)

    vi.advanceTimersByTime(2_800)
    expect(usePlayerStore.getState().index).toBe(1)
  })

  it('resume di 277,8 dari 278 langsung memicu watchdog ekor', () => {
    vi.useFakeTimers()
    resetStore([track(), track({ id: 'bbbbbbbbbbb' })], {
      isPlaying: true,
      resumePending: true,
      resumeTime: 277.8,
      duration: 278,
    })
    const engine = new AudioEngine()
    engine.attach()
    const audio = activeAudio()
    audio.duration = 278
    audio.currentTime = 0
    audio.paused = false
    audio.seeking = false
    audio.ended = false

    audio.dispatch('loadedmetadata')

    const state = usePlayerStore.getState()
    expect(state.resumePending).toBe(false)
    expect(audio.currentTime).toBeCloseTo(277.75, 2)

    vi.advanceTimersByTime(2_800)
    expect(usePlayerStore.getState().index).toBe(1)
  })

  it('ended deck lama saat crossfade tidak memajukan lagu dua kali', () => {
    vi.useFakeTimers()
    resetStore([track(), track({ id: 'bbbbbbbbbbb' })], {
      isPlaying: true,
      crossfadeEnabled: true,
      crossfadeSeconds: 5,
    })
    const engine = new AudioEngine()
    engine.attach()
    const audio = activeAudio()
    audio.dispatch('playing')

    audio.duration = 100
    audio.currentTime = 96
    audio.paused = false
    audio.seeking = false
    audio.ended = false
    audio.dispatch('timeupdate')

    expect(usePlayerStore.getState().index).toBe(0)
    expect(FakeAudio.instances[1].src).toContain('/api/stream')

    // `ended` dari deck lama diabaikan selama transisi.
    audio.dispatch('ended')
    expect(usePlayerStore.getState().index).toBe(0)

    vi.advanceTimersByTime(5_060)
    expect(usePlayerStore.getState().index).toBe(1)

    // `ended` susulan dari deck lama (kini partner) tetap diabaikan.
    audio.dispatch('ended')
    expect(usePlayerStore.getState().index).toBe(1)
  })

  it('crossfade memakai urutan shuffle, bukan index + 1', () => {
    vi.useFakeTimers()
    resetStore([
      track({ id: 'aaaaaaaaaaa', videoId: 'aaaaaaaaaaa' }),
      track({ id: 'bbbbbbbbbbb', videoId: 'bbbbbbbbbbb' }),
      track({ id: 'ccccccccccc', videoId: 'ccccccccccc' }),
      track({ id: 'ddddddddddd', videoId: 'ddddddddddd' }),
    ], {
      isPlaying: true,
      shuffle: true,
      shuffleOrder: [0, 2, 1, 3],
      crossfadeEnabled: true,
      crossfadeSeconds: 5,
    })
    const engine = new AudioEngine()
    engine.attach()
    const audio = activeAudio()
    audio.dispatch('playing')

    audio.duration = 100
    audio.currentTime = 96
    audio.paused = false
    audio.seeking = false
    audio.ended = false
    audio.dispatch('timeupdate')

    // Elemen shuffle berikut setelah 0 adalah 2.
    expect(FakeAudio.instances[1].src).toContain('id=ccccccccccc')

    vi.advanceTimersByTime(5_060)
    expect(usePlayerStore.getState().index).toBe(2)
    expect(usePlayerStore.getState().shuffleOrder).toEqual([0, 2, 1, 3])
  })

  it('crossfade yang dimatikan di tengah transisi mereset kedua deck', () => {
    vi.useFakeTimers()
    resetStore([track(), track({ id: 'bbbbbbbbbbb' })], {
      isPlaying: true,
      crossfadeEnabled: true,
      crossfadeSeconds: 5,
    })
    const engine = new AudioEngine()
    engine.attach()
    const audio = activeAudio()
    audio.dispatch('playing')

    audio.duration = 100
    audio.currentTime = 96
    audio.paused = false
    audio.seeking = false
    audio.ended = false
    audio.dispatch('timeupdate')
    expect(FakeAudio.instances[1].src).toContain('/api/stream')

    usePlayerStore.setState({ crossfadeEnabled: false, automixEnabled: false })
    engine.applyAudioSettings()

    expect(usePlayerStore.getState().index).toBe(0)
    expect(FakeAudio.instances[1].src).toBe('')

    // Timer transisi dibatalkan; tidak ada perpindahan susulan.
    vi.advanceTimersByTime(6_000)
    expect(usePlayerStore.getState().index).toBe(0)
  })
})
