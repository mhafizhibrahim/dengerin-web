import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  ConnectLinkState,
  ConnectSession,
  ConnectSessionCommand,
} from '../../../shared/types'
import { ensureConnectAuth } from '../lib/connectAuth'
import { fetchIceServers } from '../lib/iceServers'
import {
  appendCandidate,
  parseCloudOffer,
  parseCloudSession,
  sendReceiverAnswer,
  sendReceiverCommand,
  subscribeCandidates,
  subscribeSession,
  updateReceiverSession,
} from '../lib/connectCloud'
import { createConnectCommand, type ConnectCommandExtras } from '../lib/connectCommands'
import { createReceiverPeer, type ConnectPeer } from '../lib/connectWebRtc'

const HEARTBEAT_MS = 15_000
/** Batas tunggu sebelum penerima diberi tahu bahwa ruang belum ada. */
const ROOM_WAIT_MS = 12_000

export interface CloudReceiverApi {
  session: ConnectSession | null
  connected: boolean
  ready: boolean
  linkState: ConnectLinkState
  transport: 'webrtc' | 'http' | null
  hasTurn: boolean
  notice: string
  error: string
  remoteStream: MediaStream | null
  sendCommand: (type: ConnectSessionCommand['type'], value?: number, extras?: ConnectCommandExtras) => void
  disconnect: () => void
}

export interface CloudReceiverOptions {
  code: string
  enabled: boolean
  receiverName: string
}

function fallbackMessage(reason: 'timeout' | 'failed' | 'disconnected'): string {
  if (reason === 'timeout') return 'Sambungan langsung lambat. Beralih ke pemutaran HTTP.'
  if (reason === 'disconnected') return 'Sambungan langsung terputus. Beralih ke pemutaran HTTP.'
  return 'Sambungan langsung gagal di jaringan ini. Beralih ke pemutaran HTTP.'
}

/**
 * Penerima cloud: Firestore untuk sesi + signaling, WebRTC untuk audio,
 * `/api/stream` sebagai fallback lagu online. Hook hanya aktif saat mode cloud.
 */
