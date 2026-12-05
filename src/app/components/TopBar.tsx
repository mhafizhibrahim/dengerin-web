import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import SonivLogo from '../../components/SonivLogo'
import { useDesktopUpdate } from '../hooks/useDesktopUpdate'
import { isDesktopApp } from '../lib/api'
import { quitApp } from '../lib/desktop'
import { setLyricsOverlayClickthrough, useLyricsOverlaySettings } from '../lib/lyricsOverlay'
import { openAuthModal, openDeveloperPanel, openDownloadApkModal, openProfileAccountModal, openQuickSearch, openSettingsModal } from '../lib/modalEvents'
import { spotifyPlaylistLink } from '../lib/spotify'
import { syncStatusLabel } from '../lib/format'
import { useAuthStore } from '../store/authStore'
import { useActivityStore } from '../store/activityStore'
import { usePlayerStore } from '../store/playerStore'
import {
  BrowseIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  ConnectDeviceIcon,
  DownloadCircleIcon,
  HomeDuotoneIcon,
  LockIcon,
  LogOutIcon,
  PowerIcon,
  SearchIcon,
  SettingsIcon,
  SyncIcon,
  UserGearIcon,
} from './AppIcons'
import Tooltip from './Tooltip'
import PortalMenu from './PortalMenu'

