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
})
