import { Route, Routes } from 'react-router-dom'
import DesktopOnlyGuard from './app/DesktopOnlyGuard'
import Layout from './components/Layout'
import ConnectReceiverPage from './app/pages/ConnectReceiverPage'
import ChangelogPage from './pages/ChangelogPage'
import InstallGuidePage from './pages/InstallGuidePage'
import LandingPage from './pages/LandingPage'
import NotFoundPage from './pages/NotFoundPage'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/pembaruan" element={<ChangelogPage />} />
        <Route path="/cara-pasang" element={<InstallGuidePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
      <Route path="/connect" element={<ConnectReceiverPage />} />
      <Route path="/app/*" element={<DesktopOnlyGuard />} />
    </Routes>
  )
}
