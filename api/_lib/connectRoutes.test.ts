import { describe, expect, it } from 'vitest'
import { isIceServersRequest } from './connectRoutes'

describe('rute ICE yang ditulis ulang', () => {
  it('mengenali penanda rewrite Vercel', () => {
    expect(isIceServersRequest({ url: '/api/connect-session?__soniv=ice-servers' })).toBe(true)
  })

  it('mengenali path asli bila runtime meneruskannya', () => {
    expect(isIceServersRequest({ url: '/api/ice-servers' })).toBe(true)
    expect(isIceServersRequest({ url: '/api/ice-servers?cache=1' })).toBe(true)
  })

  it('tidak menandai rute lain sebagai ICE', () => {
    expect(isIceServersRequest({ url: '/api/connect-session' })).toBe(false)
    expect(isIceServersRequest({ url: '/api/connect-session?code=260480' })).toBe(false)
    expect(isIceServersRequest({ url: '/api/stream?videoId=abc' })).toBe(false)
    expect(isIceServersRequest({ url: undefined })).toBe(false)
  })
})
