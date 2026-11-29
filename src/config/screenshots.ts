/** Sumber tunggal untuk urutan tab, berkas screenshot, keterangan, dan warna glow. */
export type PhoneTab = 'home' | 'search' | 'library' | 'player' | 'lyrics'

export type ScreenshotConfig = {
  id: PhoneTab
  label: string
  src: string
  filename: string
  caption: string
  glow: string
}

export const screenshots: ScreenshotConfig[] = [
  {
    id: 'home',
    label: 'Beranda',
    src: '/screenshots/home.png',
    filename: 'public/screenshots/home.png',
    caption: 'Akses cepat lagu disukai, riwayat, dan mix pilihan.',
    glow: 'radial-gradient(circle, rgba(36, 208, 101, 0.13) 0%, rgba(36, 208, 101, 0) 70%)',
  },
  {
    id: 'search',
    label: 'Cari',
    src: '/screenshots/search.png',
    filename: 'public/screenshots/search.png',
    caption: 'Pencarian cerdas & jelajahi beragam kategori musik.',
    glow: 'radial-gradient(circle, rgba(29, 185, 138, 0.12) 0%, rgba(29, 185, 138, 0) 70%)',
  },
  {
    id: 'library',
    label: 'Koleksi',
    src: '/screenshots/library.png',
    filename: 'public/screenshots/library.png',
    caption: 'Kelola playlist lokal, riwayat putar, dan impor playlist di Dengerin.',
    glow: 'radial-gradient(circle, rgba(36, 208, 101, 0.11) 0%, rgba(36, 208, 101, 0) 70%)',
  },
  {
    id: 'player',
    label: 'Pemutar',
    src: '/screenshots/player.png',
    filename: 'public/screenshots/player.png',
    caption: 'Pemutar on-demand dengan indikator cache & pratinjau lirik.',
    glow: 'radial-gradient(circle, rgba(168, 124, 104, 0.11) 0%, rgba(168, 124, 104, 0) 70%)',
  },
  {
    id: 'lyrics',
    label: 'Lirik',
    src: '/screenshots/lyrics.png',
    filename: 'public/screenshots/lyrics.png',
    caption: 'Lirik tersinkronisasi layar penuh dengan pengatur timing ±0.5 detik.',
    glow: 'radial-gradient(circle, rgba(158, 115, 96, 0.11) 0%, rgba(158, 115, 96, 0) 70%)',
  },
]
