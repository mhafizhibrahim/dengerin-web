import { describe, expect, it } from 'vitest'
import { isAllowedOrigin } from './standalone'

describe('standalone CORS allowlist', () => {
  it('mengizinkan origin connect tunnel resmi', () => {
    expect(isAllowedOrigin('https://connect.soniv.my.id')).toBe(true)
  })

  it('menolak origin asing', () => {
    expect(isAllowedOrigin('https://evil.com')).toBe(false)
    expect(isAllowedOrigin('https://connect.soniv.my.id.evil.com')).toBe(false)
    expect(isAllowedOrigin('http://connect.soniv.my.id')).toBe(false)
  })
})
