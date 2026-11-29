import { Link } from 'react-router-dom'
import DengerinLogo from '../components/DengerinLogo'
import { APP_VERSION } from '../config/release'

export default function MobileGate() {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#080808] px-5">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/3 h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/10 blur-[90px]"
      />
      <div className="relative w-full max-w-md text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-elevated text-accent">
          <DengerinLogo size={38} />
        </div>
        <p className="mt-7 text-[11px] font-bold uppercase tracking-[0.18em] text-muted">Dengerin untuk Desktop</p>
        <h1 className="mt-3 text-3xl font-extrabold tracking-[-0.045em] leading-[1.1]">
          Web player ini hanya untuk laptop dan PC.
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-secondary">
          Di ponsel, pakai aplikasi Dengerin agar lirik, kontrol layar kunci, dan hemat kuota tetap terasa ringan.
        </p>
        <Link
          to="/pembaruan"
          className="mt-8 inline-flex w-full items-center justify-center rounded-full bg-accent px-6 py-4 text-sm font-extrabold text-canvas transition-[transform,filter] duration-200 ease-soft hover:brightness-105 active:scale-[0.98]"
        >
          Unduh Dengerin {APP_VERSION} (APK)
        </Link>
        <Link
          to="/"
          className="mt-4 inline-block text-sm font-semibold text-secondary hover:text-ink hover:underline"
        >
          Kembali ke Beranda Web
        </Link>
      </div>
    </main>
  )
}
