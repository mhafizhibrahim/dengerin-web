import FullScreenPlayer from '../components/FullScreenPlayer'

/**
 * Route `/app/lyrics` mempertahankan tautan lama, tetapi isinya kini berupa
 * split player ala Apple Music: sampul dan kontrol di kiri, lirik di kanan.
 */
export default function LyricsPage() {
  return <FullScreenPlayer />
}
