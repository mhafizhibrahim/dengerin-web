/** Parameter Opus yang menjaga stereo, bitrate musik, dan latensi wajar. */
const OPUS_PARAMS: Record<string, string> = {
  stereo: '1',
  'sprop-stereo': '1',
  maxaveragebitrate: '192000',
  cbr: '0',
  usedtx: '0',
  useinbandfec: '1',
  minptime: '10',
}

const DEFAULT_TIMEOUT_MS = 8_000
const DISCONNECT_GRACE_MS = 3_000

export interface ConnectPeerHandlers {
  onIceCandidate(candidate: RTCIceCandidateInit): void
  onTrack?(stream: MediaStream): void
  onConnected(): void
  onFallback(reason: 'timeout' | 'failed' | 'disconnected'): void
  onStats?(rttMs: number | null): void
}

export interface ConnectPeerOptions {
  iceServers: RTCIceServer[]
  timeoutMs?: number
  disconnectGraceMs?: number
}

export interface ConnectPeer {
  readonly peer: RTCPeerConnection
  createOffer(): Promise<string>
  acceptOffer(sdp: string): Promise<string>
  acceptAnswer(sdp: string): Promise<void>
  addRemoteCandidate(candidate: RTCIceCandidateInit | null): Promise<void>
  readRtt(): Promise<number | null>
  close(): void
}

export interface ConnectPeerDeps {
  peerFactory?: (config: RTCConfiguration) => RTCPeerConnection
  setTimeout?: typeof setTimeout
  clearTimeout?: typeof clearTimeout
}

/**
 * Sisipkan parameter Opus stereo ke SDP tanpa menduplikasi parameter yang
 * sudah ada. Aman dipanggil berulang (idempoten).
 */
export function tuneOpusMusicSdp(sdp: string, bitrate = 192_000): string {
  if (!sdp) return sdp
  const newline = sdp.includes('\r\n') ? '\r\n' : '\n'
  const lines = sdp.split(/\r\n|\n/)
  const opusPayloads = new Set<string>()
  const fmtpPayloads = new Set<string>()
  for (const line of lines) {
    const rtpmap = /^a=rtpmap:(\d+)\s+opus\/48000\/2/i.exec(line)
    if (rtpmap) opusPayloads.add(rtpmap[1])
    const fmtp = /^a=fmtp:(\d+)\s/i.exec(line)
    if (fmtp) fmtpPayloads.add(fmtp[1])
  }
  if (!opusPayloads.size) return sdp

  const params: Record<string, string> = { ...OPUS_PARAMS, maxaveragebitrate: String(bitrate) }
  const output: string[] = []
  for (const line of lines) {
    const fmtp = /^a=fmtp:(\d+)\s*(.*)$/i.exec(line)
    if (fmtp && opusPayloads.has(fmtp[1])) {
      const merged = mergeFmtpWith(fmtp[2], params)
      output.push(`a=fmtp:${fmtp[1]} ${merged}`)
      continue
    }
    output.push(line)
    const rtpmap = /^a=rtpmap:(\d+)\s+opus\/48000\/2/i.exec(line)
    if (rtpmap && !fmtpPayloads.has(rtpmap[1])) {
      output.push(`a=fmtp:${rtpmap[1]} ${mergeFmtpWith('', params)}`)
    }
  }
  return output.join(newline)
}

function mergeFmtpWith(current: string, params: Record<string, string>): string {
  const merged = new Map<string, string>()
  for (const part of current.split(';')) {
    const separator = part.indexOf('=')
    if (separator < 0) continue
    const key = part.slice(0, separator).trim()
    if (!key) continue
    merged.set(key, part.slice(separator + 1).trim())
  }
  for (const [key, value] of Object.entries(params)) merged.set(key, value)
  return [...merged.entries()].map(([key, value]) => `${key}=${value}`).join(';')
}

function tuneSdp(sdp: string): string {
  return tuneOpusMusicSdp(sdp)
}

function defaultPeerFactory(config: RTCConfiguration): RTCPeerConnection {
  return new RTCPeerConnection(config)
}

async function readRtt(peer: RTCPeerConnection): Promise<number | null> {
  try {
    const stats = await peer.getStats()
    let best: number | null = null
    stats.forEach((report) => {
      const record = report as RTCStats & {
        state?: string
        selected?: boolean
        currentRoundTripTime?: number
      }
      if (record.type !== 'candidate-pair') return
      if (record.state !== 'succeeded' && !record.selected) return
      if (typeof record.currentRoundTripTime !== 'number') return
      const ms = record.currentRoundTripTime * 1_000
      if (best === null || ms < best) best = ms
    })
    return best
  } catch {
    return null
  }
}

interface PeerController extends ConnectPeer {
  configure(): void
}

