import { Link } from 'react-router-dom'
import { resolveApkUrl } from '../config/release'
import { DESKTOP_FALLBACK_VERSION } from '../config/desktopRelease'
import { useRelease } from '../hooks/useRelease'
import { ArrowRightIcon } from './Icons'
import ExternalLink from './ExternalLink'

export default function DownloadTeaser() {
  const { release } = useRelease()
  const apkHref = resolveApkUrl(release.apkUrl)

  return (
    <section className="mx-auto max-w-7xl px-5 pb-24 sm:px-8">
      <div className="rounded-3xl bg-panel p-7 sm:p-9">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted">Unduh</p>
        <h2 className="mt-4 text-3xl font-extrabold tracking-[-0.04em] sm:text-4xl">
          soniv untuk Desktop dan Android
        </h2>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-secondary sm:text-base">
          Satu aplikasi, dua kanal rilis. Desktop memakai versi stabil {DESKTOP_FALLBACK_VERSION},
          sedangkan APK Android mengikuti kanal pembaruan yang sama seperti sebelumnya.
        </p>

        <dl className="mt-6 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl bg-elevated px-4 py-3">
            <dt className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">Desktop</dt>
            <dd className="mt-1 text-lg font-extrabold text-ink">v{DESKTOP_FALLBACK_VERSION}</dd>
          </div>
          <div className="rounded-2xl bg-elevated px-4 py-3">
            <dt className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">Android</dt>
            <dd className="mt-1 text-lg font-extrabold text-ink">{release.version}</dd>
          </div>
        </dl>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <ExternalLink
            href={apkHref}
            className="inline-flex items-center justify-center rounded-full bg-accent px-6 py-3.5 text-sm font-extrabold text-canvas transition-[transform,opacity] duration-200 ease-soft hover:brightness-105 active:scale-[0.98]"
          >
            Unduh APK
          </ExternalLink>
          <Link
            to="/pembaruan"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-elevated px-6 py-3.5 text-sm font-bold text-ink transition-[transform,opacity] duration-200 ease-soft hover:bg-hover active:scale-[0.98]"
          >
            Lihat seluruh catatan pembaruan
            <ArrowRightIcon className="h-4 w-4" />
          </Link>
          <Link
            to="/cara-pasang"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-elevated px-6 py-3.5 text-sm font-bold text-ink transition-[transform,opacity] duration-200 ease-soft hover:bg-hover active:scale-[0.98]"
          >
            Baca panduan pemasangan
            <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  )
}
