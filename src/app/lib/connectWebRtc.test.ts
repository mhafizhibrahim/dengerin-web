import { describe, expect, it } from 'vitest'
import { tuneOpusMusicSdp } from './connectWebRtc'

const SDP = [
  'v=0',
  'o=- 1 1 IN IP4 127.0.0.1',
  'm=audio 9 UDP/TLS/RTP/SAVPF 111',
  'a=rtpmap:111 opus/48000/2',
  'a=fmtp:111 minptime=10;useinbandfec=1',
].join('\r\n')

describe('tuning SDP Opus', () => {
  it('menambahkan stereo dan bitrate musik tanpa duplikasi', () => {
    const tuned = tuneOpusMusicSdp(SDP)
    expect(tuned).toContain('stereo=1')
    expect(tuned).toContain('sprop-stereo=1')
    expect(tuned).toContain('maxaveragebitrate=192000')
    expect(tuned.match(/minptime=/g)).toHaveLength(1)
  })

  it('idempoten saat dipanggil berulang', () => {
    const once = tuneOpusMusicSdp(SDP)
    const twice = tuneOpusMusicSdp(once)
    expect(twice).toBe(once)
  })

  it('tidak mengubah SDP tanpa Opus', () => {
    const pcm = 'v=0\r\nm=audio 9 RTP/AVP 0\r\na=rtpmap:0 PCMU/8000'
    expect(tuneOpusMusicSdp(pcm)).toBe(pcm)
  })

  it('menyisipkan fmtp bila rtpmap Opus tidak punya fmtp', () => {
    const withoutFmtp = 'v=0\r\nm=audio 9 RTP/AVP 111\r\na=rtpmap:111 opus/48000/2'
    const tuned = tuneOpusMusicSdp(withoutFmtp)
    expect(tuned).toContain('a=fmtp:111')
    expect(tuned).toContain('stereo=1')
  })
})