function createBasePeer(
  handlers: ConnectPeerHandlers,
  options: ConnectPeerOptions,
  deps: ConnectPeerDeps = {},
): PeerController {
  const factory = deps.peerFactory ?? defaultPeerFactory
  const schedule = deps.setTimeout ?? globalThis.setTimeout
  const cancel = deps.clearTimeout ?? globalThis.clearTimeout
  const peer = factory({ iceServers: options.iceServers })
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const graceMs = options.disconnectGraceMs ?? DISCONNECT_GRACE_MS

  let connected = false
  let finished = false
  let restarted = false
  let timeoutHandle: ReturnType<typeof setTimeout> | null = null
  let graceHandle: ReturnType<typeof setTimeout> | null = null

  const clearTimers = () => {
    if (timeoutHandle !== null) cancel(timeoutHandle)
    timeoutHandle = null
    if (graceHandle !== null) cancel(graceHandle)
    graceHandle = null
  }

  const fail = (reason: 'timeout' | 'failed' | 'disconnected') => {
    if (finished) return
    finished = true
    clearTimers()
    handlers.onFallback(reason)
    try {
      peer.close()
    } catch {
      // Peer mungkin sudah tertutup oleh browser.
    }
  }

  const onConnected = () => {
    if (finished) return
    if (timeoutHandle !== null) cancel(timeoutHandle)
    timeoutHandle = null
    if (graceHandle !== null) cancel(graceHandle)
    graceHandle = null
    if (connected) return
    connected = true
    handlers.onConnected()
  }

  const onDisconnected = () => {
    if (finished || graceHandle !== null) return
    graceHandle = schedule(() => {
      graceHandle = null
      if (finished) return
      // Setelah pernah tersambung, putus berarti ponsel hilang: jangan coba
      // negosiasi ulang tanpa batas, langsung pakai fallback HTTP/failsafe.
      if (connected || restarted) {
        fail('disconnected')
        return
      }
      restarted = true
      try {
        peer.restartIce()
      } catch {
        fail('disconnected')
      }
    }, graceMs)
  }

  const configure = () => {
    peer.onicecandidate = (event) => {
      if (event.candidate) handlers.onIceCandidate(event.candidate.toJSON())
    }
    peer.ontrack = (event) => {
      const stream = event.streams[0] ?? new MediaStream([event.track])
      handlers.onTrack?.(stream)
    }
    peer.onconnectionstatechange = () => {
      const state = peer.connectionState
      if (state === 'connected') onConnected()
      else if (state === 'disconnected') onDisconnected()
      else if (state === 'failed') fail('failed')
    }
    timeoutHandle = schedule(() => {
      timeoutHandle = null
      if (!connected) fail('timeout')
    }, timeoutMs)
  }

  return {
    peer,
    configure,
    async createOffer(): Promise<string> {
      const offer = await peer.createOffer()
      const sdp = tuneSdp(offer.sdp ?? '')
      await peer.setLocalDescription({ type: 'offer', sdp })
      return sdp
    },
    async acceptOffer(sdp: string): Promise<string> {
      await peer.setRemoteDescription({ type: 'offer', sdp })
      const answer = await peer.createAnswer()
      const tuned = tuneSdp(answer.sdp ?? '')
      await peer.setLocalDescription({ type: 'answer', sdp: tuned })
      return tuned
    },
    async acceptAnswer(sdp: string): Promise<void> {
      await peer.setRemoteDescription({ type: 'answer', sdp })
    },
    async addRemoteCandidate(candidate): Promise<void> {
      if (!candidate) return
      try {
        await peer.addIceCandidate(candidate)
      } catch {
        // Kandidat bisa datang setelah peer ditutup; abaikan.
      }
    },
    readRtt: () => readRtt(peer),
    close(): void {
      finished = true
      clearTimers()
      peer.onicecandidate = null
      peer.ontrack = null
      peer.onconnectionstatechange = null
      try {
        peer.close()
      } catch {
        // Sudah tertutup.
      }
    },
  }
}

/** Host mengirim stream campuran (dua deck crossfade) ke ponsel. */
export async function createHostPeer(
  stream: MediaStream,
  handlers: ConnectPeerHandlers,
  options: ConnectPeerOptions,
  deps: ConnectPeerDeps = {},
): Promise<ConnectPeer> {
  const controller = createBasePeer(handlers, options, deps)
  controller.configure()
  for (const track of stream.getTracks()) {
    try {
      track.contentHint = 'music'
    } catch {
      // contentHint opsional di webview lama.
    }
    try {
      controller.peer.addTrack(track, stream)
    } catch {
      // Track bisa sudah tertutup saat sesi dibatalkan.
    }
  }
  // Batasi bitrate pengirim agar Opus musik tetap stabil di jaringan seluler.
  try {
    const senders = controller.peer.getSenders()
    await Promise.all(senders.map(async (sender) => {
      try {
        const params = sender.getParameters()
        if (!params.encodings || !params.encodings.length) params.encodings = [{}]
        params.encodings[0].maxBitrate = 192_000
        await sender.setParameters(params)
      } catch {
        // Safari/WebKit bisa menolak sebelum negosiasi; abaikan.
      }
    }))
  } catch {
    // getSenders tidak tersedia di implementasi lama.
  }
  return controller
}

/** Penerima hanya menerima audio; tidak pernah mengirim track ke host. */
export function createReceiverPeer(
  handlers: ConnectPeerHandlers,
  options: ConnectPeerOptions,
  deps: ConnectPeerDeps = {},
): ConnectPeer {
  const controller = createBasePeer(handlers, options, deps)
  controller.configure()
  return controller
}
