import LyricsSplitView from '../components/LyricsSplitView'

/**
 * Route `/app/lyrics` adalah mode lirik biasa: tetap di dalam shell aplikasi
 * sehingga Sidebar, TopBar, dan PlayerBar dapat dipakai seperti biasa.
 */
export default function LyricsPage() {
  return <LyricsSplitView variant="embedded" />
}
