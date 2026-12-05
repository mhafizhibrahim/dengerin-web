import { Link } from 'react-router-dom'
import { ISSUES_URL, RELEASES_PAGE_URL } from '../config/release'
import ExternalLink from './ExternalLink'
import SonivLogo from './SonivLogo'
import { ArrowRightIcon } from './Icons'

export default function Footer() {
  return (
    <footer className="bg-[#0f0f0f]">
      <div className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-9 sm:px-8 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2.5">
          <SonivLogo size={26} />
          <span className="text-sm font-extrabold tracking-[-0.03em]">soniv</span>
        </div>

        <p className="text-xs leading-relaxed text-muted sm:text-sm">
          soniv — Pemutar musik Android ringan &amp; hemat kuota
        </p>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link
            to="/connect"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-secondary hover:text-ink"
          >
            soniv Connect
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
          <ExternalLink
            href={RELEASES_PAGE_URL}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-secondary hover:text-ink"
          >
            GitHub Releases
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </ExternalLink>
          <ExternalLink
            href={ISSUES_URL}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-secondary hover:text-ink"
          >
            Laporkan Bug / Saran
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </ExternalLink>
          <span className="text-xs text-muted">© {new Date().getFullYear()} soniv</span>
        </div>
      </div>
    </footer>
  )
}