export function useConnectReceiverCloud({ code, enabled, receiverName }: CloudReceiverOptions): CloudReceiverApi {
  const [session, setSession] = useState<ConnectSession | null>(null)
  const [ready, setReady] = useState(false)
  const [linkState, setLinkState] = useState<ConnectLinkState>('idle')
  const [transport, setTransport] = useState<'webrtc' | 'http' | null>(null)
  const [hasTurn, setHasTurn] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null)
  const peerRef = useRef<ConnectPeer | null>(null)
  const codeRef = useRef(code)
  const nameRef = useRef(receiverName)

  codeRef.current = code
  nameRef.current = receiverName

  useEffect(() => {
    if (!enabled || !/^\d{6}$/.test(code)) {
      setSession(null)
      setReady(false)
      setLinkState('idle')
      setTransport(null)
      setRemoteStream(null)
      setNotice('')
      setError('')
      return
    }

    let cancelled = false
    let answerSent = false
    let unsubscribeSession: (() => void) | null = null
    let unsubscribeCandidates: (() => void) | null = null
    let heartbeat: ReturnType<typeof setInterval> | null = null
    let roomTimer: ReturnType<typeof setTimeout> | null = null
    let seenSession = false

    setReady(false)
    setError('')
    setNotice('')
    setLinkState('connecting')
    setTransport(null)

    const start = async () => {
      try {
        await ensureConnectAuth()
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : 'Autentikasi sambung perangkat gagal.')
          setLinkState('idle')
        }
        return
      }
      if (cancelled) return
      const ice = await fetchIceServers()
      if (cancelled) return
      setHasTurn(ice.hasTurn)
      setReady(true)

      unsubscribeCandidates = subscribeCandidates(code, 'hostCandidates', (candidate) => {
        void peerRef.current?.addRemoteCandidate(candidate)
      })

      unsubscribeSession = subscribeSession(code, (raw) => {
        if (cancelled) return
        if (raw && roomTimer) {
          globalThis.clearTimeout(roomTimer)
          roomTimer = null
        }
        if (!raw) {
          if (seenSession) {
            setError('Komputer menutup sesi sambung.')
            setLinkState('disconnected')
          }
          setSession(null)
          return
        }
        seenSession = true
        const parsed = parseCloudSession(code, raw)
        if (!parsed) {
          setError('Komputer menutup sesi sambung.')
          setLinkState('disconnected')
          setSession(null)
          return
        }
        setSession(parsed)
        setError('')

        const offer = parseCloudOffer((raw as { offer?: unknown }).offer)
        if (offer && !peerRef.current) {
          const peer = createReceiverPeer({
            onIceCandidate(candidate) {
              void appendCandidate(code, 'receiverCandidates', candidate).catch(() => {})
            },
            onTrack(stream) {
              if (cancelled) return
              setRemoteStream(stream)
              // Tandai WebRTC siap menerima audio segera saat track datang.
              // onConnected akan mengunci status connected; ini mencegah UI/effect
              // terjebak menunggu flag transport padahal stream sudah ada.
              setTransport((prev) => (prev === 'http' ? prev : 'webrtc'))
            },
            onConnected() {
              if (cancelled) return
              setLinkState('connected')
              setTransport('webrtc')
              setNotice('')
            },
            onFallback(reason) {
              if (cancelled) return
              // Hapus stream WebRTC stale agar receiver jatuh ke fallback HTTP.
              setRemoteStream(null)
              setLinkState('fallback')
              setTransport('http')
              setNotice(fallbackMessage(reason))
              void updateReceiverSession(code, { status: 'fallback' }).catch(() => {})
            },
          }, { iceServers: ice.iceServers })
          peerRef.current = peer
          void peer.acceptOffer(offer.sdp)
            .then((answer) => {
              if (cancelled || answerSent) return
              answerSent = true
              return sendReceiverAnswer(code, { type: 'answer', sdp: answer }, nameRef.current)
            })
            .catch(() => {
              if (cancelled) return
              setLinkState('fallback')
              setTransport('http')
              setNotice('Sambungan langsung gagal dibuat. Beralih ke pemutaran HTTP.')
            })
        }

        if (raw.status === 'fallback') {
          // Bersihkan stream WebRTC stale saat sesi sudah dinyatakan fallback.
          setRemoteStream(null)
          setLinkState('fallback')
          setTransport('http')
        }
      }, () => {
        if (!cancelled) {
          setError('Sesi cloud tidak dapat dibaca. Periksa koneksi dan aturan Firestore.')
          setLinkState('disconnected')
        }
      })

      roomTimer = globalThis.setTimeout(() => {
        if (cancelled || seenSession) return
        setError('Ruang sambung belum ditemukan. Pastikan panel Sambung ponsel di komputer sudah terbuka dengan kode yang sama.')
      }, ROOM_WAIT_MS)
    }

    void start()

    heartbeat = globalThis.setInterval(() => {
      if (cancelled || !answerSent) return
      void updateReceiverSession(code, { receiverLastSeenAt: Date.now() }).catch(() => {})
    }, HEARTBEAT_MS)

    return () => {
      cancelled = true
      if (heartbeat) globalThis.clearInterval(heartbeat)
      if (roomTimer) globalThis.clearTimeout(roomTimer)
      unsubscribeSession?.()
      unsubscribeCandidates?.()
      try {
        peerRef.current?.close()
      } catch {
        // Peer mungkin sudah tertutup.
      }
      peerRef.current = null
      setRemoteStream(null)
    }
  }, [code, enabled])

  // Host bisa menghapus dokumen saat berhenti; putuskan juga sisi penerima.
  const disconnect = useCallback(() => {
    const active = codeRef.current
    try {
      peerRef.current?.close()
    } catch {
      // Sudah tertutup.
    }
    peerRef.current = null
    setRemoteStream(null)
    setSession(null)
    setLinkState('disconnected')
    setTransport(null)
    if (/^\d{6}$/.test(active)) {
      void updateReceiverSession(active, { receiverName: null, receiverOutput: 'host' }).catch(() => {})
    }
  }, [])

  const sendCommand = useCallback((
    type: ConnectSessionCommand['type'],
    value?: number,
    extras?: ConnectCommandExtras,
  ) => {
    const active = codeRef.current
    if (!/^\d{6}$/.test(active)) return
    void sendReceiverCommand(active, createConnectCommand(type, value, extras)).catch(() => {
      setError('Perintah belum terkirim. Periksa jaringan dan coba lagi.')
    })
  }, [])

  const connected = Boolean(session)

  return {
    session,
    connected,
    ready,
    linkState,
    transport,
    hasTurn,
    notice,
    error,
    remoteStream,
    sendCommand,
    disconnect,
  }
}
