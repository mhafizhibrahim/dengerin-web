import { ensureConnectAuth } from './connectAuth'
import { fetchIceServers } from './iceServers'
import {
  appendCandidate,
  closeSession,
  parseCloudAnswer,
  publishHostSession,
  subscribeCandidates,
  subscribeSessionWithMeta,
  updateHostSession,
  type CloudSessionDoc,
} from './connectCloud'
import { applyConnectCommand, sessionSnapshot } from './connectCommands'
import { createHostPeer, type ConnectPeer } from './connectWebRtc'
import { audioEngine } from '../player/audioEngine'
import { usePlayerStore } from '../store/playerStore'

const PUBLISH_MS = 1_200
const HEARTBEAT_MS = 20_000
const RTT_MS = 3_000

export interface CloudHostHandle {
  stop(): void
  readonly code: string
}

export interface StartCloudHostInput {
  code: string
  hostName: string
}

function messageForReason(reason: 'timeout' | 'failed' | 'disconnected'): string {
  if (reason === 'timeout') return 'Sambungan langsung lambat. Beralih ke pemutaran HTTP.'
  if (reason === 'disconnected') return 'Ponsel kehilangan sambungan langsung. Beralih ke pemutaran HTTP.'
  return 'Sambungan langsung gagal di jaringan ini. Beralih ke pemutaran HTTP.'
}

/**
 * Jalur host cloud: Firestore untuk signaling + kontrol, WebRTC untuk audio.
 * Bila WebRTC gagal, sesi tetap hidup lewat Firestore sehingga penerima bisa
 * memakai fallback `/api/stream` untuk lagu online.
 */
