import { useEffect, useRef, useState } from 'react'
import { APK_FILENAME, MIN_ANDROID, MIN_SDK, resolveApkUrl } from '../config/release'
import { useRelease } from '../hooks/useRelease'
import { CheckIcon, CopyIcon } from './Icons'
import QrDownload from './QrDownload'

type CopiedField = 'sha' | 'link' | null

async function writeToClipboard(text: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }

  const area = document.createElement('textarea')
  area.value = text
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  document.execCommand('copy')
  document.body.removeChild(area)
}

export default function DownloadCard() {
  const { release } = useRelease()
  const [copied, setCopied] = useState<CopiedField>(null)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const handleCopy = async (field: Exclude<CopiedField, null>, text: string) => {
    try {
      await writeToClipboard(text)
    } catch {
      return
    }
    setCopied(field)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setCopied(null), 2000)
  }

  const downloadLink = resolveApkUrl(release.apkUrl)

  return (
    <div className="rounded-3xl bg-panel/60 p-7 sm:p-8">
      <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted">Berkas rilis</p>
      <h2 className="mt-3 text-2xl font-extrabold tracking-[-0.04em] sm:text-3xl">
        Siap dipasang di Android
      </h2>
      <p className="mt-3 max-w-xl text-sm leading-relaxed text-secondary">
        Unduh sekali. Pembaruan berikutnya langsung dari dalam aplikasi.
      </p>

      <div className="mt-8 space-y-3">
        <div className="flex justify-between gap-4 text-xs">
          <span className="text-muted">Nama file</span>
          <span className="text-right font-semibold text-secondary">{APK_FILENAME}</span>
        </div>
        <div className="flex justify-between gap-4 text-xs">
          <span className="text-muted">Ukuran</span>
          <span className="font-semibold text-secondary">~{release.sizeLabel}</span>
        </div>
        <div className="flex justify-between gap-4 text-xs">
          <span className="text-muted">Kebutuhan</span>
          <span className="text-right font-semibold text-secondary">
            {MIN_ANDROID} (minSdk {MIN_SDK})
          </span>
        </div>
      </div>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <a
          href={release.apkUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 inline-flex items-center justify-center rounded-full bg-accent px-6 py-3.5 text-sm font-extrabold text-canvas transition-[transform,opacity] duration-200 ease-soft hover:brightness-105 active:scale-[0.99]"
        >
          Unduh Sekarang
        </a>
        <button
          type="button"
          onClick={() => void handleCopy('link', downloadLink)}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-elevated px-5 py-3.5 text-sm font-bold text-ink transition-[transform,opacity] duration-200 ease-soft hover:bg-hover active:scale-[0.99]"
        >
          {copied === 'link' ? <CheckIcon className="h-4 w-4 text-accent" /> : <CopyIcon className="h-4 w-4" />}
          {copied === 'link' ? 'Tersalin' : 'Salin tautan'}
        </button>
        <QrDownload url={release.apkUrl} />
      </div>

      <div className="mt-7 rounded-2xl bg-elevated p-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
            SHA-256 Checksum
          </p>
          <button
            type="button"
            onClick={() => void handleCopy('sha', release.sha256)}
            className="inline-flex items-center gap-1.5 rounded-full bg-elevated-2 px-3 py-1.5 text-[11px] font-bold text-ink hover:bg-hover"
          >
            {copied === 'sha' ? <CheckIcon className="h-3 w-3 text-accent" /> : <CopyIcon className="h-3 w-3" />}
            {copied === 'sha' ? 'Tersalin' : 'Salin'}
          </button>
        </div>
        <p className="mt-3 break-all font-mono text-[11px] leading-relaxed text-secondary">
          {release.sha256}
        </p>
      </div>
    </div>
  )
}
