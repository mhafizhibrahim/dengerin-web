/** Sumber tunggal untuk urutan tab, berkas screenshot, keterangan, dan warna glow. */
export type PhoneTab = 'home' | 'search' | 'library' | 'player' | 'lyrics'

export type ScreenshotConfig = {
  id: PhoneTab
  label: string
  src: string
  filename: string
  width: number
  height: number
  caption: string
  glow: string
}

export const screenshots: ScreenshotConfig[] = [
  {
    id: 'home',
    label: 'Beranda',
    src: '/screenshots/home.webp',
    filename: 'public/screenshots/home.webp',
    width: 640,
    height: 1386,
    caption: 'Akses cepat lagu disukai, riwayat, dan mix pilihan.',
    glow: 'radial-gradient(circle, rgba(37, 241, 107, 0.13) 0%, rgba(37, 241, 107, 0) 70%)',
  },
  {
    id: 'search',
    label: 'Cari',
    src: '/screenshots/search.webp',
    filename: 'public/screenshots/search.webp',
    width: 640,
    height: 1387,
    caption: 'Pencarian cerdas & jelajahi beragam kategori musik.',
    glow: 'radial-gradient(circle, rgba(29, 185, 138, 0.12) 0%, rgba(29, 185, 138, 0) 70%)',
  },
  {
    id: 'library',
    label: 'Koleksi',
    src: '/screenshots/library.webp',
    filename: 'public/screenshots/library.webp',
    width: 640,
    height: 1387,
    caption: 'Kelola playlist lokal, riwayat putar, dan impor playlist di soniv.',
    glow: 'radial-gradient(circle, rgba(37, 241, 107, 0.11) 0%, rgba(37, 241, 107, 0) 70%)',
  },
  {
    id: 'player',
    label: 'Pemutar',
    src: '/screenshots/player.webp',
    filename: 'public/screenshots/player.webp',
    width: 640,
    height: 1387,
    caption: 'Pemutar on-demand dengan indikator cache & pratinjau lirik.',
    glow: 'radial-gradient(circle, rgba(168, 124, 104, 0.11) 0%, rgba(168, 124, 104, 0) 70%)',
  },
  {
    id: 'lyrics',
    label: 'Lirik',
    src: '/screenshots/lyrics.webp',
    filename: 'public/screenshots/lyrics.webp',
    width: 640,
    height: 1387,
    caption: 'Lirik tersinkronisasi layar penuh dengan pengatur timing ±0.5 detik.',
    glow: 'radial-gradient(circle, rgba(158, 115, 96, 0.11) 0%, rgba(158, 115, 96, 0) 70%)',
  },
]
