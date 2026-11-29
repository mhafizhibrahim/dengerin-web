import { Link } from 'react-router-dom'
import DengerinLogo from '../../components/DengerinLogo'
import { ArrowLeftIcon, DownloadIcon } from '../components/AppIcons'

export default function WebComingSoonPage() {
  return (
    <main className="relative isolate flex min-h-screen w-full items-center justify-center overflow-hidden bg-canvas px-5 py-16 sm:px-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-20"
        style={{
          background:
            'radial-gradient(circle at 50% 8%, rgba(36, 208, 101, 0.13) 0%, rgba(18, 18, 18, 0) 52%), linear-gradient(180deg, #1b1b1b 0%, #121212 68%)',
        }}
      />
      <div
        aria-hidden="true"
        className="ambient-glow animate-float-soft pointer-events-none absolute -top-16 left-1/2 -z-10 h-56 w-56 -translate-x-1/2 rounded-full bg-accent/15"
      />
      <div
        aria-hidden="true"
        className="ambient-glow pointer-events-none absolute -bottom-20 right-[8%] -z-10 h-64 w-64 rounded-full bg-accent/10"
      />

      <div className="mx-auto flex w-full max-w-3xl flex-col items-center text-center">
        <div className="animate-reveal-soft">
          <div className="inline-flex items-center gap-3 rounded-full bg-elevated px-4 py-2 shadow-[0_12px_40px_rgba(0,0,0,0.45)]">
            <span className="animate-soft-pulse text-accent">
              <DengerinLogo size={22} />
            </span>
            <span className="dengerin-text-eyebrow text-secondary">Dengerin</span>
          </div>
        </div>

        <p
          className="dengerin-text-eyebrow animate-reveal-soft mt-10 text-muted"
          style={{ animationDelay: '80ms' }}
        >
          Web Player
        </p>
        <h1
          className="dengerin-text-display animate-reveal-soft mt-4 text-balance text-ink"
          style={{ animationDelay: '140ms' }}
        >
          Sedang disiapkan.
        </h1>
        <p
          className="dengerin-text-body animate-reveal-soft mt-5 max-w-xl text-secondary"
          style={{ animationDelay: '200ms' }}
        >
          Dengerin Web Player akan segera hadir di browser. Sementara itu, dengarkan lewat Dengerin
          Desktop (.exe) yang lebih cepat dan bebas buffer.
        </p>

        <div
          className="animate-reveal-soft mt-10 w-full max-w-xl rounded-3xl bg-panel p-6 text-left shadow-[0_24px_70px_rgba(0,0,0,0.45)] sm:p-8"
          style={{ animationDelay: '260ms' }}
        >
          <div className="flex items-start gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-elevated text-accent">
              <DownloadIcon className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold tracking-[-0.03em] text-ink sm:text-xl">
                Dengerin Desktop (.exe)
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-secondary sm:text-base">
                Buka lebih cepat, putar lagu tanpa tersendat, dan lanjutkan dengar kapan saja dari
                komputer.
              </p>
            </div>
          </div>
        </div>

        <div className="animate-reveal-soft mt-10" style={{ animationDelay: '320ms' }}>
          <Link
            to="/"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-accent px-6 py-3.5 text-sm font-extrabold text-canvas transition-[transform,opacity] duration-200 ease-soft hover:brightness-105 active:scale-[0.98]"
          >
            <ArrowLeftIcon className="h-4 w-4" />
            Kembali ke halaman utama
          </Link>
        </div>
      </div>
    </main>
  )
}
