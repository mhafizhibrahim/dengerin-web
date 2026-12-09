import { Link } from 'react-router-dom'
import { ArrowRightIcon, NoteIcon, PlayIcon, QrIcon } from './Icons'

const points = [
  {
    icon: QrIcon,
    title: 'Pindai QR di Wi-Fi sama',
    description: 'Buka panel Connect di desktop, lalu pindai QR. Ponsel masuk setelah kamu tekan Izinkan.',
  },
  {
    icon: PlayIcon,
    title: 'Kontrol penuh dari ponsel',
    description: 'Putar, jeda, pindah lagu, cari, buka playlist, dan atur volume desktop.',
  },
  {
    icon: NoteIcon,
    title: 'Lirik tetap sinkron',
    description: 'Lirik mengikuti lagu yang sedang diputar, baik suara di komputer maupun di ponsel.',
  },
]

export default function ConnectTeaser() {
  return (
    <section id="connect" className="mx-auto max-w-7xl px-5 pb-24 sm:px-8">
      <div className="relative overflow-hidden rounded-3xl bg-panel p-7 sm:p-9">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-accent/10 blur-3xl"
        />

        <div className="relative grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-center">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted">
              soniv Connect
            </p>
            <h2 className="mt-4 text-3xl font-extrabold tracking-[-0.04em] sm:text-4xl">
              Ponsel jadi remote desktop.
            </h2>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-secondary sm:text-base">
              Sambungkan ponsel ke aplikasi soniv di komputer lewat Wi-Fi yang sama. Tidak perlu
              akun, cukup pindai QR dari panel Connect lalu setujui di desktop.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                to="/connect"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-accent px-6 py-3.5 text-sm font-extrabold text-canvas transition-[transform,opacity] duration-200 ease-soft hover:brightness-105 active:scale-[0.98]"
              >
                Buka soniv Connect
                <ArrowRightIcon className="h-4 w-4" />
              </Link>
              <Link
                to="/cara-pasang"
                className="inline-flex items-center justify-center rounded-full bg-elevated px-6 py-3.5 text-sm font-bold text-ink transition-[transform,opacity] duration-200 ease-soft hover:bg-hover active:scale-[0.98]"
              >
                Panduan pemasangan
              </Link>
            </div>

            <p className="mt-3 text-xs text-muted">
              Aplikasi desktop soniv harus terbuka dan HP berada di Wi-Fi yang sama.
            </p>
          </div>

          <ul className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
            {points.map(({ icon: Icon, title, description }) => (
              <li
                key={title}
                className="flex items-start gap-3 rounded-2xl bg-elevated px-4 py-3.5"
              >
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
                  <Icon className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-bold text-ink">{title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-secondary">{description}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
