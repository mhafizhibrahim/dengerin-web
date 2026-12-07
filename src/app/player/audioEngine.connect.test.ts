import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiTrack, ConnectSessionTrack } from '../../../shared/types'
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
  pause = vi.fn(() => { this.paused = true })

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
}

type FakeParam = {
  value: number
  setTargetAtTime: ReturnType<typeof vi.fn>
  cancelScheduledValues: ReturnType<typeof vi.fn>
  setValueAtTime: ReturnType<typeof vi.fn>
  linearRampToValueAtTime: ReturnType<typeof vi.fn>
  setValueCurveAtTime: ReturnType<typeof vi.fn>
}

function fakeParam(value = 1): FakeParam {
  return {
    value,
    setTargetAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    setValueCurveAtTime: vi.fn(),
  }
}

type FakeNode = {
  connect: ReturnType<typeof vi.fn>
  disconnect: ReturnType<typeof vi.fn>
}

function fakeNode(): FakeNode {
  return { connect: vi.fn(), disconnect: vi.fn() }
}

class FakeGainNode {
  gain = fakeParam(1)
  connect = vi.fn()
  disconnect = vi.fn()
}

class FakeBiquadFilterNode {
  type = 'peaking'
  frequency = fakeParam(0)
  Q = fakeParam(1)
  gain = fakeParam(0)
  connect = vi.fn()
  disconnect = vi.fn()
}

class FakeAnalyserNode {
  fftSize = 2048
  smoothingTimeConstant = 0.78
  connect = vi.fn()
  disconnect = vi.fn()
  getByteTimeDomainData = vi.fn()
}

class FakeSourceNode {
  connect = vi.fn()
  disconnect = vi.fn()
}

class FakeDestinationNode {
  stream: MediaStream
  connect = vi.fn()
  disconnect = vi.fn()

  constructor(id: string) {
    this.stream = { id } as unknown as MediaStream
  }
}

class FakeAudioContext {
  static instances: FakeAudioContext[] = []

  state = 'running'
  currentTime = 0
  destination = fakeNode()
  gains: FakeGainNode[] = []
  setSinkId = vi.fn(async () => {})
  resume = vi.fn(async () => {})
  createMediaStreamDestination = vi.fn(() => new FakeDestinationNode(`dest-${this.destinations++}`))
  createMediaElementSource = vi.fn(() => new FakeSourceNode())
  private destinations = 0

  constructor() {
    FakeAudioContext.instances.push(this)
  }

  createGain(): FakeGainNode {
    const node = new FakeGainNode()
    this.gains.push(node)
    return node
  }

  createBiquadFilter(): FakeBiquadFilterNode {
    return new FakeBiquadFilterNode()
  }

  createAnalyser(): FakeAnalyserNode {
    return new FakeAnalyserNode()
  }
}

function track(overrides: Partial<ConnectSessionTrack> = {}): ConnectSessionTrack {
  return {
    id: 'aaaaaaaaaaa',
    videoId: 'dQw4w9WgXcQ',
    title: 'Lagu Uji',
    artist: 'Artis Uji',
    coverUrl: '',
    duration: 200,
    ...overrides,
  }
}

function resetConnectState(): void {
  usePlayerStore.setState((state) => ({
    ...state,
    connectCode: '260480',
    connectReceiverName: null,
    connectOutputTarget: 'host',
    connectOutputHold: false,
    connectSinkId: '',
    connectSinkLabel: '',
    connectLinkState: 'idle',
    connectRttMs: null,
    connectHasTurn: false,
    connectNotice: '',
    isPlaying: false,
  }))
}

beforeEach(() => {
  FakeAudio.instances = []
  FakeAudioContext.instances = []
  vi.stubGlobal('Audio', FakeAudio)
  const fakeWindow = globalThis.window as unknown as Record<string, unknown>
  fakeWindow.AudioContext = FakeAudioContext
  resetConnectState()
})

afterEach(() => {
  vi.unstubAllGlobals()
  usePlayerStore.setState({ isPlaying: false, connectOutputTarget: 'host', connectOutputHold: false })
})

