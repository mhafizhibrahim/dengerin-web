import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import ErrorBoundary from './components/ErrorBoundary'
import { isLyricsOverlayWindow } from './app/lib/lyricsOverlay'
import Layout from './components/Layout'

const DesktopOnlyGuard = lazy(() => import('./app/DesktopOnlyGuard'))
const LyricsOverlayPage = lazy(() => import('./app/pages/LyricsOverlayPage'))
const WebComingSoonPage = lazy(() => import('./app/pages/WebComingSoonPage'))
const ConnectReceiverPage = lazy(() => import('./app/pages/ConnectReceiverPage'))
const ChangelogPage = lazy(() => import('./pages/ChangelogPage'))
const InstallGuidePage = lazy(() => import('./pages/InstallGuidePage'))
const LandingPage = lazy(() => import('./pages/LandingPage'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))

function RouteFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas">
      <span className="animate-soft-pulse h-8 w-8 rounded-full bg-accent/40" aria-hidden="true" />
    </div>
  )
}

export default function App() {
  const isDesktopApp = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
  // Web player terbuka secara bawaan. Setel VITE_ENABLE_WEB_PLAYER=false untuk
  // menampilkan halaman Coming Soon kembali (mis. saat maintenance).
  const isWebPlayerEnabled = import.meta.env.VITE_ENABLE_WEB_PLAYER !== 'false'
  const redirectToPlayer = <Navigate to="/app" replace />
  const isLyricsOverlay =
    isLyricsOverlayWindow() ||
    (typeof window !== 'undefined' &&
      (window.location.pathname === '/lyrics-overlay' ||
        new URLSearchParams(window.location.search).get('overlay') === 'lyrics'))

  if (isLyricsOverlay) {
    return (
      <ErrorBoundary label="lyrics-overlay">
        <Suspense fallback={null}>
          <LyricsOverlayPage />
        </Suspense>
      </ErrorBoundary>
    )
  }

  return (
    <ErrorBoundary label="app">
      <Suspense fallback={<RouteFallback />}>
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
      </Suspense>
    </ErrorBoundary>
  )
}
