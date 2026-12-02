import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import SonivLogo from '../../components/SonivLogo'
import { useDesktopUpdate } from '../hooks/useDesktopUpdate'
import { isDesktopApp } from '../lib/api'
import { openBackendLog, quitApp } from '../lib/desktop'
import { openDownloadApkModal, openSettingsModal } from '../lib/modalEvents'
import { spotifyPlaylistLink } from '../lib/spotify'
import {
  BrowseIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  DownloadCircleIcon,
  HomeIcon,
  InfoIcon,
  SearchIcon,
  SettingsIcon,
} from './AppIcons'
import Tooltip from './Tooltip'

export default function TopBar() {
  const navigate = useNavigate()
  const location = useLocation()
  const queryParam = new URLSearchParams(location.search).get('q') ?? ''
  const [query, setQuery] = useState(queryParam)
  const spotifyLink = spotifyPlaylistLink(query)
  const [profileOpen, setProfileOpen] = useState(false)
  const profileRef = useRef<HTMLDivElement>(null)
  const update = useDesktopUpdate()
  const initial = (window.localStorage.getItem('dengerin-profile-name') || 'S').trim().charAt(0).toUpperCase() || 'S'

  useEffect(() => setQuery(queryParam), [queryParam])

  useEffect(() => {
    // Tautan playlist Spotify diproses oleh kartu impor, bukan pencarian YTM.
    if (spotifyLink) return
    const timer = window.setTimeout(() => {
      const value = query.trim()
      if (!value && location.pathname !== '/app/search') return
      const target = value ? `/app/search?q=${encodeURIComponent(value)}` : '/app/search'
      navigate(target, { replace: location.pathname === '/app/search' })
    }, 350)
    return () => window.clearTimeout(timer)
  }, [query, spotifyLink, location.pathname, navigate])

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!profileRef.current?.contains(event.target as Node)) setProfileOpen(false)
    }
    window.addEventListener('pointerdown', onPointerDown)
    return () => window.removeEventListener('pointerdown', onPointerDown)
  }, [])

  const browse = () => {
    setQuery('')
    navigate('/app/search')
  }

  const canGoBack = typeof window !== 'undefined' && window.history.state?.idx > 0
  const canGoForward = typeof window !== 'undefined' && window.history.state?.idx < (window.history.length - 1)

  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-2 bg-black px-3 2xl:gap-4 2xl:px-4">
      <div className="flex w-[104px] shrink-0 items-center gap-1 xl:w-[220px] xl:gap-2 2xl:w-[320px]">
        <Tooltip label="Kembali" side="bottom">
          <button
            type="button"
            aria-label="Kembali"
            onClick={() => navigate(-1)}
            disabled={!canGoBack}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1F1F1F] text-white transition-colors duration-200 hover:bg-[#2A2A2A] disabled:opacity-35 disabled:hover:bg-[#1F1F1F]"
          >
            <ChevronLeftIcon className="h-4 w-4" />
          </button>
        </Tooltip>
        <Tooltip label="Maju" side="bottom">
          <button
            type="button"
            aria-label="Maju"
            onClick={() => navigate(1)}
            disabled={!canGoForward}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1F1F1F] text-white transition-colors duration-200 hover:bg-[#2A2A2A] disabled:opacity-35 disabled:hover:bg-[#1F1F1F]"
          >
            <ChevronRightIcon className="h-4 w-4" />
          </button>
        </Tooltip>
        {!isDesktopApp && (
          <Tooltip label="Ke beranda player" side="bottom" wrapperClassName="ml-1">
            <Link
              to="/app"
              aria-label="soniv, ke beranda player"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-ink transition-opacity duration-200 hover:opacity-70"
            >
              <SonivLogo size={32} />
            </Link>
          </Tooltip>
        )}
      </div>

      <div className="flex min-w-0 flex-1 items-center justify-center gap-2">
        <Tooltip label="Beranda" side="bottom">
          <Link
            to="/app"
            aria-label="Beranda"
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition-[background-color,transform] duration-200 ease-soft hover:scale-105 ${
              location.pathname === '/app'
                ? 'bg-[#1F1F1F] text-ink hover:bg-[#2A2A2A]'
                : 'bg-[#1F1F1F] text-[#B3B3B3] hover:bg-[#2A2A2A] hover:text-white'
            }`}
          >
            <HomeIcon className="h-[22px] w-[22px]" filled={location.pathname === '/app'} />
          </Link>
        </Tooltip>

        <div className="relative flex h-12 min-w-[160px] max-w-[440px] flex-1 items-center gap-3 rounded-full bg-[#1F1F1F] px-4 transition-[background-color,box-shadow] duration-200 hover:bg-[#2A2A2A] focus-within:bg-[#242424] focus-within:shadow-[inset_0_0_0_2px_#FFFFFF]">
          <SearchIcon className="h-[19px] w-[19px] shrink-0 text-[#B3B3B3]" />
          <input
            id="soniv-search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Apa yang ingin kamu putar?"
            aria-label="Cari lagu, artis, dan playlist"
            className="min-w-0 flex-1 bg-transparent text-[13px] font-medium text-ink placeholder:text-[#B3B3B3] focus:outline-none"
          />
          <span className="h-6 w-[1px] shrink-0 bg-white/15" aria-hidden="true" />
          <Tooltip label="Jelajahi" side="bottom">
            <button
              type="button"
              aria-label="Jelajahi katalog"
              onClick={browse}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#B3B3B3] transition-[color,transform] duration-200 hover:scale-105 hover:text-white"
            >
              <BrowseIcon className="h-[17px] w-[17px]" />
            </button>
          </Tooltip>
          {query && (
            <button
              type="button"
              aria-label="Hapus pencarian"
              onClick={() => setQuery('')}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#B3B3B3] transition-colors duration-200 hover:text-white"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          )}
          {spotifyLink && (
            <div data-overlay="true" className="animate-pop-in absolute left-0 right-0 top-14 z-50 rounded-2xl bg-elevated p-4 shadow-[0_18px_50px_rgba(0,0,0,0.6)]">
              <p className="text-sm font-bold text-ink">Tautan Playlist soniv terdeteksi</p>
              <p className="mt-1 text-xs text-secondary">Lanjutkan ke alur impor playlist yang sama seperti di koleksi.</p>
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('soniv:open-spotify-import', { detail: { url: spotifyLink } }))
                  setQuery('')
                }}
                className="mt-3 rounded-full bg-accent px-4 py-2 text-xs font-bold text-canvas transition-transform duration-200 hover:scale-[1.02]"
              >
                Impor Playlist Sekarang
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="flex w-[120px] shrink-0 items-center justify-end gap-2 xl:w-[220px] xl:gap-4 2xl:w-[320px]">
        <Tooltip label="Unduh aplikasi Android" side="bottom">
          {isDesktopApp ? (
            <button
              type="button"
              onClick={openDownloadApkModal}
              className="flex items-center gap-2 text-sm font-bold text-[#B3B3B3] transition-[color,transform] duration-200 hover:scale-105 hover:text-white"
            >
              <DownloadCircleIcon className="h-[18px] w-[18px]" />
              <span className="hidden xl:inline">Unduh APK</span>
            </button>
          ) : (
            <Link
              to="/pembaruan"
              className="flex items-center gap-2 text-sm font-bold text-[#B3B3B3] transition-[color,transform] duration-200 hover:scale-105 hover:text-white"
            >
              <DownloadCircleIcon className="h-[18px] w-[18px]" />
              <span className="hidden xl:inline">Unduh APK</span>
            </Link>
          )}
        </Tooltip>
        <Tooltip label="Pengaturan" side="bottom">
          {isDesktopApp ? (
            <button
              type="button"
              aria-label={update.status === 'available' ? 'Pengaturan, pembaruan tersedia' : 'Pengaturan'}
              onClick={() => openSettingsModal(update.status === 'available' ? 'about' : 'audio')}
              className="relative flex h-9 w-9 items-center justify-center rounded-full transition-colors duration-200"
            >
              <SettingsIcon className="h-5 w-5 text-[#B3B3B3] transition-[color,transform] duration-300 hover:rotate-45 hover:text-white" />
              {update.status === 'available' && (
                <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
              )}
            </button>
          ) : (
            <Link
              to="/app/settings"
              aria-label="Pengaturan"
              className="flex h-9 w-9 items-center justify-center rounded-full transition-colors duration-200"
            >
              <SettingsIcon className="h-5 w-5 text-[#B3B3B3] transition-[color,transform] duration-300 hover:rotate-45 hover:text-white" />
            </Link>
          )}
        </Tooltip>

        <div className="relative" ref={profileRef}>
          <button
            type="button"
            aria-label="Profil"
            aria-expanded={profileOpen}
            onClick={() => setProfileOpen((value) => !value)}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1F1F1F] p-1 transition-transform duration-200 hover:scale-105"
          >
            <span className="flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br from-accent to-[#1E7F8C] text-[12px] font-extrabold text-black">
              {initial}
            </span>
          </button>
          {profileOpen && (
            <div data-overlay="true" className="animate-pop-in absolute right-0 top-11 z-40 w-52 rounded-xl bg-elevated p-2 shadow-[0_18px_50px_rgba(0,0,0,0.6)]">
              <p className="px-3 py-2 text-[11px] font-bold uppercase tracking-[0.16em] text-muted">Akun</p>
              {isDesktopApp ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false)
                      openSettingsModal('audio')
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-secondary transition-colors duration-200 hover:bg-white/[0.07] hover:text-ink"
                  >
                    <SettingsIcon className="h-4 w-4 shrink-0" />
                    Pengaturan
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false)
                      openSettingsModal('about')
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-secondary transition-colors duration-200 hover:bg-white/[0.07] hover:text-ink"
                  >
                    <InfoIcon className="h-4 w-4 shrink-0" />
                    Pembaruan &amp; Tentang
                    {update.status === 'available' && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false)
                      void openBackendLog()
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-secondary transition-colors duration-200 hover:bg-white/[0.07] hover:text-ink"
                  >
                    <InfoIcon className="h-4 w-4 shrink-0" />
                    Buka Log Backend
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false)
                      void quitApp()
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-secondary transition-colors duration-200 hover:bg-white/[0.07] hover:text-ink"
                  >
                    <CloseIcon className="h-4 w-4 shrink-0" />
                    Keluar soniv
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/app/settings"
                    onClick={() => setProfileOpen(false)}
                    className="block rounded-lg px-3 py-2 text-sm font-medium text-secondary hover:bg-white/[0.07] hover:text-ink"
                  >
                    Pengaturan
                  </Link>
                  <Link
                    to="/"
                    onClick={() => setProfileOpen(false)}
                    className="block rounded-lg px-3 py-2 text-sm font-medium text-secondary hover:bg-white/[0.07] hover:text-ink"
                  >
                    Kembali ke Beranda Web
                  </Link>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
