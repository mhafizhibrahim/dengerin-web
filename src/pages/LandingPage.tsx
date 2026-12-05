import { useEffect, useState } from 'react'
import ConnectTeaser from '../components/ConnectTeaser'
import DownloadTeaser from '../components/DownloadTeaser'
import ExternalLink from '../components/ExternalLink'
import FeatureBento from '../components/FeatureBento'
import Hero from '../components/Hero'
import Reveal from '../components/Reveal'
import SpecMarquee from '../components/SpecMarquee'
import { resolveApkUrl } from '../config/release'
import { useRelease } from '../hooks/useRelease'

const HERO_SCROLL_LIMIT = 420

export default function LandingPage() {
  const { release } = useRelease()
  const apkHref = resolveApkUrl(release.apkUrl)
  const [showDownloadBar, setShowDownloadBar] = useState(false)

  useEffect(() => {
    const update = () => setShowDownloadBar(window.scrollY > HERO_SCROLL_LIMIT)
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])

  return (
    <div className="pb-20 md:pb-0">
      <Hero />
      <SpecMarquee />
      <Reveal>
        <FeatureBento />
      </Reveal>
      <Reveal>
        <ConnectTeaser />
      </Reveal>
      <Reveal>
        <DownloadTeaser />
      </Reveal>

      <div
        aria-hidden={!showDownloadBar}
        className={`fixed inset-x-0 bottom-0 z-50 px-4 pb-4 transition-[transform,opacity] duration-300 ease-soft md:hidden ${
          showDownloadBar
            ? 'translate-y-0 opacity-100'
            : 'pointer-events-none translate-y-full opacity-0'
        }`}
      >
        <div className="mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-[#1E1E1E]/95 px-4 py-3 shadow-[0_-10px_30px_rgba(0,0,0,0.55)] backdrop-blur-xl">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-bold text-ink">
              soniv {release.version} • {release.sizeLabel}
            </p>
            <p className="mt-0.5 text-[10px] font-medium text-muted">
              Android 8.0+ • siap dipasang
            </p>
          </div>
          <ExternalLink
            href={apkHref}
            tabIndex={showDownloadBar ? undefined : -1}
            className="shrink-0 rounded-full bg-accent px-5 py-2.5 text-xs font-extrabold text-canvas transition-[transform,opacity] duration-200 ease-soft active:scale-[0.98]"
          >
            Unduh APK
          </ExternalLink>
        </div>
      </div>
    </div>
  )
}
