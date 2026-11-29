const specs = [
  'Media3 Audio Engine',
  '0 MB Prefetch',
  'Lirik LRCLIB & CC',
  'Kontrol Lockscreen',
  'Cloud Sync',
  'Pencarian Cerdas',
  'Android 8.0+',
  'Ringan ~24,5 MB',
]

export default function SpecMarquee() {
  return (
    <section aria-label="Spesifikasi aplikasi" className="marquee-mask relative overflow-hidden py-3">
      <div className="marquee-track flex w-max items-center">
        {[0, 1].map((copy) => (
          <div
            key={copy}
            className={`flex shrink-0 items-center gap-8 pr-8 ${copy === 1 ? 'marquee-duplicate' : ''}`}
            aria-hidden={copy === 1}
          >
            {specs.map((spec) => (
              <span
                key={`${copy}-${spec}`}
                className="flex shrink-0 items-center gap-8 whitespace-nowrap text-[11px] font-semibold tracking-[0.02em] text-secondary"
              >
                {spec}
                <span aria-hidden="true" className="h-1 w-1 shrink-0 rounded-full bg-accent" />
              </span>
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}
