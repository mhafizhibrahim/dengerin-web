import { useEffect, useState } from 'react'
import { AnimatePresence, motion, MotionConfig } from 'framer-motion'
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import ErrorBoundary from '../components/ErrorBoundary'
import { useDesktopLayout } from './hooks/useDesktopLayout'
import { useDesktopShortcuts } from './hooks/useDesktopShortcuts'
import { useOfflineLibrary } from './hooks/useOfflineLibrary'
import {
  RIGHT_WIDTH,
  SIDEBAR_WIDTH,
  useLayoutWidths,
} from './hooks/useLayoutWidths'
import { useArtworkColor } from './lib/color'
import {
  onOpenAuthModal,
  onOpenDeveloperPanel,
  onOpenDownloadApkModal,
  onOpenProfileAccountModal,
  onOpenQuickSearch,
  onOpenSettingsModal,
  onOpenShortcutGuide,
  onOpenStats,
  onOpenWrappedModal,
  type ProfileAccountTab,
  type SettingsModalTab,
} from './lib/modalEvents'
import { pageVariants, panelVariants } from './lib/motion'
import AudioBridge from './player/AudioBridge'
import LyricsOverlayBridge from './player/LyricsOverlayBridge'
import { selectCurrentTrack, usePlayerStore } from './store/playerStore'
import { useAuthStore } from './store/authStore'
import { useActivityStore } from './store/activityStore'
import BackendStatusBanner from './components/BackendStatusBanner'
import ContextMenuLayer from './components/ContextMenu'
import DesktopTitleBar from './components/DesktopTitleBar'
import DownloadApkModal from './components/DownloadApkModal'
import MeshBackdrop from './components/MeshBackdrop'
import PanelResizeHandle from './components/PanelResizeHandle'
import PlayerBar from './components/PlayerBar'
import QuickSearchModal from './components/QuickSearchModal'
import RightPanel from './components/RightPanel'
import SettingsModal from './components/SettingsModal'
import ShortcutGuideModal from './components/ShortcutGuideModal'
import Sidebar from './components/Sidebar'
import StatsModal from './components/StatsModal'
import TopBar from './components/TopBar'
import AuthModal from './components/AuthModal'
import DeveloperPanelModal from './components/DeveloperPanelModal'
import ProfileAccountModal from './components/ProfileAccountModal'
import WrappedModal from './components/WrappedModal'
import ArtistPage from './pages/ArtistPage'
import CategoryPage from './pages/CategoryPage'
import CollectionPage from './pages/CollectionPage'
import DownloadsPage from './pages/DownloadsPage'
import HomePage from './pages/HomePage'
import LibraryPage from './pages/LibraryPage'
import LyricsPage from './pages/LyricsPage'
import LyricsFullscreenPage from './pages/LyricsFullscreenPage'
import SearchPage from './pages/SearchPage'
import SettingsPage from './pages/SettingsPage'
import StatsPage from './pages/StatsPage'
import YtmPlaylistPage from './pages/YtmPlaylistPage'
import { useArtworkTheme } from './utils/artworkTheme'
import './app.css'

