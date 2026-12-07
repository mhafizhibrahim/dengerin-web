import { describe, expect, it } from 'vitest'
import { resolveConnectTransport } from './connectTransport'

describe('transport Connect', () => {
  it('flag eksplisit menang atas deteksi Firebase', () => {
    expect(resolveConnectTransport('lan', true)).toBe('lan')
    expect(resolveConnectTransport('cloud', false)).toBe('cloud')
  })

  it('default cloud saat Firebase siap, LAN saat tidak', () => {
    expect(resolveConnectTransport('', true)).toBe('cloud')
    expect(resolveConnectTransport('', false)).toBe('lan')
    expect(resolveConnectTransport(undefined, false)).toBe('lan')
  })

  it('nilai tidak dikenal jatuh ke deteksi Firebase', () => {
    expect(resolveConnectTransport('tunnel', true)).toBe('cloud')
    expect(resolveConnectTransport('  ', false)).toBe('lan')
  })
})
