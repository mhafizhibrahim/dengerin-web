import { Link } from 'react-router-dom'
import FaqAccordion from '../components/FaqAccordion'
import { ArrowRightIcon } from '../components/Icons'
import InstallSteps from '../components/InstallSteps'
import Reveal from '../components/Reveal'

export default function InstallGuidePage() {
  return (
    <div className="mx-auto max-w-7xl px-5 pb-28 pt-32 sm:px-8 sm:pt-40">
      <header className="max-w-2xl">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted">Cara Pasang</p>
        <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-[-0.04em] sm:text-4xl">
          Pasang Dengerin di Android
        </h1>
        <p className="mt-4 text-base leading-relaxed text-secondary">
          Tiga langkah singkat, lalu lanjut ke pertanyaan yang paling sering ditanyakan.
        </p>
      </header>

      <Reveal className="mt-12">
        <InstallSteps />
      </Reveal>

      <Reveal>
        <section className="mt-20">
          <h2 className="text-2xl font-extrabold tracking-[-0.04em] sm:text-3xl">
            Pertanyaan umum
          </h2>
          <FaqAccordion />
        </section>
      </Reveal>

      <div className="mt-16">
        <Link
          to="/pembaruan"
          className="inline-flex items-center gap-2 text-sm font-bold text-secondary hover:text-ink"
        >
          Buka halaman unduhan &amp; checksum
          <ArrowRightIcon className="h-4 w-4" />
        </Link>
      </div>
    </div>
  )
}