function createEngine(): AudioEngine {
  const engine = new AudioEngine()
  engine.attach()
  usePlayerStore.getState().playQueue([
    {
      id: track().id,
      title: track().title,
      artist: track().artist,
      artists: [track().artist],
      duration: track().duration,
      thumbnail: '',
      videoId: track().videoId,
    },
  ])
  return engine
}

describe('AudioEngine jalur audio ponsel', () => {
  it('prepareRemoteAudioStream idempoten dan mengembalikan stream yang sama', () => {
    const engine = createEngine()
    const ctx = FakeAudioContext.instances[0]
    const first = engine.prepareRemoteAudioStream()
    const second = engine.prepareRemoteAudioStream()
    expect(first).not.toBeNull()
    expect(second).toBe(first)
    expect(ctx.createMediaStreamDestination).toHaveBeenCalledTimes(1)
    expect(engine.getRemoteAudioStream()).toBe(first)
  })

  it('membisukan PC dan membuka gain ponsel saat output ponsel aktif', () => {
    const engine = createEngine()
    engine.prepareRemoteAudioStream()
    const ctx = FakeAudioContext.instances[0]
    const [sleepGain, localGain, phoneGain] = ctx.gains
    usePlayerStore.setState({ connectOutputTarget: 'phone', volume: 0.5, muted: false })
    engine.setRemotePlaybackActive(true)

    expect(localGain.gain.setTargetAtTime).toHaveBeenLastCalledWith(0, expect.any(Number), expect.any(Number))
    expect(phoneGain.gain.setTargetAtTime).toHaveBeenLastCalledWith(1, expect.any(Number), expect.any(Number))
    expect(sleepGain.gain.setTargetAtTime).toHaveBeenLastCalledWith(1, expect.any(Number), expect.any(Number))
  })

  it('volume komputer tidak mengubah gain ponsel', () => {
    const engine = createEngine()
    engine.prepareRemoteAudioStream()
    const ctx = FakeAudioContext.instances[0]
    const [, localGain, phoneGain] = ctx.gains
    usePlayerStore.setState({ connectOutputTarget: 'phone', volume: 0.1, muted: true })
    engine.setRemotePlaybackActive(true)
    expect(phoneGain.gain.setTargetAtTime).toHaveBeenLastCalledWith(1, expect.any(Number), expect.any(Number))
    // Mute PC tetap mematikan speaker lokal tanpa menyentuh ponsel.
    expect(localGain.gain.setTargetAtTime).toHaveBeenLastCalledWith(0, expect.any(Number), expect.any(Number))
  })

  it('failsafe menghentikan pemutaran dan mengembalikan output ke komputer', () => {
    const engine = createEngine()
    engine.prepareRemoteAudioStream()
    usePlayerStore.setState({
      isPlaying: true,
      connectOutputTarget: 'phone',
      connectOutputHold: true,
      connectLinkState: 'connected',
    })
    engine.setRemotePlaybackActive(true)
    const audio = FakeAudio.instances[0]

    engine.handleRemoteDisconnectFailsafe()

    const state = usePlayerStore.getState()
    expect(audio.pause).toHaveBeenCalled()
    expect(state.isPlaying).toBe(false)
    expect(state.connectOutputTarget).toBe('host')
    expect(state.connectOutputHold).toBe(false)
    expect(state.connectLinkState).toBe('disconnected')
    expect(state.connectNotice.length).toBeGreaterThan(0)
  })

  it('applyOutputSink memakai AudioContext.setSinkId lebih dulu', async () => {
    const engine = createEngine()
    const ctx = FakeAudioContext.instances[0]
    usePlayerStore.setState({ connectSinkId: 'device-123' })
    await engine.applyOutputSink()
    expect(ctx.setSinkId).toHaveBeenCalledWith('device-123')
  })

  it('tidak membuat MediaElementAudioSourceNode ganda untuk elemen yang sama', () => {
    const engine = createEngine()
    const ctx = FakeAudioContext.instances[0]
    expect(ctx.createMediaElementSource).toHaveBeenCalledTimes(2)
    engine.primeAudioGraph()
    engine.primeAudioGraph()
    expect(ctx.createMediaElementSource).toHaveBeenCalledTimes(2)
  })
})
