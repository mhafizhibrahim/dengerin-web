import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import SonivLogo from './SonivLogo'

const links = [
  { to: '/', label: 'Beranda' },
  { to: '/connect', label: 'Connect' },
  { to: '/pembaruan', label: 'Pembaruan' },
  { to: '/cara-pasang', label: 'Cara Pasang' },
]

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()

  useEffect(() => setMenuOpen(false), [location.pathname])

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-[transform,opacity] duration-500 ease-soft ${
        scrolled || menuOpen ? 'bg-canvas/90 backdrop-blur-md' : 'bg-transparent'
      }`}
    >
      <nav
        aria-label="Navigasi utama"
        className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-4 px-5 sm:px-8"
      >
        <Link to="/" className="flex shrink-0 items-center gap-2.5" aria-label="soniv, ke beranda">
          <SonivLogo size={30} />
          <span className="text-lg font-extrabold tracking-[-0.04em] text-ink">soniv</span>
        </Link>

        <div className="hidden items-center gap-8 md:flex">
          {links.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `relative text-sm font-medium ${
                  isActive ? 'text-ink' : 'text-secondary hover:text-ink'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {item.label}
                  {isActive && (
                    <span className="absolute inset-x-0 -bottom-2 h-0.5 rounded-full bg-accent" />
                  )}
                </>
              )}
            </NavLink>
          ))}
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <Link
            to="/pembaruan"
            className="rounded-full bg-accent px-4 py-2.5 text-[13px] font-extrabold text-canvas transition-[transform,opacity] duration-200 ease-soft hover:brightness-105 active:scale-[0.97] sm:px-5"
          >
            Unduh v1.3.0
          </Link>
          <button
            type="button"
            aria-label={menuOpen ? 'Tutup menu' : 'Buka menu'}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            onClick={() => setMenuOpen((value) => !value)}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-elevated text-ink hover:bg-hover md:hidden"
          >
            <span className="relative block h-3 w-4">
              <span
                className={`absolute left-0 top-0 h-0.5 w-full rounded-full bg-current transition-transform duration-200 ease-soft ${
                  menuOpen ? 'translate-y-[5px] rotate-45' : ''
                }`}
              />
              <span
                className={`absolute bottom-0 left-0 h-0.5 w-full rounded-full bg-current transition-transform duration-200 ease-soft ${
                  menuOpen ? '-translate-y-[5px] -rotate-45' : ''
                }`}
              />
            </span>
          </button>
        </div>
      </nav>

      {menuOpen && (
        <div
          id="mobile-menu"
          className="animate-reveal-soft px-5 pb-6 pt-1 md:hidden"
        >
          <div className="space-y-1 rounded-3xl bg-panel p-3">
            {links.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `block rounded-2xl px-4 py-3 text-sm font-bold ${
                    isActive ? 'bg-elevated text-ink' : 'text-secondary hover:bg-elevated hover:text-ink'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </div>
        </div>
      )}
    </header>
  )
}
