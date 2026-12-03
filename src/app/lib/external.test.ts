import { describe, expect, it } from 'vitest'
import { ExternalUrlError, normalizeExternalUrl } from './external'

describe('normalizeExternalUrl', () => {
  it('keeps query encoding and ampersands intact', () => {
    const raw =
      'http://127.0.0.1:3001/api/auth/google/authorize?state=abc&prompt=select_account&redirect_uri=http%3A%2F%2F127.0.0.1%3A3001%2Fcallback'
    const normalized = normalizeExternalUrl(raw)

    expect(normalized).toBe(raw)
    expect(normalized).not.toContain('%253A')
    expect(normalized.split('&')).toHaveLength(3)
  })

  it('accepts a long Google OAuth URL with many parameters', () => {
    const raw = [
      'https://accounts.google.com/o/oauth2/v2/auth?client_id=desktop.apps.googleusercontent.com',
      'redirect_uri=http%3A%2F%2F127.0.0.1%3A3001%2Fapi%2Fauth%2Fgoogle%2Fcomplete',
      'response_type=code',
      'scope=openid%20email%20profile',
      'state=0123456789abcdef0123456789abcdef',
      'nonce=fedcba9876543210fedcba9876543210',
      'prompt=select_account',
      'access_type=offline',
      'include_granted_scopes=true',
      'login_hint=desktop.user%40example.com',
      'custom_param=value+with+plus',
      'g_csrf_token=long-token-with-dots.and-dashes_and_underscores',
      'code_challenge=abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJKLMNOP',
      'code_challenge_method=S256',
      'hd=example.com',
      'authuser=0',
      'hl=id',
    ].join('&')

    expect(raw.length).toBeGreaterThan(500)
    expect(normalizeExternalUrl(raw)).toBe(raw)
  })

  it('rejects empty values, credentials, and non-HTTP schemes', () => {
    expect(() => normalizeExternalUrl('')).toThrow(ExternalUrlError)
    expect(() => normalizeExternalUrl('https://user:pass@github.com/releases')).toThrow(ExternalUrlError)
    expect(() => normalizeExternalUrl('file:///C:/Windows/System32/calc.exe')).toThrow(ExternalUrlError)
  })
})
