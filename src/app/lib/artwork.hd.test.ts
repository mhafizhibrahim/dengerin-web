import { describe, expect, it } from 'vitest'
import {
  categoryArtworkFallback,
  isLetterAvatarArtwork,
  playlistCollageCovers,
  safeArtworkUrl,
  upgradeArtworkSize,
} from './artwork'

describe('upgradeArtworkSize', () => {
  it('menaikkan thumbnail YouTube ke varian HD', () => {
    expect(upgradeArtworkSize('https://i.ytimg.com/vi/abcdefghijk/default.jpg'))
      .toBe('https://i.ytimg.com/vi/abcdefghijk/sddefault.jpg')
    expect(upgradeArtworkSize('https://i.ytimg.com/vi/abcdefghijk/mqdefault.jpg'))
      .toBe('https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg')
  })

  it('membuat foto Google menjadi persegi 544 px', () => {
    expect(upgradeArtworkSize('https://lh3.googleusercontent.com/art=w120-h120-l90-rj'))
      .toBe('https://lh3.googleusercontent.com/art=w544-h544-l90-rj')
  })
})

describe('isLetterAvatarArtwork', () => {
  it('mengenali avatar kanal dan monogram', () => {
    expect(isLetterAvatarArtwork('https://yt3.ggpht.com/channel=s120')).toBe(true)
    expect(isLetterAvatarArtwork('https://example.com/letter_avatar.png')).toBe(true)
    expect(isLetterAvatarArtwork('https://example.com/default_avatar.jpg')).toBe(true)
    expect(isLetterAvatarArtwork('https://lh3.googleusercontent.com/a/photo=s120-c-k-no-rj')).toBe(true)
  })

  it('tidak menganggap sampul lagu sebagai avatar', () => {
    expect(isLetterAvatarArtwork('https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg')).toBe(false)
    expect(isLetterAvatarArtwork('https://lh3.googleusercontent.com/album=w544-h544-l90-rj')).toBe(false)
  })
})

describe('safeArtworkUrl', () => {
  it('mengganti URL avatar dengan thumbnail video HD', () => {
    expect(safeArtworkUrl('https://yt3.ggpht.com/channel=s120', 'abcdefghijk'))
      .toBe('https://i.ytimg.com/vi/abcdefghijk/sddefault.jpg')
  })

  it('memakai thumbnail HD saat sumber kosong', () => {
    expect(safeArtworkUrl('', 'abcdefghijk')).toBe('https://i.ytimg.com/vi/abcdefghijk/sddefault.jpg')
  })
})

describe('playlistCollageCovers', () => {
  it('mengambil empat sampul unik dan melewati sampul playlist', () => {
    const covers = [
      'https://img/1',
      'https://img/2',
      'https://img/2',
      'https://img/3',
      'https://img/4',
      'https://img/5',
    ]
    expect(playlistCollageCovers(covers, 'https://img/1')).toEqual([
      'https://img/2',
      'https://img/3',
      'https://img/4',
      'https://img/5',
    ])
  })

  it('mengembalikan sampul yang tersedia bila kurang dari empat', () => {
    expect(playlistCollageCovers(['', 'https://img/a', 'https://img/a'])).toEqual(['https://img/a'])
    expect(playlistCollageCovers([])).toEqual([])
  })
})

describe('categoryArtworkFallback', () => {
  it('menghasilkan SVG data URI dengan warna kategori', () => {
    const uri = categoryArtworkFallback('#8B1E3F')
    expect(uri.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true)
    const svg = decodeURIComponent(uri.split(',')[1])
    expect(svg).toContain('#8B1E3F')
    expect(svg).toContain('<svg')
  })

  it('jatuh ke warna aman bila nilai warna tidak valid', () => {
    const svg = decodeURIComponent(categoryArtworkFallback('url(javascript:alert(1))').split(',')[1])
    expect(svg).toContain('#1E3264')
    expect(svg).not.toContain('javascript')
  })
})
