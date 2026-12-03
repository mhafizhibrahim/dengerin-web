import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import FaqAccordion from '../../components/FaqAccordion'
import InstallSteps from '../../components/InstallSteps'
import { resolveApkUrl } from '../../config/release'
import { useRelease } from '../../hooks/useRelease'
import { openExternalUrl } from '../lib/external'
import { CheckCircleIcon, DownloadCircleIcon, PhoneSpeakerIcon } from './AppIcons'
import DiscordModal, { type DiscordModalTab } from './DiscordModal'

type DownloadTab = 'apk' | 'install'

const TABS: ReadonlyArray<DiscordModalTab<DownloadTab>> = [
  { id: 'apk', label: 'Unduh APK', icon: <DownloadCircleIcon className="h-4 w-4" /> },
  { id: 'install', label: 'Cara Pasang', icon: <PhoneSpeakerIcon className="h-4 w-4" /> },
]

type DownloadApkModalProps = {
  open: boolean
  onClose: () => void
}

export default function DownloadApkModal({ open, onClose }: DownloadApkModalProps) {
  const { release, loading } = useRelease()
  const [tab, setTab] = useState<DownloadTab>('apk')
  const [openError, setOpenError] = useState('')
  const downloadUrl = resolveApkUrl(release.apkUrl)

  useEffect(() => {
    if (open) {
      setTab('apk')
      setOpenError('')
    }
  }, [open])

  return (
    <DiscordModal
      open={open}
      onClose={onClose}
      title="Unduh APK"
      tabs={TABS}
      activeTab={tab}
      onTabChange={setTab}
      layoutId="soniv-download-modal"
    >
      {tab === 'apk' ? (
        <div className="space-y-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">Berkas rilis</p>
            <h3 className="mt-2 text-2xl font-extrabold tracking-[-0.04em] text-ink">
              soniv {release.version}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-secondary">
              {loading
                ? 'Mencari aset APK terbaru dari GitHub Releases…'
                : `APK asli dari GitHub Releases • ${release.sizeLabel} • ${release.androidLabel}`}
            </p>
          </div>

          <div className="flex flex-col items-center gap-4 rounded-2xl bg-panel p-6 sm:flex-row sm:items-center">
            <div className="mx-auto shrink-0 rounded-2xl bg-white p-3 sm:mx-0">
              <QRCodeSVG
                value={downloadUrl}
                size={156}
                bgColor="#FFFFFF"
                fgColor="#121212"
                marginSize={2}
                level="M"
              />
            </div>
            <div className="min-w-0 flex-1 text-center sm:text-left">
              <p className="text-sm font-bold text-ink">Scan QR di Android</p>
              <p className="mt-2 text-xs leading-relaxed text-secondary">
                Arahkan kamera ponsel ke kode ini untuk membuka tautan unduhan resminya.
              </p>
              <p className="mt-3 break-all text-[10px] leading-relaxed text-muted">{downloadUrl}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setOpenError('')
              void openExternalUrl(downloadUrl).catch((reason: unknown) => {
                setOpenError(reason instanceof Error ? reason.message : 'Tautan tidak dapat dibuka.')
              })
            }}
            className="inline-flex items-center gap-2 rounded-full bg-accent px-5 py-3 text-xs font-extrabold text-canvas transition-[transform,filter] duration-200 hover:brightness-105 active:scale-[0.98]"
          >
            <DownloadCircleIcon className="h-4 w-4" />
            Buka tautan di browser eksternal
          </button>
          {openError && (
            <p className="text-xs font-semibold leading-relaxed text-accent" role="alert">{openError}</p>
          )}

          <div className="flex items-start gap-3 rounded-xl bg-white/[0.04] p-4">
            <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
            <p className="text-xs leading-relaxed text-secondary">
              Jika GitHub API sedang tidak tersedia, tautan tetap mengarah ke halaman rilis terbaru.
              SHA-256 rilis: <span className="break-all font-mono text-ink">{release.sha256}</span>
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">Panduan</p>
            <h3 className="mt-2 text-2xl font-extrabold tracking-[-0.04em] text-ink">
              Pasang di Android
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-secondary">
              Tiga langkah singkat, lalu pertanyaan yang paling sering ditanyakan.
            </p>
          </div>
          <InstallSteps />
          <FaqAccordion />
        </div>
      )}
    </DiscordModal>
  )
}
