import { describe, expect, it } from 'vitest'
import { candidateFromEvent, parseCloudAnswer, parseCloudOffer, parseCloudSession } from './connectCloud'

const baseDoc = {
  hostName: 'soniv PC',
  createdAt: 1,
  updatedAt: 2,
  expiresAt: 3,
  status: 'connected',
  offer: { type: 'offer', sdp: 'v=0\r\no=- 1 1 IN IP4 127.0.0.1\r\n' },
  answer: { type: 'answer', sdp: 'v=0\r\no=- 2 2 IN IP4 127.0.0.1\r\n' },
  receiverName: 'Ponsel ini',
  hasTurn: true,
  outputTarget: 'phone',
  receiverOutput: 'phone',
  track: { id: 'abc', videoId: 'xyz', title: 'Lagu', artist: 'Artis', coverUrl: '', duration: 100 },
  isPlaying: true,
  positionSec: 42,
  queue: [],
  playlists: [],
  shuffle: true,
  repeat: 'one',
  volume: 0.5,
  command: null,
  lastSeenAt: 10,
  receiverLastSeenAt: 11,
}

describe('dokumen sesi cloud', () => {
  it('memetakan dokumen menjadi ConnectSession', () => {
    const session = parseCloudSession('260480', baseDoc)
    expect(session).not.toBeNull()
    expect(session?.code).toBe('260480')
    expect(session?.outputTarget).toBe('phone')
    expect(session?.transport).toBe('webrtc')
    expect(session?.linkState).toBe('connected')
    expect(session?.track?.title).toBe('Lagu')
    expect(session?.hasTurn).toBe(true)
  })

  it('dokumen tertutup/hilang dianggap tidak ada', () => {
    expect(parseCloudSession('260480', { ...baseDoc, status: 'closed' })).toBeNull()
    expect(parseCloudSession('260480', { hostName: '', status: 'waiting' })).toBeNull()
  })

  it('status fallback memakai transport HTTP', () => {
    const session = parseCloudSession('260480', { ...baseDoc, status: 'fallback' })
    expect(session?.transport).toBe('http')
    expect(session?.linkState).toBe('fallback')
  })

  it('hanya menerima SDP offer/answer yang sah', () => {
    expect(parseCloudOffer({ type: 'offer', sdp: 'v=0\r\n' })?.type).toBe('offer')
    expect(parseCloudOffer({ type: 'offer', sdp: 'bukan sdp' })).toBeNull()
    expect(parseCloudAnswer({ type: 'answer', sdp: 'v=0\r\n' })?.type).toBe('answer')
    expect(parseCloudAnswer({ type: 'offer', sdp: 'v=0\r\n' })).toBeNull()
  })

  it('mengubah event kandidat menjadi JSON yang aman', () => {
    const candidate = candidateFromEvent({
      candidate: {
        candidate: 'candidate:1 1 udp 1 1.2.3.4 5000 typ host',
        sdpMid: '0',
        sdpMLineIndex: 0,
        toJSON: () => ({ candidate: 'candidate:1 1 udp 1 1.2.3.4 5000 typ host', sdpMid: '0', sdpMLineIndex: 0 }),
      },
    } as unknown as RTCPeerConnectionIceEvent)
    expect(candidate?.candidate).toContain('candidate:1')
    expect(candidateFromEvent({ candidate: null } as unknown as RTCPeerConnectionIceEvent)).toBeNull()
  })
})