export default function TopBar() {
  const navigate = useNavigate()
  const location = useLocation()
  const reduceMotion = useReducedMotion() ?? false
  const queryParam = new URLSearchParams(location.search).get('q') ?? ''
  const [query, setQuery] = useState(queryParam)
  const spotifyLink = spotifyPlaylistLink(query)
  const [profileOpen, setProfileOpen] = useState(false)
  const [confirmSignOut, setConfirmSignOut] = useState(false)
  const profileTriggerRef = useRef<HTMLButtonElement>(null)
  const update = useDesktopUpdate()
  const panelOpen = usePlayerStore((state) => state.panelOpen)
  const panelMode = usePlayerStore((state) => state.panelMode)
  const setPanel = usePlayerStore((state) => state.setPanel)
  const closePanel = usePlayerStore((state) => state.closePanel)
  const { settings: overlaySettings, update: updateOverlaySettings } = useLyricsOverlaySettings()
  const auth = useAuthStore()
  const syncNow = useActivityStore((s) => s.syncNow)
  const connectActive = panelOpen && panelMode === 'connect'
  const lyricsOverlayClickthrough = isDesktopApp && overlaySettings.locked
  const initial = (auth.profile?.displayName || auth.email || window.localStorage.getItem('dengerin-profile-name') || 'S').trim().charAt(0).toUpperCase() || 'S'
  const isDev = auth.profile?.role === 'developer' && auth.status === 'authenticated'

  useEffect(() => setQuery(queryParam), [queryParam])

  useEffect(() => {
    if (spotifyLink) return
    const timer = window.setTimeout(() => {
      const value = query.trim()
      if (!value && location.pathname !== '/app/search') return
      const target = value ? `/app/search?q=${encodeURIComponent(value)}` : '/app/search'
      navigate(target, { replace: location.pathname === '/app/search' })
    }, 350)
    return () => window.clearTimeout(timer)
  }, [query, spotifyLink, location.pathname, navigate])

  const browse = () => {
    setQuery('')
    navigate('/app/search')
  }

  const toggleConnect = () => {
    if (connectActive) closePanel()
    else setPanel('connect')
  }

  const unlockFloatingLyrics = () => {
    updateOverlaySettings({ locked: false })
    void setLyricsOverlayClickthrough(false).catch(() => {})
  }

  const canGoBack = typeof window !== 'undefined' && window.history.state?.idx > 0
  const canGoForward = typeof window !== 'undefined' && window.history.state?.idx < (window.history.length - 1)

  return (
    <header className="grid h-16 shrink-0 grid-cols-[minmax(0,1fr)_minmax(0,560px)_minmax(0,1fr)] items-center gap-2 bg-canvas px-3 2xl:gap-4 2xl:px-4">
      <div className="flex min-w-0 items-center justify-self-start gap-1 xl:gap-2">
        <Tooltip label="Kembali" side="bottom">
          <button type="button" aria-label="Kembali" onClick={() => navigate(-1)} disabled={!canGoBack} className="flex h-8 w-8 items-center justify-center rounded-full bg-elevated text-ink transition-colors duration-200 hover:bg-hover disabled:opacity-35 disabled:hover:bg-elevated">
            <ChevronLeftIcon className="h-4 w-4" />
          </button>
        </Tooltip>
        <Tooltip label="Maju" side="bottom">
          <button type="button" aria-label="Maju" onClick={() => navigate(1)} disabled={!canGoForward} className="flex h-8 w-8 items-center justify-center rounded-full bg-elevated text-ink transition-colors duration-200 hover:bg-hover disabled:opacity-35 disabled:hover:bg-elevated">
            <ChevronRightIcon className="h-4 w-4" />
          </button>
        </Tooltip>
        {!isDesktopApp && (
          <Tooltip label="Ke beranda player" side="bottom" wrapperClassName="ml-1">
            <Link to="/app" aria-label="soniv, ke beranda player" className="flex h-8 w-8 items-center justify-center rounded-lg text-ink transition-opacity duration-200 hover:opacity-70">
              <SonivLogo size={32} />
            </Link>
          </Tooltip>
        )}
      </div>

      <div className="flex w-full min-w-0 items-center justify-center justify-self-center gap-2">
        <Tooltip label="Beranda" side="bottom">
          <motion.div
            whileHover={reduceMotion ? undefined : { scale: 1.06 }}
            whileTap={reduceMotion ? undefined : { scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.7 }}
          >
            <Link
              to="/app"
              aria-label="Beranda"
              aria-current={location.pathname === '/app' ? 'page' : undefined}
              className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition-[background-color,color,box-shadow] duration-200 ease-soft ${location.pathname === '/app' ? 'bg-[#25F16B]/14 text-[#25F16B] shadow-[0_0_22px_rgba(37,241,107,0.2)]' : 'bg-elevated text-secondary hover:bg-hover hover:text-ink'}`}
            >
              <motion.span
                key={location.pathname === '/app' ? 'home-active' : 'home-idle'}
                initial={reduceMotion ? false : { scale: 0.78, opacity: 0.55 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 460, damping: 24, mass: 0.6 }}
                className="flex items-center justify-center"
              >
                <HomeDuotoneIcon active={location.pathname === '/app'} className="h-[22px] w-[22px]" />
              </motion.span>
            </Link>
          </motion.div>
        </Tooltip>

        <div className="relative flex h-12 min-w-0 w-full max-w-[474px] items-center gap-3 rounded-full bg-elevated px-4 transition-[background-color,box-shadow] duration-200 hover:bg-hover focus-within:bg-elevated-2 focus-within:shadow-[inset_0_0_0_2px_var(--color-ink)]">
          <SearchIcon className="h-[19px] w-[19px] shrink-0 text-secondary" />
          <input id="soniv-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Apa yang ingin kamu putar?" aria-label="Cari lagu, artis, dan playlist" className="min-w-0 flex-1 bg-transparent text-[13px] font-medium text-ink placeholder:text-secondary focus:outline-none" />
          <span className="h-6 w-[1px] shrink-0 bg-ink/15" aria-hidden="true" />
          <Tooltip label="Pencarian cepat" side="bottom">
            <button type="button" aria-label="Buka pencarian cepat" onClick={openQuickSearch} className="hidden h-7 shrink-0 items-center gap-1 rounded-full bg-ink/10 px-2 text-[10px] font-bold text-secondary transition-colors duration-200 hover:bg-ink/15 hover:text-ink sm:flex">
              Ctrl <span className="rounded bg-ink/10 px-1">K</span>
            </button>
          </Tooltip>
          <Tooltip label="Jelajahi" side="bottom">
            <button type="button" aria-label="Jelajahi katalog" onClick={browse} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-secondary transition-[color,scale] duration-200 hover:scale-105 hover:text-ink">
              <BrowseIcon className="h-[17px] w-[17px]" />
            </button>
          </Tooltip>
          {query && (
            <button type="button" aria-label="Hapus pencarian" onClick={() => setQuery('')} className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-secondary transition-colors duration-200 hover:text-ink">
              <CloseIcon className="kinetic-icon kinetic-close h-4 w-4" />
            </button>
          )}
          {spotifyLink && (
            <div data-overlay="true" className="animate-pop-in absolute left-0 right-0 top-14 z-50 rounded-2xl bg-elevated p-4 shadow-[0_18px_50px_rgba(0,0,0,0.6)]">
              <p className="text-sm font-bold text-ink">Tautan Playlist soniv terdeteksi</p>
              <p className="mt-1 text-xs text-secondary">Lanjutkan ke alur impor playlist yang sama seperti di koleksi.</p>
              <button type="button" onClick={() => { window.dispatchEvent(new CustomEvent('soniv:open-spotify-import', { detail: { url: spotifyLink } })); setQuery('') }} className="mt-3 rounded-full bg-accent px-4 py-2 text-xs font-bold text-canvas transition-transform duration-200 hover:scale-[1.02]">Impor Playlist Sekarang</button>
            </div>
          )}
        </div>
      </div>

      <div className="flex min-w-0 items-center justify-end justify-self-end gap-2 xl:gap-3">
        <Tooltip label="Unduh aplikasi Android" side="bottom">
          {isDesktopApp ? (
            <button type="button" onClick={openDownloadApkModal} className="flex items-center gap-2 text-sm font-bold text-secondary transition-[color,scale] duration-200 hover:scale-105 hover:text-ink">
              <DownloadCircleIcon className="kinetic-icon kinetic-download h-[18px] w-[18px]" />
              <span className="hidden xl:inline">Unduh APK</span>
            </button>
          ) : (
            <Link to="/pembaruan" className="flex items-center gap-2 text-sm font-bold text-secondary transition-[color,scale] duration-200 hover:scale-105 hover:text-ink">
              <DownloadCircleIcon className="kinetic-icon kinetic-download h-[18px] w-[18px]" />
              <span className="hidden xl:inline">Unduh APK</span>
            </Link>
          )}
        </Tooltip>
        <Tooltip label="Hubungkan ke perangkat" side="bottom">
          <button type="button" aria-label="Hubungkan ke perangkat" aria-expanded={connectActive} onClick={toggleConnect} className={`relative flex h-9 w-9 items-center justify-center rounded-full transition-colors duration-200 hover:bg-hover ${connectActive ? 'text-accent' : 'text-secondary hover:text-ink'}`}>
            <ConnectDeviceIcon className="h-5 w-5" />
            {connectActive && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-accent" aria-hidden="true" />}
          </button>
        </Tooltip>

        <AnimatePresence initial={false}>
          {lyricsOverlayClickthrough && (
            <motion.div
              key="floating-lyrics-lock"
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.6, y: -4 }}
              animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.72, y: -4 }}
              transition={{ type: 'spring', stiffness: 420, damping: 28, mass: 0.7 }}
              className="flex shrink-0 items-center justify-center"
            >
              <Tooltip label="Buka kunci Floating Lyrics (Ctrl+Alt+L)" side="bottom">
                <motion.button
                  type="button"
                  aria-label="Buka kunci Floating Lyrics (Ctrl+Alt+L)"
                  onClick={unlockFloatingLyrics}
                  whileHover={reduceMotion ? undefined : { scale: 1.06 }}
                  whileTap={reduceMotion ? undefined : { scale: 0.92 }}
                  className="relative flex h-9 w-9 items-center justify-center rounded-full bg-accent/15 text-accent shadow-[0_0_0_rgba(37,241,107,0)] transition-colors duration-200 hover:bg-accent hover:text-canvas"
                >
                  <motion.span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-full"
                    animate={reduceMotion ? undefined : { boxShadow: ['0 0 0 rgba(37,241,107,0)', '0 0 16px rgba(37,241,107,0.28)', '0 0 8px rgba(37,241,107,0.12)'] }}
                    transition={{ duration: 1.8, repeat: Infinity, repeatType: 'reverse', ease: 'easeInOut' }}
                  />
                  <motion.span
                    aria-hidden="true"
                    initial={reduceMotion ? false : { rotate: -18, scale: 0.85, opacity: 0 }}
                    animate={reduceMotion ? { opacity: 1 } : { rotate: 0, scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                    className="relative flex items-center justify-center"
                  >
                    <LockIcon className="h-4 w-4" />
                  </motion.span>
                </motion.button>
              </Tooltip>
            </motion.div>
          )}
        </AnimatePresence>

        <Tooltip label="Pengaturan" side="bottom">
          {isDesktopApp ? (
            <button type="button" aria-label={update.status === 'available' ? 'Pengaturan, pembaruan tersedia' : 'Pengaturan'} onClick={() => openSettingsModal(update.status === 'available' ? 'about' : 'audio')} className="kinetic-glow relative flex h-9 w-9 items-center justify-center rounded-full text-secondary transition-colors duration-200 hover:text-ink">
              <SettingsIcon className="kinetic-icon kinetic-settings h-5 w-5" />
              {update.status === 'available' && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-accent" aria-hidden="true" />}
            </button>
          ) : (
            <Link to="/app/settings" aria-label="Pengaturan" className="kinetic-glow flex h-9 w-9 items-center justify-center rounded-full text-secondary transition-colors duration-200 hover:text-ink">
              <SettingsIcon className="kinetic-icon kinetic-settings h-5 w-5" />
            </Link>
          )}
        </Tooltip>

        <div className="relative">
          <button
            ref={profileTriggerRef}
            type="button"
            aria-label="Profil"
            aria-haspopup="menu"
            aria-expanded={profileOpen}
            onClick={() => { setProfileOpen((value) => !value); setConfirmSignOut(false) }}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-elevated p-1 transition-transform duration-200 hover:scale-105 active:scale-95"
          >
            <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-accent to-[#1E7F8C] text-[12px] font-extrabold text-black">
              {auth.profile?.avatarUrl ? <img src={auth.profile.avatarUrl} alt="" className="h-full w-full object-cover" /> : initial}
            </span>
          </button>
          <PortalMenu
            open={profileOpen}
            anchorRef={profileTriggerRef}
            onClose={() => { setProfileOpen(false); setConfirmSignOut(false) }}
            label="Menu profil"
            width={280}
            align="end"
          >
              <button type="button" onClick={() => { setProfileOpen(false); openProfileAccountModal('profile') }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors duration-200 hover:bg-ink/[0.06]">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-accent to-[#1E7F8C] text-sm font-extrabold text-black">
                  {auth.profile?.avatarUrl ? <img src={auth.profile.avatarUrl} alt="" className="h-full w-full object-cover" /> : initial}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-sm font-bold text-ink">{auth.profile?.displayName || auth.email || 'Pengguna soniv'}</span>
                    {isDev && <span className="shrink-0 rounded-full bg-accent/15 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.12em] text-accent">DEV</span>}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-secondary">{auth.email || 'Mode lokal'}</span>
                  <span className="mt-1 flex items-center gap-1.5 text-[10px] text-muted">
                    <span className={`h-1.5 w-1.5 rounded-full ${auth.syncStatus === 'success' ? 'bg-accent' : auth.syncStatus === 'syncing' ? 'bg-accent/60' : auth.syncStatus === 'error' ? 'bg-[#F87171]' : 'bg-muted'}`} aria-hidden="true" />
                    {syncStatusLabel(auth.syncStatus, auth.lastSyncedAt)}
                  </span>
                </span>
              </button>

              <div className="my-1 h-px bg-ink/[0.06]" aria-hidden="true" />

              <button type="button" onClick={() => { setProfileOpen(false); openProfileAccountModal('profile') }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium text-secondary transition-colors duration-200 hover:bg-ink/[0.07] hover:text-ink"><UserGearIcon className="h-4 w-4 shrink-0" />Profil &amp; Kelola Akun</button>
              <button type="button" onClick={() => { setProfileOpen(false); void syncNow('manual') }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium text-secondary transition-colors duration-200 hover:bg-ink/[0.07] hover:text-ink"><SyncIcon className="kinetic-icon kinetic-sync h-4 w-4 shrink-0" />Sinkronkan Sekarang</button>
              <button type="button" onClick={() => { setProfileOpen(false); if (isDesktopApp) openSettingsModal('audio'); else navigate('/app/settings') }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium text-secondary transition-colors duration-200 hover:bg-ink/[0.07] hover:text-ink"><SettingsIcon className="h-4 w-4 shrink-0" />Pengaturan</button>
              {isDev && <button type="button" onClick={() => { setProfileOpen(false); openDeveloperPanel() }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium text-secondary transition-colors duration-200 hover:bg-ink/[0.07] hover:text-ink"><LockIcon className="h-4 w-4 shrink-0" />Developer Panel</button>}

              <div className="my-1 h-px bg-ink/[0.06]" aria-hidden="true" />

              {auth.status === 'authenticated' ? (
                confirmSignOut ? (
                  <div className="rounded-xl bg-ink/[0.04] px-3 py-2.5">
                    <p className="text-[12px] font-semibold text-ink">Keluar dari akun ini?</p>
                    <div className="mt-2 flex gap-2">
                      <button type="button" onClick={() => { setProfileOpen(false); setConfirmSignOut(false); void auth.signOut(); useActivityStore.getState().clearForSignOut() }} className="rounded-full bg-[#F87171]/15 px-3 py-1.5 text-[11px] font-bold text-[#FCA5A5] hover:bg-[#F87171]/25">Keluar</button>
                      <button type="button" onClick={() => setConfirmSignOut(false)} className="rounded-full bg-ink/[0.08] px-3 py-1.5 text-[11px] font-bold text-secondary hover:text-ink">Batal</button>
                    </div>
                  </div>
                ) : (
                  <button type="button" onClick={() => setConfirmSignOut(true)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium text-secondary transition-colors duration-200 hover:bg-[#F87171]/10 hover:text-[#FCA5A5]"><LogOutIcon className="h-4 w-4 shrink-0" />Keluar Akun</button>
                )
              ) : (
                <button type="button" onClick={() => { setProfileOpen(false); openAuthModal() }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium text-secondary transition-colors duration-200 hover:bg-ink/[0.07] hover:text-ink"><UserGearIcon className="h-4 w-4 shrink-0" />Masuk / Gabungkan Aktivitas</button>
              )}
              {isDesktopApp && (
                <button type="button" onClick={() => { setProfileOpen(false); void quitApp() }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium text-secondary transition-colors duration-200 hover:bg-[#F87171]/10 hover:text-[#FCA5A5]"><PowerIcon className="h-4 w-4 shrink-0" />Keluar soniv</button>
              )}
          </PortalMenu>
        </div>
      </div>
    </header>
  )
}