export async function startCloudHost(input: StartCloudHostInput): Promise<CloudHostHandle> {
  const { code } = input
  await ensureConnectAuth()
  const ice = await fetchIceServers()
  const store = usePlayerStore.getState()
  store.setConnectHasTurn(ice.hasTurn)
  store.setConnectLinkState('connecting')
  store.setConnectRtt(null)
  store.setConnectNotice('')

  const stream = audioEngine.prepareRemoteAudioStream()
  if (!stream) throw new Error('Graf audio ponsel belum siap. Coba putar lagu sekali.')

  let peer: ConnectPeer | null = null
  let stopped = false
  let lastAnswerSdp = ''
  let lastCommandId = ''
  let receiverLastSeenAt = 0
  let publishTimer: ReturnType<typeof setInterval> | null = null
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null
  let rttTimer: ReturnType<typeof setInterval> | null = null
  let publishInFlight = false
  let publishFailures = 0
  let unsubscribeSession: (() => void) | null = null
  let unsubscribeCandidates: (() => void) | null = null

  const publish = async (patch: Partial<CloudSessionDoc> = {}) => {
    if (stopped || publishInFlight) return
    publishInFlight = true
    try {
      await updateHostSession(code, {
        ...sessionSnapshot(),
        hasTurn: ice.hasTurn,
        lastSeenAt: Date.now(),
        ...patch,
      })
      publishFailures = 0
    } catch {
      publishFailures += 1
      // Jangan diam: bila publikasi terus gagal (izin/rules/jaringan), pengguna
      // perlu tahu kenapa ponsel tidak menemukan ruang sambung.
      if (publishFailures === 3 && !stopped) {
        usePlayerStore.getState().setConnectNotice(
          'Sesi cloud gagal diperbarui. Periksa internet, login, dan aturan Firestore.',
        )
      }
    } finally {
      publishInFlight = false
    }
  }

  const handleFallback = (reason: 'timeout' | 'failed' | 'disconnected') => {
    if (stopped) return
    const state = usePlayerStore.getState()
    state.setConnectLinkState('fallback')
    state.setConnectNotice(messageForReason(reason))
    audioEngine.setRemotePlaybackActive(false)
    void publish({ status: 'fallback' })
  }

  try {
    peer = await createHostPeer(stream, {
      onIceCandidate(candidate) {
        void appendCandidate(code, 'hostCandidates', candidate).catch(() => {})
      },
      onConnected() {
        if (stopped) return
        const state = usePlayerStore.getState()
        state.setConnectLinkState('connected')
        state.setConnectNotice('Ponsel tersambung langsung. Suara mengikuti pilihan output.')
        audioEngine.setRemotePlaybackActive(true)
        void publish({ status: 'connected' })
      },
      onFallback: handleFallback,
    }, { iceServers: ice.iceServers })
  } catch (error) {
    usePlayerStore.getState().setConnectLinkState('fallback')
    usePlayerStore.getState().setConnectNotice(messageForReason('failed'))
    throw error
  }

  try {
    const offer = await peer.createOffer()
    await publishHostSession(code, {
      hostName: input.hostName,
      offer: { type: 'offer', sdp: offer },
      hasTurn: ice.hasTurn,
    })
    await publish()
  } catch (error) {
    peer.close()
    throw error
  }

  unsubscribeSession = subscribeSessionWithMeta(code, (raw, exists) => {
    if (stopped || !exists || !raw) return
    const state = usePlayerStore.getState()
    const answer = parseCloudAnswer((raw as { answer?: unknown }).answer)
    if (answer && peer && answer.sdp !== lastAnswerSdp) {
      lastAnswerSdp = answer.sdp
      void peer.acceptAnswer(answer.sdp).catch(() => {
        handleFallback('failed')
      })
    }
    const receiverName = typeof raw.receiverName === 'string' ? raw.receiverName : null
    receiverLastSeenAt = typeof raw.receiverLastSeenAt === 'number' && Number.isFinite(raw.receiverLastSeenAt)
      ? raw.receiverLastSeenAt
      : receiverLastSeenAt
    if (receiverName && receiverName !== state.connectReceiverName) {
      state.setConnectReceiverName(receiverName.slice(0, 80))
    }
    if (raw.receiverOutput === 'host' && state.connectOutputHold) {
      // Ponsel sudah berhenti; desktop boleh berbunyi lagi.
      state.setConnectOutputHold(false)
    }
    const command = raw.command
    if (
      command
      && typeof command === 'object'
      && typeof (command as { id?: unknown }).id === 'string'
      && (command as { id: string }).id !== lastCommandId
    ) {
      lastCommandId = (command as { id: string }).id
      applyConnectCommand(command as Parameters<typeof applyConnectCommand>[0])
      void updateHostSession(code, { command: null }).catch(() => {})
    }
  }, () => {
    if (!stopped) handleFallback('failed')
  })

  unsubscribeCandidates = subscribeCandidates(code, 'receiverCandidates', (candidate) => {
    void peer?.addRemoteCandidate(candidate)
  })

  publishTimer = globalThis.setInterval(() => { void publish() }, PUBLISH_MS)
  heartbeatTimer = globalThis.setInterval(() => {
    const state = usePlayerStore.getState()
    const active = state.connectLinkState === 'connected' || state.connectLinkState === 'fallback'
    // Liveness: ponsel wajib mengirim detak. Tanpa detak 60 detik, hentikan
    // pemutaran dan kembalikan suara ke komputer (tidak boleh bisu selamanya).
    if (receiverLastSeenAt > 0 && active && Date.now() - receiverLastSeenAt > 60_000) {
      stop()
      audioEngine.handleRemoteDisconnectFailsafe()
      return
    }
    if (state.connectLinkState !== 'connected') return
    void updateHostSession(code, { lastSeenAt: Date.now() }).catch(() => {})
  }, HEARTBEAT_MS)
  rttTimer = globalThis.setInterval(() => {
    if (!peer) return
    void peer.readRtt().then((value) => {
      if (!stopped) usePlayerStore.getState().setConnectRtt(value)
    })
  }, RTT_MS)

  // Publikasi cepat saat pengguna mengganti lagu/volume tanpa menunggu interval.
  const unsubscribeStore = usePlayerStore.subscribe((state, previous) => {
    if (stopped) return
    if (
      state.isPlaying === previous.isPlaying
      && state.index === previous.index
      && state.volume === previous.volume
      && state.muted === previous.muted
      && state.connectOutputTarget === previous.connectOutputTarget
      && state.connectOutputHold === previous.connectOutputHold
      && state.shuffle === previous.shuffle
      && state.repeat === previous.repeat
      && state.connectReceiverName === previous.connectReceiverName
    ) return
    void publish()
  })

  const stop = () => {
    if (stopped) return
    stopped = true
    globalThis.clearInterval(publishTimer)
    globalThis.clearInterval(heartbeatTimer)
    globalThis.clearInterval(rttTimer)
    unsubscribeStore()
    unsubscribeSession?.()
    unsubscribeCandidates?.()
    try {
      peer?.close()
    } catch {
      // Sudah tertutup.
    }
    audioEngine.setRemotePlaybackActive(false)
    const state = usePlayerStore.getState()
    state.setConnectRtt(null)
    state.setConnectLinkState('idle')
    state.setConnectReceiverName(null)
    state.setConnectHasTurn(false)
    void closeSession(code).catch(() => {})
  }

  return { stop, code }
}
