import { lazy, Suspense, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import ErrorBoundary from './components/ErrorBoundary'
import { isLyricsOverlayWindow } from './app/lib/lyricsOverlay'
import { connectSubdomainRedirect } from './app/lib/connectAddress'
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
  // Alias lama `connect.soniv.my.id` selalu menuju origin kanonik, kode dipertahankan.
  const [redirecting] = useState(() => {
    if (typeof window === 'undefined') return false
    const target = connectSubdomainRedirect(window.location.href)
    if (!target) return false
    window.location.replace(target)
    return true
  })
  // Web player ditutup dulu (Coming Soon). Setel VITE_ENABLE_WEB_PLAYER=true untuk membuka.
  const isWebPlayerEnabled = import.meta.env.VITE_ENABLE_WEB_PLAYER === 'true'
  const redirectToPlayer = <Navigate to="/app" replace />
  const isLyricsOverlay =
    isLyricsOverlayWindow() ||
    (typeof window !== 'undefined' &&
      (window.location.pathname === '/lyrics-overlay' ||
        new URLSearchParams(window.location.search).get('overlay') === 'lyrics'))

  if (redirecting) {
    return <RouteFallback />
  }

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
