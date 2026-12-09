import { describe, expect, it } from 'vitest'
import { resolveConnectTransport } from './connectTransport'
import { firebaseConfig, firebaseConfigured, firebaseTarget } from './firebaseConfig'

describe('konfigurasi Firebase cadangan', () => {
  it('selalu lengkap walau env Vercel tidak diisi', () => {
    expect(firebaseConfigured).toBe(true)
    expect(firebaseConfig.apiKey).toBeTruthy()
    expect(firebaseConfig.authDomain).toBeTruthy()
    expect(firebaseConfig.projectId).toBeTruthy()
    expect(firebaseConfig.appId).toBeTruthy()
    expect(firebaseTarget()).not.toBe('belum')
  })

  it('membuat build tanpa flag memakai jalur LAN', () => {
    expect(resolveConnectTransport('', true)).toBe('lan')
    expect(resolveConnectTransport('', firebaseConfigured)).toBe('lan')
  })

  it('tetap menghormati pilihan LAN eksplisit', () => {
    expect(resolveConnectTransport('lan', true)).toBe('lan')
  })

  it('cloud hanya bila diminta eksplisit', () => {
    expect(resolveConnectTransport('cloud', true)).toBe('cloud')
  })
})
