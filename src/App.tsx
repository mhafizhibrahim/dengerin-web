import { Navigate, Route, Routes } from 'react-router-dom'
import DesktopOnlyGuard from './app/DesktopOnlyGuard'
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

  return (
    <Routes>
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
  )
}
