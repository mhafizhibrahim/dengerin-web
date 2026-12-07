import { describe, expect, it } from 'vitest'
import {
  buildConnectUrl,
  canonicalConnectUrl,
  connectSubdomainRedirect,
  isCanonicalConnectHost,
  resolveScannedConnectTarget,
} from './connectAddress'

const TOKEN = 'a'.repeat(48)

describe('alamat Connect kanonik', () => {
  it('membuat tautan kanonik tanpa path ganda', () => {
    expect(canonicalConnectUrl('260480')).toBe('https://soniv.my.id/connect?code=260480')
    expect(buildConnectUrl('https://soniv.my.id/connect', '260480'))
      .toBe('https://soniv.my.id/connect?code=260480')
  })

  it('tidak menambahkan token pada domain kanonik', () => {
    const url = new URL(buildConnectUrl('https://soniv.my.id', '260480', TOKEN))
    expect(url.searchParams.has('token')).toBe(false)
  })

  it('tetap menambahkan token untuk alamat LAN lama', () => {
    const url = new URL(buildConnectUrl('http://192.168.1.10:3001', '260480', TOKEN))
    expect(url.pathname).toBe('/connect')
    expect(url.searchParams.get('token')).toBe(TOKEN)
  })

  it('mengenali host kanonik dan alias lama', () => {
    expect(isCanonicalConnectHost('soniv.my.id')).toBe(true)
    expect(isCanonicalConnectHost('connect.soniv.my.id')).toBe(true)
    expect(isCanonicalConnectHost('evil.example.com')).toBe(false)
  })

  it('mengalihkan subdomain lama ke origin kanonik dengan kode', () => {
    expect(connectSubdomainRedirect('https://connect.soniv.my.id/connect?code=260480&x=1'))
      .toBe('https://soniv.my.id/connect?code=260480')
    expect(connectSubdomainRedirect('https://soniv.my.id/connect?code=260480')).toBeNull()
  })

  it('QR alias lama diarahkan ke kanonik, origin yang sama tidak diulang', () => {
    const scanned = resolveScannedConnectTarget(
      'https://connect.soniv.my.id/connect?code=260480',
      'https://example.com',
    )
    expect(scanned.code).toBe('260480')
    expect(scanned.redirectUrl).toBe('https://soniv.my.id/connect?code=260480')

    const same = resolveScannedConnectTarget(
      'https://soniv.my.id/connect?code=260480',
      'https://soniv.my.id',
    )
    expect(same).toEqual({ code: '260480', redirectUrl: null })
  })
})
