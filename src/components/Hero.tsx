import { useState } from 'react'
import { Link } from 'react-router-dom'
import { resolveApkUrl } from '../config/release'
import { DESKTOP_FALLBACK_VERSION } from '../config/desktopRelease'
import { useRelease } from '../hooks/useRelease'
import AmbientGlow from './AmbientGlow'
import ExternalLink from './ExternalLink'
import PhoneMockup from './PhoneMockup'
import type { PhoneTab } from './PhoneTabs'
import QrDownload from './QrDownload'

export default function Hero() {
  const { release, loading } = useRelease()
  const apkHref = resolveApkUrl(release.apkUrl)
  const [activeTab, setActiveTab] = useState<PhoneTab>('home')

  return (
    <section id="atas" className="relative overflow-hidden pt-32 pb-20 sm:pt-40 sm:pb-28">
      <AmbientGlow
        tab={activeTab}
        className="absolute -top-40 left-1/2 h-[420px] w-[720px] -translate-x-1/2"
      />

      <div className="relative mx-auto grid max-w-7xl items-center gap-16 px-5 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12 xl:gap-20">
        <div>
          <span className="inline-flex items-center gap-2.5 rounded-full bg-elevated px-4 py-2 text-xs font-semibold text-secondary">
            <span
              className={`h-1.5 w-1.5 rounded-full bg-accent ${loading ? 'animate-soft-pulse' : ''}`}
            />
            Desktop v{DESKTOP_FALLBACK_VERSION} • Android {release.version} • {release.sizeLabel}
          </span>

          <h1 className="mt-8 text-[clamp(2.35rem,5.2vw,4.25rem)] font-extrabold leading-[1.05] tracking-[-0.045em] text-ink">
            Dengar musik tanpa ribet, tetap hemat kuota.
          </h1>

          <p className="mt-6 max-w-xl text-base leading-relaxed text-secondary sm:text-[17px]">
            Streaming audio on-demand dengan prefetch 0 MB, lirik sinkron 60/90 FPS, dan kontrol
            layar kunci native untuk Android.
          </p>

          <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
            <ExternalLink
              href={apkHref}
              className="inline-flex items-center justify-center rounded-full bg-accent px-6 py-3.5 text-sm font-extrabold text-canvas transition-[transform,opacity] duration-200 ease-soft hover:brightness-105 active:scale-[0.98]"
            >
              Unduh APK Android
            </ExternalLink>
            <Link
              to="/connect"
              className="inline-flex items-center justify-center rounded-full bg-elevated px-6 py-3.5 text-sm font-bold text-ink transition-[transform,opacity] duration-200 ease-soft hover:bg-hover active:scale-[0.98]"
            >
              Sambungkan Ponsel
            </Link>
            <QrDownload url={apkHref} />
          </div>

          <p className="mt-3 text-xs text-muted">
            soniv Connect: kendalikan desktop dari ponsel lewat QR di Wi-Fi yang sama.
          </p>
          <p className="mt-2 text-xs text-muted">Android 8.0+ • langsung pakai</p>
        </div>

        <PhoneMockup onTabChange={setActiveTab} />
      </div>
    </section>
  )
}
