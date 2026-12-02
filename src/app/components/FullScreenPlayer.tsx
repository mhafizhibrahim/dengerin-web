import { createPortal } from 'react-dom'
import LyricsSplitView from './LyricsSplitView'

/**
 * Mode lirik layar penuh dirender lewat portal ke `document.body` agar tidak
 * terkurung oleh ancestor ber-transform atau kontainer scroll halaman.
 */
export default function FullScreenPlayer() {
  if (typeof document === 'undefined') return null
  return createPortal(<LyricsSplitView variant="fullscreen" />, document.body)
}
