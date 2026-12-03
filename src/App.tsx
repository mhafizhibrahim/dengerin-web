import { Navigate, Route, Routes } from 'react-router-dom'
import ErrorBoundary from './components/ErrorBoundary'
import DesktopOnlyGuard from './app/DesktopOnlyGuard'
import { isLyricsOverlayWindow } from './app/lib/lyricsOverlay'
import LyricsOverlayPage from './app/pages/LyricsOverlayPage'
import WebComingSoonPage from './app/pages/WebComingSoonPage'
import Layout from './components/Layout'
import ConnectReceiverPage from './app/pages/ConnectReceiverPage'
import ChangelogPage from './pages/ChangelogPage'
import InstallGuidePage from './pages/InstallGuidePage'
import LandingPage from './pages/LandingPage'
import NotFoundPage from './pages/NotFoundPage'

export default function App() {
  const isDesktopApp = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
  const isWebPlayerEnabled = import.meta.env.VITE_ENABLE_WEB_PLAYER === 'true'
  const redirectToPlayer = <Navigate to="/app" replace />
  const isLyricsOverlay =
    isLyricsOverlayWindow() ||
    (typeof window !== 'undefined' &&
      (window.location.pathname === '/lyrics-overlay' ||
        new URLSearchParams(window.location.search).get('overlay') === 'lyrics'))

  if (isLyricsOverlay) {
    return (
      <ErrorBoundary label="lyrics-overlay">
        <LyricsOverlayPage />
      </ErrorBoundary>
    )
  }

  return (
    <ErrorBoundary label="app">
      <Routes>
        <Route path="/lyrics-overlay" element={<LyricsOverlayPage />} />
        <Route element={<Layout />}>
          <Route path="/" element={isDesktopApp ? redirectToPlayer : <LandingPage />} />
          <Route path="/pembaruan" element={isDesktopApp ? redirectToPlayer : <ChangelogPage />} />
          <Route path="/cara-pasang" element={isDesktopApp ? redirectToPlayer : <InstallGuidePage />} />
          <Route path="*" element={isDesktopApp ? redirectToPlayer : <NotFoundPage />} />
        </Route>
        <Route path="/connect" element={isDesktopApp ? redirectToPlayer : <ConnectReceiverPage />} />
        <Route
          path="/app/*"
          element={
            isDesktopApp || isWebPlayerEnabled ? <DesktopOnlyGuard /> : <WebComingSoonPage />
          }
        />
      </Routes>
    </ErrorBoundary>
  )
}
