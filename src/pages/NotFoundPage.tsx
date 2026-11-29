import { Link, useLocation } from 'react-router-dom'
import DengerinLogo from '../components/DengerinLogo'

export default function NotFoundPage() {
  const location = useLocation()

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-7xl flex-col items-center justify-center px-5 py-28 text-center sm:px-8">
      <DengerinLogo size={48} className="text-secondary/70" />
      <p className="mt-7 text-[11px] font-bold uppercase tracking-[0.18em] text-muted">
        404
      </p>
      <h1 className="mt-4 text-3xl font-extrabold tracking-[-0.04em] sm:text-4xl">
        Halaman ini tidak ada.
      </h1>
      <p className="mt-4 max-w-md text-sm leading-relaxed text-secondary">
        Alamat <span className="break-all text-muted">{location.pathname}</span> tidak dikenal.
        Pilih salah satu halaman di bawah.
      </p>

      <div className="mt-9 flex flex-col gap-3 sm:flex-row">
        <Link
          to="/"
          className="inline-flex items-center justify-center rounded-full bg-accent px-6 py-3.5 text-sm font-extrabold text-canvas transition-[transform,opacity] duration-200 ease-soft hover:brightness-105 active:scale-[0.98]"
        >
          Kembali ke beranda
        </Link>
        <Link
          to="/pembaruan"
          className="inline-flex items-center justify-center rounded-full bg-elevated px-6 py-3.5 text-sm font-bold text-ink transition-[transform,opacity] duration-200 ease-soft hover:bg-hover active:scale-[0.98]"
        >
          Lihat pembaruan
        </Link>
      </div>
    </div>
  )
}
