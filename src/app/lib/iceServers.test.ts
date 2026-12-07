import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_STUN, fetchIceServers, resetIceServersCache } from './iceServers'

beforeEach(() => {
  resetIceServersCache()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  resetIceServersCache()
})

describe('klien ICE servers', () => {
  it('memakai kredensial TURN dari endpoint lalu menyimpannya sebentar', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        iceServers: [{ urls: 'turn:relay.example.com:3478', username: 'u', credential: 'p' }],
        hasTurn: true,
      }),
    }))
    vi.stubGlobal('fetch', fetchMock)

    const payload = await fetchIceServers()
    expect(payload.hasTurn).toBe(true)
    expect(payload.iceServers[0]?.urls).toBe('turn:relay.example.com:3478')

    const second = await fetchIceServers()
    expect(second).toBe(payload)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('jatuh ke STUN saat endpoint gagal', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new Error('offline')
    }))
    const payload = await fetchIceServers()
    expect(payload.hasTurn).toBe(false)
    expect(payload.iceServers).toEqual(DEFAULT_STUN)
  })

  it('jatuh ke STUN saat respons tidak valid', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({ nope: true }),
    })))
    const payload = await fetchIceServers()
    expect(payload.hasTurn).toBe(false)
    expect(payload.iceServers).toEqual(DEFAULT_STUN)
  })
})
