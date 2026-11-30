import { Link } from 'react-router-dom'
import { resolveApkUrl } from '../config/release'
import { useRelease } from '../hooks/useRelease'
import { ArrowRightIcon } from './Icons'

export default function DownloadTeaser() {
  const { release } = useRelease()
  const apkHref = resolveApkUrl(release.apkUrl)

  return (
    <section className="mx-auto max-w-7xl px-5 pb-24 sm:px-8">
      <div className="rounded-3xl bg-panel p-7 sm:p-9">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted">Unduh</p>
        <h2 className="mt-4 text-3xl font-extrabold tracking-[-0.04em] sm:text-4xl">
          Dengerin {release.version} untuk Android
        </h2>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-secondary sm:text-base">
          Satu APK, langsung pakai. Catatan rilis dan panduan pemasangannya ada di halaman tersendiri.
        </p>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <a
            href={apkHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center rounded-full bg-accent px-6 py-3.5 text-sm font-extrabold text-canvas transition-[transform,opacity] duration-200 ease-soft hover:brightness-105 active:scale-[0.98]"
          >
            Unduh APK
          </a>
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
