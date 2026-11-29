import type { ReactNode } from 'react'
import SpotlightCard from './SpotlightCard'
import DataMeter from './visuals/DataMeter'
import LyricPreview from './visuals/LyricPreview'
import LockscreenPreview from './visuals/LockscreenPreview'
import SearchSyncPreview from './visuals/SearchSyncPreview'

type BentoCardProps = {
  eyebrow: string
  title: string
  description: string
  className: string
  children: ReactNode
}

function BentoCard({ eyebrow, title, description, className, children }: BentoCardProps) {
  return (
    <SpotlightCard className={`h-full bg-panel ${className}`}>
      <article className="flex h-full flex-1 flex-col p-6 sm:p-8">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted">{eyebrow}</p>
        <h3 className="mt-3 text-xl font-extrabold tracking-[-0.035em] text-ink sm:text-2xl">
          {title}
        </h3>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-secondary">{description}</p>
        <div className="flex flex-1 flex-col">{children}</div>
      </article>
    </SpotlightCard>
  )
}

export default function FeatureBento() {
  return (
    <section id="fitur" className="mx-auto max-w-7xl px-5 py-20 sm:px-8 sm:py-28">
      <div className="max-w-2xl">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted">Fitur</p>
        <h2 className="mt-4 text-3xl font-extrabold leading-tight tracking-[-0.04em] sm:text-4xl">
          Yang pentingnya saja, tanpa yang bikin ribet.
        </h2>
        <p className="mt-4 text-base leading-relaxed text-secondary">
          Semua hal yang dipakai sehari-hari, disiapkan supaya tetap ringan di HP dan kuota.
        </p>
      </div>

      <div className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-6">
        <BentoCard
          eyebrow="Hemat kuota"
          title="0 MB prefetch, nyata."
          description="Audio diambil saat diputar. Antrean tidak menyedot kuota lagu yang belum Anda dengar."
          className="md:col-span-4"
        >
          <DataMeter />
        </BentoCard>

        <BentoCard
          eyebrow="Lirik"
          title="Sinkron, tidak melompat."
          description="Baris aktif mengikuti lagu dari LRCLIB dan YouTube CC."
          className="md:col-span-2"
        >
          <LyricPreview />
        </BentoCard>

        <BentoCard
          eyebrow="Kontrol sistem"
          title="MediaSession native."
          description="Putar, jeda, dan ganti lagu langsung dari layar kunci atau notifikasi."
          className="md:col-span-2"
        >
          <LockscreenPreview />
        </BentoCard>

        <BentoCard
          eyebrow="Pencarian & sinkron"
          title="Cari artis, lanjut di mana saja."
          description="Top Result membantu mencari artis populer; playlist tetap sinkron lintas perangkat."
          className="md:col-span-4"
        >
          <SearchSyncPreview />
        </BentoCard>
      </div>
    </section>
  )
}
