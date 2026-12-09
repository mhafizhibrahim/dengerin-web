import { describe, expect, it } from 'vitest'
import { resolveConnectTransport } from './connectTransport'

describe('transport Connect', () => {
  it('cloud hanya dipilih secara eksplisit', () => {
    expect(resolveConnectTransport('cloud', false)).toBe('cloud')
    expect(resolveConnectTransport('cloud', true)).toBe('cloud')
  })

  it('default selalu LAN, termasuk saat Firebase siap', () => {
    expect(resolveConnectTransport('', true)).toBe('lan')
    expect(resolveConnectTransport('', false)).toBe('lan')
    expect(resolveConnectTransport(undefined, false)).toBe('lan')
  })

  it('nilai tidak dikenal jatuh ke LAN', () => {
    expect(resolveConnectTransport('tunnel', true)).toBe('lan')
    expect(resolveConnectTransport('  ', false)).toBe('lan')
  })
})
