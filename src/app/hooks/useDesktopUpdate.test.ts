import { describe, expect, it } from 'vitest'
import { DESKTOP_RELEASES_PAGE_URL } from '../../config/desktopRelease'
import { resolveDesktopUpdate } from './useDesktopUpdate'

describe('status pembaruan desktop', () => {
  it('404 releases/latest menjadi status ramah, bukan error', () => {
    const state = resolveDesktopUpdate(404, null, '1.0.0')
    expect(state).toEqual({
      status: 'unpublished',
      currentVersion: '1.0.0',
      latestVersion: '',
      url: DESKTOP_RELEASES_PAGE_URL,
    })
  })

  it('kegagalan server tetap dianggap error', () => {
    expect(resolveDesktopUpdate(500, null, '1.0.0')).toBeNull()
  })

  it('tag yang lebih baru ditandai tersedia', () => {
    const state = resolveDesktopUpdate(200, { tag_name: 'v1.2.0' }, '1.0.0')
    expect(state?.status).toBe('available')
    expect(state?.latestVersion).toBe('1.2.0')
  })

  it('tag yang sama tidak menawarkan pembaruan', () => {
    expect(resolveDesktopUpdate(200, { tag_name: 'v1.0.0' }, '1.0.0')?.status).toBe('current')
  })
})
