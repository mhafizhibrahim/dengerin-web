import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { DEFAULT_STUN_SERVERS, handleIceServers, resolveIceServers } from './iceServers.js'

type HeaderMap = Map<string, string>

interface FakeResponse {
  statusCode: number
  headersSent: boolean
  writableEnded: boolean
  body: string
  headers: HeaderMap
  setHeader: (name: string, value: string | number) => void
  getHeader: (name: string) => string | undefined
  end: (chunk?: string) => void
}

function createRes(): FakeResponse {
  const headers: HeaderMap = new Map()
  return {
    statusCode: 0,
    headersSent: false,
    writableEnded: false,
    body: '',
    headers,
    setHeader(name, value) {
      headers.set(name.toLowerCase(), String(value))
    },
    getHeader(name) {
      return headers.get(name.toLowerCase())
    },
    end(chunk) {
      if (chunk) this.body += chunk
      this.headersSent = true
      this.writableEnded = true
    },
  }
}

function createReq(method: string, origin?: string): IncomingMessage {
  return { method, headers: origin ? { origin } : {} } as unknown as IncomingMessage
}

function run(req: IncomingMessage, res: FakeResponse): Promise<void> {
  return handleIceServers(req, res as unknown as ServerResponse)
}

function parseBody(res: FakeResponse): { iceServers: Array<{ urls: string | string[] }>; hasTurn: boolean } {
  return JSON.parse(res.body)
}

beforeEach(() => {
  delete process.env.SONIV_TURN_ICE_SERVERS_JSON
  delete process.env.SONIV_METERED_DOMAIN
  delete process.env.SONIV_METERED_API_KEY
  delete process.env.SONIV_TURN_API_URL
  delete process.env.SONIV_TURN_API_KEY
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('endpoint ICE servers', () => {
  it('tanpa env TURN mengembalikan STUN dan hasTurn false', async () => {
    const res = createRes()
    await run(createReq('GET'), res)
    expect(res.statusCode).toBe(200)
    expect(res.getHeader('cache-control')).toBe('private, no-store')
    const body = parseBody(res)
    expect(body.hasTurn).toBe(false)
    expect(body.iceServers).toEqual(DEFAULT_STUN_SERVERS)
  })

  it('JSON self-host TURN menandai hasTurn true', async () => {
    vi.stubEnv('SONIV_TURN_ICE_SERVERS_JSON', JSON.stringify([
      { urls: 'turn:turn.example.com:3478', username: 'user', credential: 'secret' },
    ]))
    const payload = await resolveIceServers()
    expect(payload.hasTurn).toBe(true)
    expect(payload.iceServers.some((entry) => String(entry.urls).startsWith('turn:'))).toBe(true)
    // STUN default tetap disertakan sebagai cadangan.
    expect(payload.iceServers.some((entry) => entry.urls === DEFAULT_STUN_SERVERS[0].urls)).toBe(true)
  })

  it('Metered menerbitkan kredensial dan API key tidak bocor ke respons', async () => {
    vi.stubEnv('SONIV_METERED_DOMAIN', 'soniv.metered.live')
    vi.stubEnv('SONIV_METERED_API_KEY', 'super-secret-key')
    const fetchMock = vi.fn(async (_input: RequestInfo | URL) => ({
      ok: true,
      json: async () => [
        { urls: 'turn:global.relay.metered.ca:80', username: 'temp-user', credential: 'temp-pass' },
      ],
    }))
    vi.stubGlobal('fetch', fetchMock)

    const res = createRes()
    await run(createReq('GET'), res)

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const calledUrl = String(fetchMock.mock.calls[0]?.[0] ?? '')
    expect(calledUrl).toContain('https://soniv.metered.live/api/v1/turn/credentials')
    expect(calledUrl).toContain('apiKey=super-secret-key')
    const body = parseBody(res)
    expect(body.hasTurn).toBe(true)
    expect(res.body).not.toContain('super-secret-key')
    expect(body.iceServers.some((entry) => entry.urls === 'turn:global.relay.metered.ca:80')).toBe(true)
  })

  it('provider gagal tetap mengembalikan 200 dengan STUN', async () => {
    vi.stubEnv('SONIV_TURN_API_URL', 'https://turn.example.com/credentials')
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new Error('jaringan putus')
    }))
    const res = createRes()
    await run(createReq('GET'), res)
    expect(res.statusCode).toBe(200)
    const body = parseBody(res)
    expect(body.hasTurn).toBe(false)
    expect(body.iceServers).toEqual(DEFAULT_STUN_SERVERS)
  })

  it('OPTIONS dari webview Tauri mendapat CORS yang benar', async () => {
    const res = createRes()
    await run(createReq('OPTIONS', 'http://tauri.localhost'), res)
    expect(res.statusCode).toBe(204)
    expect(res.getHeader('access-control-allow-origin')).toBe('http://tauri.localhost')
    expect(res.getHeader('access-control-allow-methods')).toContain('GET')
  })

  it('menolak metode selain GET/HEAD', async () => {
    const res = createRes()
    await run(createReq('POST'), res)
    expect(res.statusCode).toBe(405)
    expect(res.getHeader('allow')).toContain('GET')
  })
})
