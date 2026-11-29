import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { resolveApkUrl } from '../config/release'
import { QrIcon } from './Icons'

type QrDownloadProps = {
  url: string
}

export default function QrDownload({ url }: QrDownloadProps) {
  const [open, setOpen] = useState(false)
  const qrValue = resolveApkUrl(url)

  useEffect(() => {
    if (!open) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    const previousOverflow = document.body.style.overflow

    document.addEventListener('keydown', onKeyDown)
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [open])

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hidden items-center justify-center gap-2 rounded-full bg-elevated px-5 py-3.5 text-sm font-bold text-ink transition-[transform,opacity] duration-200 ease-soft hover:bg-hover active:scale-[0.99] md:inline-flex"
      >
        <QrIcon className="h-4 w-4" />
        Scan QR di HP
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 p-5 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="qr-title"
            className="relative w-full max-w-sm rounded-3xl bg-panel p-7 text-center"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Tutup QR"
              className="absolute right-4 top-4 rounded-full bg-elevated px-3 py-1.5 text-xs font-bold text-ink hover:bg-hover"
            >
              Tutup
            </button>

            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted">
              Unduh cepat
            </p>
            <h2 id="qr-title" className="mt-3 text-xl font-extrabold tracking-[-0.03em]">
              Scan QR di HP
            </h2>

            <div className="mx-auto mt-6 w-fit rounded-2xl bg-white p-3">
              <QRCodeSVG
                value={qrValue}
                size={190}
                bgColor="#FFFFFF"
                fgColor="#121212"
                marginSize={2}
                level="M"
              />
            </div>

            <p className="mt-5 text-sm leading-relaxed text-secondary">
              Arahkan kamera HP untuk langsung mengunduh Dengerin
            </p>
            <p className="mt-3 break-all text-[10px] leading-relaxed text-muted">{qrValue}</p>
          </div>
        </div>
      )}
    </>
  )
}