export default function AppPlayer() {
  const navigate = useNavigate()
  const location = useLocation()
  useOfflineLibrary()
  const panelOpen = usePlayerStore((state) => state.panelOpen)
  const sidebarCollapsed = usePlayerStore((state) => state.sidebarCollapsed)
  const setSidebarCollapsed = usePlayerStore((state) => state.setSidebarCollapsed)
  const theme = usePlayerStore((state) => state.theme)
  const track = usePlayerStore(selectCurrentTrack)
  const gradient = useArtworkColor(track?.coverUrl || track?.thumbnail, track?.videoId)
  const themeStyle = useArtworkTheme(track)
  const [downloadModalOpen, setDownloadModalOpen] = useState(false)
  const [settingsModalOpen, setSettingsModalOpen] = useState(false)
  const [settingsTab, setSettingsTab] = useState<SettingsModalTab>('audio')
  const [quickSearchOpen, setQuickSearchOpen] = useState(false)
  const [shortcutGuideOpen, setShortcutGuideOpen] = useState(false)
  const [statsOpen, setStatsOpen] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [devOpen, setDevOpen] = useState(false)
  const [profileAccountOpen, setProfileAccountOpen] = useState(false)
  const [profileAccountTab, setProfileAccountTab] = useState<ProfileAccountTab>('profile')
  const [wrappedOpen, setWrappedOpen] = useState(false)
  const [wrappedYear, setWrappedYear] = useState<number | undefined>(undefined)
  const layout = useDesktopLayout()
  const {
    sidebarWidth,
    rightWidth,
    setSidebarWidth,
    setRightWidth,
    resetSidebar,
    resetRight,
  } = useLayoutWidths()
  useDesktopShortcuts()
  const lyricsView = location.pathname.startsWith('/app/lyrics')
  const sidebarValue = layout.compactSidebar || sidebarCollapsed
    ? SIDEBAR_WIDTH.compact
    : sidebarWidth

  const resizeSidebar = (raw: number) => {
    if (layout.compactSidebar) return
    if (raw < SIDEBAR_WIDTH.collapseAt) {
      setSidebarCollapsed(true)
      return
    }
    setSidebarCollapsed(false)
    setSidebarWidth(raw)
  }

  const stepSidebar = (direction: -1 | 1) => {
    if (direction > 0) {
      if (sidebarCollapsed) {
        setSidebarCollapsed(false)
        setSidebarWidth(Math.max(SIDEBAR_WIDTH.min, sidebarWidth))
        return
      }
      setSidebarWidth(sidebarWidth + 16)
      return
    }
    if (sidebarWidth <= SIDEBAR_WIDTH.min) {
      setSidebarCollapsed(true)
      return
    }
    setSidebarWidth(sidebarWidth - 16)
  }

  const resizeRight = (raw: number) => {
    setRightWidth(raw)
  }

  const stepRight = (direction: -1 | 1) => {
    setRightWidth(rightWidth + direction * 16)
  }

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  useEffect(() => {
    const root = document.documentElement
    const body = document.body
    const previous = {
      rootOverflow: root.style.overflow,
      rootHeight: root.style.height,
      bodyOverflow: body.style.overflow,
      bodyHeight: body.style.height,
    }
    root.style.overflow = 'clip'
    root.style.height = '100%'
    body.style.overflow = 'clip'
    body.style.height = '100%'
    window.scrollTo(0, 0)
    return () => {
      root.style.overflow = previous.rootOverflow
      root.style.height = previous.rootHeight
      body.style.overflow = previous.bodyOverflow
      body.style.height = previous.bodyHeight
    }
  }, [])

  useEffect(() => {
    const openLyrics = () => {
      if (!location.pathname.startsWith('/app/lyrics')) navigate('/app/lyrics')
    }
    window.addEventListener('soniv:open-lyrics', openLyrics)
    return () => window.removeEventListener('soniv:open-lyrics', openLyrics)
  }, [location.pathname, navigate])

  useEffect(() => { void useAuthStore.getState().initialize() }, [])
  useEffect(() => { void useActivityStore.getState().initialize() }, [])
  useEffect(() => {
    const sync = () => { void useActivityStore.getState().syncNow('auto') }
    window.addEventListener('online', sync)
    const timer = window.setInterval(sync, 5 * 60 * 1000)
    sync()
    return () => { window.removeEventListener('online', sync); window.clearInterval(timer) }
  }, [])
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.altKey && e.key.toLowerCase() === 'd') {
        e.preventDefault(); setDevOpen(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    const stopDownload = onOpenDownloadApkModal(() => setDownloadModalOpen(true))
    const stopSettings = onOpenSettingsModal((tab) => {
      setSettingsTab(tab)
      setSettingsModalOpen(true)
    })
    const stopQuickSearch = onOpenQuickSearch(() => {
      setShortcutGuideOpen(false)
      setStatsOpen(false)
      setQuickSearchOpen(true)
    })
    const stopShortcutGuide = onOpenShortcutGuide(() => {
      setQuickSearchOpen(false)
      setStatsOpen(false)
      setShortcutGuideOpen(true)
    })
    const stopStats = onOpenStats(() => {
      setQuickSearchOpen(false)
      setShortcutGuideOpen(false)
      navigate('/app/stats')
    })
    const stopAuth = onOpenAuthModal(() => setAuthOpen(true))
    const stopDev = onOpenDeveloperPanel(() => setDevOpen(true))
    const stopProfileAccount = onOpenProfileAccountModal((tab) => {
      setProfileAccountTab(tab)
      setProfileAccountOpen(true)
    })
    const stopWrapped = onOpenWrappedModal((year) => {
      if (useAuthStore.getState().profile?.role !== 'developer') return
      setWrappedYear(year)
      setWrappedOpen(true)
    })
    return () => {
      stopDownload()
      stopSettings()
      stopQuickSearch()
      stopShortcutGuide()
      stopStats()
      stopAuth()
      stopDev()
      stopProfileAccount()
      stopWrapped()
    }
  }, [navigate])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        event.preventDefault()
        target.blur()
        return
      }

      if (document.querySelector('[data-overlay="true"]')) return

      if (layout.overlayPanel && panelOpen) {
        event.preventDefault()
        usePlayerStore.getState().closePanel()
        return
      }

      if (location.pathname !== '/app') {
        event.preventDefault()
        const idx = window.history.state?.idx
        if (typeof idx === 'number' && idx > 0) navigate(-1)
        else navigate('/app')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [location.pathname, navigate, layout.overlayPanel, panelOpen])

  return (
    <ErrorBoundary label="player">
      <MotionConfig reducedMotion="user">
        <div
          data-soniv-shell
          style={theme === 'frosted' ? themeStyle : undefined}
          className={`fixed inset-0 h-dvh w-screen select-none flex flex-col overflow-clip transition-colors duration-300 ${
            theme === 'frosted' ? 'bg-[rgba(11,13,12,0.72)] backdrop-blur-2xl' : 'bg-canvas'
          }`}
        >
          {theme === 'frosted' && <MeshBackdrop className="-z-10 opacity-40" />}
          <AudioBridge />
          <LyricsOverlayBridge />
          <ContextMenuLayer />
          <DesktopTitleBar />
          <BackendStatusBanner />
          <TopBar />

          <div className="flex min-h-0 flex-1 gap-2 overflow-clip px-2">
            <div className="relative flex min-h-0 shrink-0">
              <Sidebar compact={layout.compactSidebar} width={sidebarWidth} />
              {!layout.compactSidebar && (
                <PanelResizeHandle
                  edge="right"
                  value={sidebarValue}
                  min={SIDEBAR_WIDTH.compact}
                  max={SIDEBAR_WIDTH.max}
                  label="Atur lebar koleksi"
                  className="-right-2.5"
                  onResize={resizeSidebar}
                  onKeyboardStep={stepSidebar}
                  onReset={() => {
                    setSidebarCollapsed(false)
                    resetSidebar()
                  }}
                />
              )}
            </div>

            <main
              className={`relative min-w-0 flex-1 rounded-lg ${
                lyricsView ? 'overflow-hidden' : 'soniv-scroll overflow-y-auto'
              } ${
                theme === 'frosted' ? 'bg-canvas/60 backdrop-blur-xl' : 'bg-canvas'
              }`}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-72 opacity-25 transition-colors duration-700"
                style={{ background: `linear-gradient(180deg, ${gradient} 0%, rgba(18,18,18,0) 100%)` }}
              />
              <div className={lyricsView ? 'relative h-full min-h-0' : 'relative min-h-full'}>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={location.pathname}
                    variants={pageVariants}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    className={lyricsView ? 'relative h-full min-h-0' : 'relative'}
                  >
                    <Routes location={location}>
                      <Route index element={<HomePage />} />
                      <Route path="search" element={<SearchPage />} />
                      <Route path="category/:id" element={<CategoryPage />} />
                      <Route path="lyrics" element={<LyricsPage />} />
                      <Route path="lyrics/layar-penuh" element={<LyricsFullscreenPage />} />
                      <Route path="library" element={<LibraryPage />} />
                      <Route path="downloads" element={<DownloadsPage />} />
                      <Route path="liked" element={<CollectionPage variant="liked" />} />
                      <Route path="playlist/:id" element={<CollectionPage />} />
                      <Route path="ytm-playlist/:id" element={<YtmPlaylistPage />} />
                      <Route path="artist/:id" element={<ArtistPage />} />
                      <Route path="stats" element={<StatsPage />} />
                      <Route path="settings" element={<SettingsPage />} />
                      <Route path="*" element={<HomePage />} />
                    </Routes>
                  </motion.div>
                </AnimatePresence>
              </div>
            </main>

            <AnimatePresence initial={false}>
              {panelOpen && (
                <motion.div
                  key={layout.overlayPanel ? 'right-panel-overlay' : 'right-panel'}
                  variants={panelVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  className={layout.overlayPanel
                    ? 'fixed inset-x-2 bottom-[84px] top-24 z-40 flex justify-end'
                    : 'relative flex min-h-0 shrink-0'}
                >
                  {!layout.overlayPanel && (
                    <PanelResizeHandle
                      edge="left"
                      value={rightWidth}
                      min={RIGHT_WIDTH.min}
                      max={RIGHT_WIDTH.max}
                      label="Atur lebar panel kanan"
                      className="-left-2.5"
                      onResize={resizeRight}
                      onKeyboardStep={stepRight}
                      onReset={resetRight}
                    />
                  )}
                  {layout.overlayPanel && (
                    <button
                      type="button"
                      aria-label="Tutup panel"
                      data-panel-backdrop="true"
                      onClick={() => usePlayerStore.getState().closePanel()}
                      className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
                    />
                  )}
                  <div className={layout.overlayPanel ? 'relative flex min-h-0 overflow-hidden rounded-lg' : 'flex min-h-0 overflow-hidden rounded-lg'}>
                    <RightPanel overlay={layout.overlayPanel} width={rightWidth} />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <PlayerBar />

          <DownloadApkModal open={downloadModalOpen} onClose={() => setDownloadModalOpen(false)} />
          <SettingsModal
            open={settingsModalOpen}
            initialTab={settingsTab}
            onClose={() => setSettingsModalOpen(false)}
            onOpenAuth={() => setAuthOpen(true)}
            onOpenDeveloper={() => setDevOpen(true)}
          />
          <QuickSearchModal open={quickSearchOpen} onClose={() => setQuickSearchOpen(false)} />
          <ShortcutGuideModal open={shortcutGuideOpen} onClose={() => setShortcutGuideOpen(false)} />
          <StatsModal open={statsOpen} onClose={() => setStatsOpen(false)} />
          <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
          <ProfileAccountModal open={profileAccountOpen} initialTab={profileAccountTab} onClose={() => setProfileAccountOpen(false)} />
          <DeveloperPanelModal open={devOpen} onClose={() => setDevOpen(false)} onOpenWrapped={(year) => { setWrappedYear(year); setWrappedOpen(true) }} />
          <WrappedModal open={wrappedOpen} year={wrappedYear} onClose={() => setWrappedOpen(false)} />
        </div>
      </MotionConfig>
    </ErrorBoundary>
  )
}
