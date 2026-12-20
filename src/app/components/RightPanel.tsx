import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { QRCodeSVG } from 'qrcode.react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import type { ApiArtistDetail, ApiTrack as Track, ConnectDevice, ConnectOutputTarget } from '../../../shared/types'
import { approveConnectDevice, fetchConnectSession, fetchNetworkInfo, fetchArtist, isDesktopApp, revokeConnectDevice, updateConnectSession } from '../lib/api'
import { buildConnectUrl, canonicalConnectUrl } from '../lib/connectAddress'
import { resolveConnectTransport } from '../lib/connectTransport'
import { lookupItunesArtwork, safeArtworkUrl, squareCropClass } from '../lib/artwork'
import { openExternalUrl } from '../lib/external'
import { useLyrics } from '../hooks/useLyrics'
import { useVirtualRows } from '../hooks/useVirtualRows'
import { lyricLineClass } from '../lib/lyricMotion'
import { useArtworkTheme } from '../utils/artworkTheme'
import { formatTime, qualityDetails } from '../lib/format'
import { openSettingsModal } from '../lib/modalEvents'
import { controlTap, panelViewVariants } from '../lib/motion'
import { useProgressTime } from '../player/playbackProgress'
import { selectCurrentTrack, usePlayerStore } from '../store/playerStore'
import AudioVisualizer from './AudioVisualizer'
import {
  BluetoothIcon,
  CheckCircleIcon,
  CheckIcon,
  ChevronLeftIcon,
  CloseIcon,
  ConnectDeviceIcon,
  CopyIcon,
  GripIcon,
  MaximizeIcon,
  MicIcon,
  MoreIcon,
  PhoneSpeakerIcon,
  PlayIcon,
  PlusIcon,
  PlusCircleIcon,
  QueueIcon,
  TrashIcon,
  VerifiedIcon,
} from './AppIcons'
import { Cover, Equalizer, IconAction } from './Media'
import LyricOffsetControl, { offsetSubtitle } from './LyricOffsetControl'
import MeshBackdrop from './MeshBackdrop'
import PortalMenu from './PortalMenu'
import Tooltip from './Tooltip'
import TrackMenu from './TrackMenu'

type SelectableMediaDevices = MediaDevices & {
  selectAudioOutput?: (options?: { deviceId?: string }) => Promise<MediaDeviceInfo>
}

function ConnectElapsed() {
  return <span className="shrink-0 text-[11px] tabular-nums text-secondary">{formatTime(useProgressTime())}</span>
}

function ConnectView() {
  const code = usePlayerStore((state) => state.connectCode)
  const hostName = usePlayerStore((state) => state.connectHostName)
  const receiverName = usePlayerStore((state) => state.connectReceiverName)
  const outputTarget = usePlayerStore((state) => state.connectOutputTarget)
  const sinkId = usePlayerStore((state) => state.connectSinkId)
  const sinkLabel = usePlayerStore((state) => state.connectSinkLabel)
  const setOutputTarget = usePlayerStore((state) => state.setConnectOutputTarget)
  const setOutputHold = usePlayerStore((state) => state.setConnectOutputHold)
  const setSink = usePlayerStore((state) => state.setConnectSink)
  const linkState = usePlayerStore((state) => state.connectLinkState)
  const rttMs = usePlayerStore((state) => state.connectRttMs)
  const hasTurn = usePlayerStore((state) => state.connectHasTurn)
  const notice = usePlayerStore((state) => state.connectNotice)
  const regenerateCode = usePlayerStore((state) => state.regenerateConnectCode)
  const track = usePlayerStore(selectCurrentTrack)
  const isPlaying = usePlayerStore((state) => state.isPlaying)
  const navigate = useNavigate()
  const isCloud = resolveConnectTransport() === 'cloud'

  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [error, setError] = useState('')
  const [connectLinkError, setConnectLinkError] = useState('')
  const [copied, setCopied] = useState(false)
  const [modal, setModal] = useState<'about' | 'help' | null>(null)
  const [lanConnectBase, setLanConnectBase] = useState(() => (isDesktopApp ? 'http://127.0.0.1:3001' : window.location.origin))
  const [lanToken, setLanTokenValue] = useState('')
  const [pendingDevices, setPendingDevices] = useState<ConnectDevice[]>([])
  const [approvedDevices, setApprovedDevices] = useState<ConnectDevice[]>([])
  const [approvalBusy, setApprovalBusy] = useState('')

  useEffect(() => {
    if (!isDesktopApp) return
    let cancelled = false
    void fetchNetworkInfo()
      .then((info) => {
        if (cancelled) return
        if (info.baseUrl) setLanConnectBase(info.baseUrl)
        if (info.lanToken) setLanTokenValue(info.lanToken)
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [])

  /* Desktop memantau permintaan perangkat dari ponsel yang memindai QR. */
  useEffect(() => {
    if (!isDesktopApp || isCloud) return
    if (!/^\d{6}$/.test(code)) return
    let cancelled = false
    let timer = 0

    const poll = async () => {
      try {
        const response = await fetchConnectSession(code)
        if (cancelled) return
        setPendingDevices(response.session?.pendingReceivers ?? [])
        setApprovedDevices(response.session?.approvedReceivers ?? [])
      } catch {
        // Panel tetap tenang saat backend sesaat tidak tersedia.
      } finally {
        if (!cancelled) timer = window.setTimeout(() => { void poll() }, 2200)
      }
    }

    void poll()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [code, isCloud])

  const lanUrl = buildConnectUrl(lanConnectBase, code, lanToken)
  const cloudUrl = canonicalConnectUrl(code)
  const shownConnectUrl = isCloud ? cloudUrl : lanUrl
  const resolveDevice = async (deviceId: string, approve: boolean) => {
    if (approvalBusy) return
    setApprovalBusy(deviceId)
    try {
      await approveConnectDevice(deviceId, approve)
      setPendingDevices((current) => current.filter((device) => device.id !== deviceId))
    } catch {
      setError('Permintaan perangkat tidak dapat diproses. Coba lagi.')
    } finally {
      setApprovalBusy('')
    }
  }
  const revokeDevice = async (deviceId: string) => {
    if (approvalBusy) return
    setApprovalBusy(deviceId)
    try {
      await revokeConnectDevice({ deviceId })
      setApprovedDevices((current) => current.filter((device) => device.id !== deviceId))
    } catch {
      setError('Perangkat tidak dapat diputuskan. Coba lagi.')
    } finally {
      setApprovalBusy('')
    }
  }
  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return
    try {
      const all = await navigator.mediaDevices.enumerateDevices()
      const unique = new Map<string, MediaDeviceInfo>()
      for (const device of all) {
        if (device.kind !== 'audiooutput' || !device.deviceId) continue
        if (!unique.has(device.deviceId)) unique.set(device.deviceId, device)
      }
      setDevices([...unique.values()].slice(0, 8))
    } catch {
      // Daftar perangkat bisa ditolak sebelum izin diberikan.
    }
  }, [])

  useEffect(() => {
    void refreshDevices()
    const media = navigator.mediaDevices
    if (!media?.addEventListener) return
    media.addEventListener('devicechange', refreshDevices)
    return () => media.removeEventListener('devicechange', refreshDevices)
  }, [refreshDevices])

  const chooseSink = async (device: MediaDeviceInfo) => {
    if (!device.deviceId) return
    setSink(device.deviceId, device.label || 'Speaker Bluetooth')
    setError('')
    if (!isCloud) void updateConnectSession({ code, hostName, outputTarget }).catch(() => {})
  }

  const selectSpeaker = async () => {
    const media = navigator.mediaDevices as SelectableMediaDevices
    if (typeof media?.selectAudioOutput !== 'function') {
      setError('Browser ini belum menyediakan pemilih output. Pilih perangkat dari daftar di bawah.')
      return
    }
    try {
      const device = await media.selectAudioOutput.call(media)
      if (device) await chooseSink(device)
    } catch {
      setError('Pemilihan output dibatalkan.')
    }
  }

  const chooseOutput = (target: ConnectOutputTarget) => {
    setError('')
    // Di cloud, host memublikasikan `outputTarget` dari store setiap ~1,2 dtk;
    // panggilan HTTP lama tidak diperlukan (dan bisa gagal di luar LAN).
    const pushLegacy = () => {
      if (!isCloud) void updateConnectSession({ code, hostName, outputTarget: target }).catch(() => {})
    }
    if (target === 'host' && outputTarget === 'phone' && receiverName) {
      // Suara desktop ditahan sampai ponsel melaporkan sudah berhenti, supaya
      // tidak pernah ada dua sumber audio berbunyi bersamaan. AudioBridge
      // memasang jaring aman bila ponsel terputus di tengah perpindahan.
      setOutputHold(true)
      setOutputTarget('host')
      pushLegacy()
      return
    }
    setOutputHold(false)
    setOutputTarget(target)
    pushLegacy()
  }

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shownConnectUrl || lanUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setError('Tautan tidak dapat disalin. Pindai QR atau buka halaman ponsel dari tautan di atas.')
    }
  }

  const activeSink = sinkLabel || 'Output default browser'

  return (
    <div className="min-w-0 max-w-full overflow-x-hidden px-4 pb-10">
      <section className="mt-2 w-full max-w-full overflow-hidden rounded-2xl bg-panel p-4 shadow-[0_12px_34px_rgba(0,0,0,0.28)] @[320px]:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="soniv-text-eyebrow text-muted">Perangkat aktif</p>
            <div className="mt-2 flex min-w-0 items-center gap-2">
              <span className="h-2 w-2 shrink-0 rounded-full bg-accent" />
              <h3 className="min-w-0 flex-1 truncate text-base font-extrabold text-ink">{hostName}</h3>
              {isPlaying && <Equalizer className="ml-auto shrink-0" bars={3} />}
            </div>
            <p className="mt-1 truncate text-xs text-secondary">{activeSink}</p>
          </div>
          <ConnectDeviceIcon className="h-6 w-6 shrink-0 text-accent" />
        </div>

        {track ? (
          <div className="mt-4 flex min-w-0 items-center gap-3 rounded-xl bg-elevated p-3">
            <Cover src={track.coverUrl || track.thumbnail} videoId={track.videoId} alt="" className="h-11 w-11 shrink-0 rounded-lg" logoClassName="h-5 w-5" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-ink">{track.title}</p>
              <p className="truncate text-[11px] text-secondary">{track.artist}</p>
            </div>
            <ConnectElapsed />
          </div>
        ) : (
          <p className="mt-4 rounded-xl bg-elevated p-3 text-xs text-secondary">Putar lagu untuk mulai menyambungkan perangkat.</p>
        )}
      </section>

      <section className="mt-4 w-full max-w-full min-w-0">
        <p className="soniv-text-eyebrow text-muted">Output suara</p>
        <div className="mt-2 grid gap-2">
          <button
            type="button"
            onClick={() => chooseOutput('host')}
            className={`flex w-full min-w-0 items-center gap-3 rounded-xl p-4 text-left transition-colors duration-200 ${
              outputTarget === 'host' ? 'bg-accent/15' : 'bg-panel hover:bg-elevated'
            }`}
          >
            <BluetoothIcon className={`h-5 w-5 shrink-0 ${outputTarget === 'host' ? 'text-accent' : 'text-secondary'}`} />
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-bold text-ink">Suara di komputer</span>
              <span className="mt-0.5 block text-[11px] leading-relaxed text-secondary">Speaker, headphone, atau perangkat Bluetooth yang dipilih.</span>
            </span>
            {outputTarget === 'host' && <CheckCircleIcon className="h-5 w-5 shrink-0 text-accent" />}
          </button>
          <button
            type="button"
            onClick={() => chooseOutput('phone')}
            className={`flex w-full min-w-0 items-center gap-3 rounded-xl p-4 text-left transition-colors duration-200 ${
              outputTarget === 'phone' ? 'bg-accent/15' : 'bg-panel hover:bg-elevated'
            }`}
          >
            <PhoneSpeakerIcon className={`h-5 w-5 shrink-0 ${outputTarget === 'phone' ? 'text-accent' : 'text-secondary'}`} />
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-bold text-ink">Suara di ponsel</span>
              <span className="mt-0.5 block text-[11px] leading-relaxed text-secondary">Komputer tetap menampilkan progres dan lirik tanpa suara lokal.</span>
            </span>
            {outputTarget === 'phone' && <CheckCircleIcon className="h-5 w-5 shrink-0 text-accent" />}
          </button>
        </div>
      </section>

      <section className="mt-4 w-full max-w-full overflow-hidden rounded-2xl bg-panel p-4 @[320px]:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="soniv-text-eyebrow text-muted">Pilih speaker</p>
            <h4 className="mt-1 text-sm font-bold text-ink">Output audio komputer</h4>
          </div>
          <Tooltip label="Pilih output audio" side="right">
            <button
              type="button"
              onClick={() => { void selectSpeaker() }}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-elevated text-secondary transition-colors duration-200 hover:bg-hover hover:text-ink"
              aria-label="Pilih output audio"
            >
              <PlusCircleIcon className="h-4 w-4" />
            </button>
          </Tooltip>
        </div>
        <button
          type="button"
          onClick={() => { void selectSpeaker() }}
          className="mt-3 flex w-full min-w-0 items-center gap-3 rounded-xl bg-elevated p-3 text-left transition-colors duration-200 hover:bg-hover"
        >
          <BluetoothIcon className="h-5 w-5 shrink-0 text-accent" />
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-bold text-ink">Pilih speaker Bluetooth</span>
            <span className="mt-0.5 block text-[11px] leading-relaxed text-secondary">Gunakan pemilih output bawaan browser.</span>
          </span>
        </button>
        {devices.length > 0 && (
          <div className="mt-3 space-y-1.5">
            {devices.map((device) => {
              const active = device.deviceId === sinkId
              return (
                <button
                  key={device.deviceId}
                  type="button"
                  onClick={() => { void chooseSink(device) }}
                  className={`flex w-full min-w-0 items-center gap-3 rounded-lg p-2.5 text-left transition-colors duration-200 ${
                    active ? 'bg-accent/15' : 'hover:bg-ink/[0.06]'
                  }`}
                >
                  <BluetoothIcon className={`h-4 w-4 shrink-0 ${active ? 'text-accent' : 'text-secondary'}`} />
                  <span className="min-w-0 flex-1 truncate text-[11px] font-semibold text-secondary">
                    {device.label || `Perangkat audio ${device.deviceId.slice(0, 6)}`}
                  </span>
                  {active && <CheckIcon className="h-3.5 w-3.5 shrink-0 text-accent" />}
                </button>
              )
            })}
          </div>
        )}
        {error && <p className="mt-3 text-[11px] leading-relaxed text-secondary">{error}</p>}
      </section>

      <section className="mt-4 w-full max-w-full overflow-hidden rounded-2xl bg-panel p-4 @[320px]:p-5">
        <p className="soniv-text-eyebrow text-muted">Sambung ponsel</p>
        <h4 className="mt-1 text-sm font-bold text-ink">Jadikan ponsel sebagai speaker</h4>
        <div className="mt-4 flex min-w-0 flex-col items-stretch gap-4 @[320px]:flex-row @[320px]:items-start">
          <div className="mx-auto flex aspect-square w-full max-w-[168px] min-w-0 items-center justify-center self-center rounded-xl bg-white p-3 shadow-[0_10px_28px_rgba(0,0,0,0.35)] @[320px]:mx-0 @[320px]:w-[min(42cqw,168px)] @[320px]:max-w-[168px] @[320px]:self-start">
            <QRCodeSVG value={shownConnectUrl} className="block h-auto w-full max-w-full" level="M" bgColor="#FFFFFF" fgColor="#000000" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] leading-relaxed text-secondary">Pindai QR dengan kamera ponsel. Ponsel akan meminta izin; tekan Izinkan di bawah.</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {isCloud ? (
                <span className="rounded-full bg-accent/15 px-2.5 py-1 text-[10px] font-semibold text-accent">
                  soniv.my.id · lintas jaringan
                </span>
              ) : (
                <span className="rounded-full bg-accent/15 px-2.5 py-1 text-[10px] font-semibold text-accent">
                  Jaringan Lokal (LAN)
                </span>
              )}
            </div>
            <p className="mt-2 truncate text-[10px] text-muted">{shownConnectUrl}</p>
            {!isCloud && (
              <p className="mt-1 text-[10px] leading-relaxed text-muted">
                HP dan PC harus di Wi-Fi yang sama. Token pada QR hanya untuk meminta izin, bukan kunci kontrol.
              </p>
            )}
            {isCloud && (
              <p className="mt-1 text-[10px] leading-relaxed text-muted">
                Ponsel tidak perlu satu Wi-Fi. Lagu online tetap jalan lewat HTTP bila sambungan langsung gagal.
              </p>
            )}
            <button
              type="button"
              onClick={() => { void copyLink() }}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-elevated px-3 py-2.5 text-[11px] font-bold text-secondary transition-colors duration-200 hover:bg-hover hover:text-ink"
            >
              <CopyIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{copied ? 'Tautan tersalin' : 'Salin tautan'}</span>
            </button>
            <a
              href={shownConnectUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(event) => {
                if (!isDesktopApp) return
                event.preventDefault()
                void openExternalUrl(shownConnectUrl)
                  .then(() => setConnectLinkError(''))
                  .catch((reason: unknown) => {
                    setConnectLinkError(reason instanceof Error ? reason.message : 'Tautan tidak dapat dibuka.')
                  })
              }}
              className="mt-3 block text-center text-[11px] font-bold text-accent hover:underline @[320px]:text-left"
            >
              Buka halaman ponsel
            </a>
            {connectLinkError && (
              <p className="mt-2 text-[11px] leading-relaxed text-accent" role="alert">{connectLinkError}</p>
            )}
            <p className="mt-2 truncate text-center text-[10px] text-muted" title={shownConnectUrl}>
              {(shownConnectUrl || '').replace(/^https?:\/\//, '').replace(/\?.*$/, '')}
            </p>
          </div>
        </div>
        <div className="mt-4 min-w-0 rounded-xl bg-elevated p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-secondary">Status ponsel</p>
            {isCloud && (
              <button
                type="button"
                onClick={() => regenerateCode()}
                className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-secondary transition-colors hover:bg-ink/10 hover:text-ink"
              >
                Ganti kode
              </button>
            )}
          </div>
          <p className="mt-1 truncate text-xs font-bold text-ink">
            {receiverName ? `${receiverName} tersambung` : approvedDevices.length > 0 ? `${approvedDevices.length} perangkat diizinkan` : 'Menunggu ponsel memindai QR'}
          </p>
          {isCloud && (
            <p className="mt-1 text-[10px] leading-relaxed text-secondary">
              {linkState === 'connected'
                ? `Audio langsung WebRTC${hasTurn ? ' lewat relay TURN' : ' (P2P)'}${typeof rttMs === 'number' ? ` · ${Math.round(rttMs)} ms` : ''}`
                : linkState === 'connecting'
                  ? 'Menyiapkan sambungan audio langsung...'
                  : linkState === 'fallback'
                    ? 'Audio lewat HTTP. Lagu online tetap tersinkron.'
                    : 'Siap menyambungkan audio.'}
            </p>
          )}
          {notice && <p className="mt-1 text-[10px] leading-relaxed text-accent">{notice}</p>}
          {isCloud && !hasTurn && (
            <p className="mt-1 text-[10px] leading-relaxed text-muted">
              Relay TURN belum aktif; jaringan seluler yang ketat bisa memakai fallback HTTP untuk lagu online.
            </p>
          )}

          {pendingDevices.length > 0 && (
            <div className="mt-3 space-y-2">
              {pendingDevices.map((device) => (
                <div key={device.id} className="rounded-lg bg-accent/10 p-2.5">
                  <div className="flex items-center gap-2">
                    <PhoneSpeakerIcon className="h-4 w-4 shrink-0 text-accent" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] font-bold text-ink">{device.name}</p>
                      <p className="truncate text-[10px] text-secondary">{device.ip || 'Jaringan lokal'} ingin mengontrol</p>
                    </div>
                  </div>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => { void resolveDevice(device.id, true) }}
                      disabled={approvalBusy === device.id}
                      className="flex-1 rounded-full bg-accent px-3 py-1.5 text-[10px] font-bold text-black disabled:opacity-50"
                    >
                      {approvalBusy === device.id ? 'Memproses...' : 'Izinkan'}
                    </button>
                    <button
                      type="button"
                      onClick={() => { void resolveDevice(device.id, false) }}
                      disabled={approvalBusy === device.id}
                      className="rounded-full bg-[#2A2A2A] px-3 py-1.5 text-[10px] font-bold text-secondary disabled:opacity-50"
                    >
                      Tolak
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {isDesktopApp && !isCloud && approvedDevices.length > 0 && (
            <div className="mt-3 space-y-1.5">
              {approvedDevices.map((device) => (
                <div key={device.id} className="flex items-center gap-2 rounded-lg px-1">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                  <span className="min-w-0 flex-1 truncate text-[10px] text-secondary">{device.name}</span>
                  <button
                    type="button"
                    onClick={() => { void revokeDevice(device.id) }}
                    disabled={approvalBusy === device.id}
                    className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold text-secondary transition-colors hover:bg-ink/10 hover:text-ink disabled:opacity-50"
                  >
                    Putuskan
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="mt-4 w-full max-w-full overflow-hidden rounded-2xl bg-panel p-4 @[320px]:p-5">
        <p className="soniv-text-eyebrow text-muted">Cara pakai</p>
        <ol className="mt-3 space-y-3">
          {(isCloud ? [
            'Pindai QR atau buka soniv.my.id/connect di ponsel.',
            'Tekan Izinkan di kartu permintaan perangkat pada panel ini.',
            'Tekan Mulai dengar sekali agar audio ponsel siap diputar.',
            'Pilih Suara di ponsel, lalu kontrol putar dari mana saja.',
          ] : [
            'Pindai QR di atas dengan kamera ponsel (Wi-Fi sama).',
            'Tekan Izinkan di kartu permintaan perangkat pada panel ini.',
            'Tekan Mulai dengar sekali agar audio ponsel siap diputar.',
            'Pilih Suara di ponsel, lalu kontrol putar dari mana saja.',
          ]).map((step, index) => (
            <li key={step} className="flex min-w-0 items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent/15 text-[11px] font-bold text-accent">
                {index + 1}
              </span>
              <span className="min-w-0 text-xs leading-relaxed text-secondary">{step}</span>
            </li>
          ))}
        </ol>
      </section>

      <div className="mt-4 flex min-w-0 flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setModal('about')}
          className="min-w-0 rounded-full bg-elevated px-4 py-2 text-[11px] font-bold text-secondary transition-colors duration-200 hover:bg-hover hover:text-ink"
        >
          Tentang sambung perangkat
        </button>
        <button
          type="button"
          onClick={() => setModal('help')}
          className="min-w-0 rounded-full bg-elevated px-4 py-2 text-[11px] font-bold text-secondary transition-colors duration-200 hover:bg-hover hover:text-ink"
        >
          Bantuan
        </button>
        <button
          type="button"
          onClick={() =>
            isDesktopApp ? openSettingsModal('equalizer') : navigate('/app/settings#audio')
          }
          className="min-w-0 rounded-full bg-elevated px-4 py-2 text-[11px] font-bold text-secondary transition-colors duration-200 hover:bg-hover hover:text-ink"
        >
          Pengaturan audio
        </button>
      </div>

      {modal && (
        <div data-overlay="true" className="animate-pop-in fixed inset-0 z-[60] flex items-center justify-center bg-black/80 px-5">
          <div className="w-full max-w-sm rounded-2xl bg-panel p-6 shadow-[0_24px_60px_rgba(0,0,0,0.7)]">
            <div className="flex items-start justify-between gap-3">
              <h4 className="text-sm font-bold text-ink">
                {modal === 'about' ? 'Tentang sambung perangkat' : 'Bantuan sambung perangkat'}
              </h4>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setModal(null)}
                className="flex h-7 w-7 items-center justify-center rounded-full text-secondary transition-colors duration-200 hover:bg-ink/10 hover:text-ink"
              >
                <CloseIcon className="kinetic-icon kinetic-close h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-secondary">
              {modal === 'about'
                ? 'Ruang sambung memakai kode enam angka di memori server selama dua jam. Tidak ada lagu yang disalin ke server; ponsel langsung memutar aliran audio yang sama.'
                : 'Pastikan komputer dan ponsel berada dalam jaringan yang sama. Bila suara tidak keluar, pilih output di komputer atau tekan Mulai dengar di ponsel sekali lagi.'}
            </p>
            <button
              type="button"
              onClick={() => setModal(null)}
              className="mt-5 w-full rounded-full bg-ink px-4 py-2.5 text-xs font-bold text-canvas transition-transform duration-200 hover:bg-ink/90 hover:scale-[1.01]"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function FollowButton({ id, name }: { id: string; name: string }) {
  const following = usePlayerStore((state) => state.following)
  const toggleFollow = usePlayerStore((state) => state.toggleFollow)
  const active = following.includes(id)
  return (
    <button
      type="button"
      onClick={() => toggleFollow(id)}
      className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition-[background-color,transform] duration-200 active:scale-95 ${
        active ? 'bg-accent/15 text-accent hover:bg-accent/25' : 'bg-ink text-canvas hover:bg-ink/90'
      }`}
    >
      {active ? 'Following' : 'Follow'}
      <span className="sr-only"> {name}</span>
    </button>
  )
}

function ArtistCard({ track }: { track: Track }) {
  const [artist, setArtist] = useState<ApiArtistDetail | null>(null)
  const [publicPhoto, setPublicPhoto] = useState('')
  const [stage, setStage] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    let cancelled = false
    fetchArtist(track.channelId ?? '', track.artist, controller.signal)
      .then((value) => { if (!cancelled) setArtist(value) })
      .catch(() => { if (!cancelled) setArtist(null) })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [track.channelId, track.artist])

  const name = artist?.name || track.artist
  const id = artist?.id || track.channelId || track.artist
  const directPhoto = artist?.banner || artist?.thumbnail || ''
  const songCover = safeArtworkUrl(track.coverUrl || track.thumbnail, track.videoId)

  useEffect(() => {
    if (!artist || directPhoto) {
      setPublicPhoto('')
      return
    }
    let cancelled = false
    lookupItunesArtwork({ id: `artist:${id}`, title: '', artist: name })
      .then((url) => { if (!cancelled && url) setPublicPhoto(url) })
      .catch(() => undefined)
    return () => { cancelled = true }
  }, [artist, directPhoto, id, name])

  useEffect(() => {
    setStage(0)
  }, [directPhoto, publicPhoto, songCover])

  const candidates = [directPhoto ? safeArtworkUrl(directPhoto) : '', publicPhoto, songCover]
    .filter((value): value is string => Boolean(value))
  const image = candidates[stage] ?? ''

  return (
    <section className="w-full max-w-full min-w-0 shrink-0 overflow-hidden rounded-2xl bg-panel shadow-[0_14px_36px_rgba(0,0,0,0.3)]">
      <div className="relative h-44 overflow-hidden bg-elevated">
        {image ? (
          <img
            key={image}
            src={image}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setStage((value) => value + 1)}
            className={`block h-full w-full object-cover ${squareCropClass(image)}`}
          />
        ) : (
          <div
            aria-hidden="true"
            className="h-full w-full"
            style={{ background: 'linear-gradient(135deg, #1f3329 0%, #121212 58%, #181818 100%)' }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-panel" />
        <p className="absolute left-4 top-4 text-sm font-bold text-white">Tentang artis</p>
      </div>
      <div className="p-4 @[320px]:p-5">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <Link
              to={`/app/artist/${encodeURIComponent(id)}?name=${encodeURIComponent(name)}`}
              className="flex min-w-0 items-center gap-1.5 text-sm font-bold text-ink hover:underline"
            >
              <span className="truncate">{name}</span>
              {(artist?.verified || track.channelId) && <VerifiedIcon className="h-4 w-4 shrink-0 text-accent" />}
            </Link>
            <p className="mt-1 truncate text-xs text-secondary">{artist?.audience || 'Artis di YouTube Music'}</p>
          </div>
          <FollowButton id={id} name={name} />
        </div>
        <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-secondary">
          {artist?.bio || `Temukan lagu dan rilisan dari ${name} di soniv.`}
        </p>
      </div>
    </section>
  )
}

function LyricsCard({ track }: { track: Track }) {
  const navigate = useNavigate()
  const seek = usePlayerStore((state) => state.seek)
  const { lines, hasTiming, offset, setOffset, active, motion: lyricMotion, loading, error, reloadLyrics, containerRef, activeLineRef, autoScrollPaused, resumeAutoScroll } = useLyrics(track, true)

  if (!track) return null

  return (
    <section className="relative flex h-[320px] max-h-[44vh] w-full max-w-full min-w-0 shrink-0 flex-col overflow-hidden rounded-2xl bg-panel shadow-[0_14px_36px_rgba(0,0,0,0.3)]">
      <div className="flex min-w-0 shrink-0 flex-col gap-2 px-4 pb-2 pt-4">
        <div className="flex min-w-0 items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/60">LIRIK</p>
            <p className="mt-0.5 truncate text-[11px] text-white/70">
              {offsetSubtitle(hasTiming, offset)}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              aria-label="Lirik layar penuh"
              onClick={() => navigate('/app/lyrics/layar-penuh')}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white/70 transition-colors duration-200 hover:bg-white/10 hover:text-white"
            >
              <MaximizeIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        <LyricOffsetControl offset={offset} setOffset={setOffset} compact hasTiming={hasTiming} />
      </div>

      <div
        ref={containerRef}
        className={`soniv-scroll min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-auto ${
          hasTiming ? 'space-y-3 px-4 pb-10 pr-3 pt-4' : 'space-y-2 px-4 pb-8 pt-3'
        }`}
      >
        {loading && <p className="py-4 text-xs text-white/60">Mencari lirik…</p>}
        {!loading && (error || !lines.length) && (
          <div className="flex flex-col items-center gap-2 py-4 text-center">
            <p className="text-xs text-white/60">
              {error || 'Lirik belum tersedia untuk lagu ini.'}
            </p>
            <button
              type="button"
              onClick={reloadLyrics}
              className="rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-white/75 transition-colors duration-200 hover:bg-white/20 hover:text-white"
            >
              Coba lagi
            </button>
          </div>
        )}
        {!loading && lines.map((line, index) => {
          if (!hasTiming) {
            return (
              <p
                key={`${line.time}-${index}`}
                className="whitespace-pre-wrap break-words text-left text-[14px] font-medium leading-[1.7] text-white/80"
              >
                {line.text}
              </p>
            )
          }
          const isActive = index === active
          return (
            <button
              key={`${line.time}-${index}`}
              ref={index === active ? activeLineRef : undefined}
              data-line={index}
              type="button"
              onClick={() => seek(Math.max(0, line.time - offset))}
              className={`${lyricLineClass(lyricMotion, isActive, index < active)} block w-full min-w-0 break-words rounded-lg px-2 text-left text-[19px] font-bold leading-[1.35] tracking-[-0.02em] text-white transition-[color,opacity,transform] duration-300 ease-soft xl:text-[21px]`}
            >
              <span className="soniv-lyric-text">{line.text}</span>
            </button>
          )
        })}
        {!loading && lines.length > 0 && !hasTiming && (
          <p className="px-2 pt-2 text-[10px] text-white/50">Lirik tanpa sinkronisasi waktu</p>
        )}
      </div>

      <AnimatePresence initial={false}>
        {autoScrollPaused && (
          <motion.button
            key="return-to-lyric"
            type="button"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={resumeAutoScroll}
            className="absolute bottom-6 left-1/2 z-20 max-w-[calc(100%-2rem)] -translate-x-1/2 truncate rounded-full bg-white/12 px-3.5 py-1.5 text-xs font-medium text-white shadow-lg backdrop-blur-md transition hover:bg-white/20"
          >
            Kembali ke lirik
          </motion.button>
        )}
      </AnimatePresence>
    </section>
  )
}

function CreditsCard({ track }: { track: Track }) {
  const navigate = useNavigate()
  const quality = usePlayerStore((state) => state.quality)
  const following = usePlayerStore((state) => state.following)
  const toggleFollow = usePlayerStore((state) => state.toggleFollow)
  const details = qualityDetails(quality)
  const id = track.channelId || track.artist
  const active = following.includes(id)

  return (
    <section className="w-full max-w-full min-w-0 shrink-0 overflow-hidden rounded-2xl bg-panel p-4 shadow-[0_14px_36px_rgba(0,0,0,0.3)] @[320px]:p-5">
      <div className="flex items-center justify-between gap-2">
        <h4 className="min-w-0 truncate text-sm font-bold text-ink">Credits</h4>
        <button
          type="button"
          onClick={() => navigate(`/app/artist/${encodeURIComponent(id)}?name=${encodeURIComponent(track.artist)}`)}
          className="shrink-0 text-[11px] font-bold text-secondary hover:text-ink hover:underline"
        >
          Show all
        </button>
      </div>
      <div className="mt-3 flex min-w-0 items-center gap-3">
        <Cover src={track.coverUrl || track.thumbnail} videoId={track.videoId} alt="" className="h-10 w-10 shrink-0 rounded-full" logoClassName="h-5 w-5" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-bold text-ink">{track.artist}</p>
          <p className="truncate text-[11px] text-secondary">Artis utama</p>
        </div>
        <button
          type="button"
          onClick={() => toggleFollow(id)}
          className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors duration-200 ${
            active ? 'bg-accent/15 text-accent hover:bg-accent/25' : 'bg-ink text-canvas hover:bg-ink/90'
          }`}
        >
          {active ? 'Following' : 'Follow'}
        </button>
      </div>
      <div className="mt-4 space-y-1.5 text-[11px]">
        <p className="flex min-w-0 justify-between gap-3">
          <span className="shrink-0 text-secondary">Sumber audio</span>
          <span className="min-w-0 truncate font-semibold text-ink">YouTube Music</span>
        </p>
        <p className="flex min-w-0 justify-between gap-3">
          <span className="shrink-0 text-secondary">Kualitas aktif</span>
          <span className="min-w-0 truncate font-semibold text-ink">{details.label} • {details.kbps}</span>
        </p>
        {track.album && (
          <p className="flex min-w-0 justify-between gap-3">
            <span className="shrink-0 text-secondary">Rilisan</span>
            <span className="min-w-0 truncate font-semibold text-ink">{track.album}</span>
          </p>
        )}
      </div>
    </section>
  )
}

function NextQueueCard() {
  const queue = usePlayerStore((state) => state.queue)
  const index = usePlayerStore((state) => state.index)
  const playQueue = usePlayerStore((state) => state.playQueue)
  const setPanel = usePlayerStore((state) => state.setPanel)
  const next = queue[index + 1] ?? null

  return (
    <section className="w-full max-w-full min-w-0 shrink-0 overflow-hidden rounded-2xl bg-panel p-4 shadow-[0_14px_36px_rgba(0,0,0,0.3)] @[320px]:p-5">
      <div className="flex items-center justify-between gap-2">
        <h4 className="min-w-0 truncate text-sm font-bold text-ink">Next in queue</h4>
        <button
          type="button"
          onClick={() => setPanel('queue')}
          className="shrink-0 text-[11px] font-bold text-secondary hover:text-ink hover:underline"
        >
          Open queue
        </button>
      </div>
      {next ? (
        <button
          type="button"
          onClick={() => playQueue(queue, index + 1)}
          className="mt-3 flex w-full min-w-0 items-center gap-3 rounded-lg p-1.5 text-left transition-colors duration-200 hover:bg-white/[0.07]"
        >
          <Cover src={next.coverUrl || next.thumbnail} videoId={next.videoId} alt="" className="h-12 w-12 shrink-0 rounded-md" logoClassName="h-5 w-5" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-bold text-ink">{next.title}</span>
            <span className="block truncate text-[11px] text-secondary">{next.artist}</span>
          </span>
          <span className="shrink-0 text-[11px] tabular-nums text-secondary">{formatTime(next.duration)}</span>
        </button>
      ) : (
        <p className="mt-3 text-xs text-secondary">Antrean berikutnya kosong.</p>
      )}
    </section>
  )
}

function NowPlayingView({ track }: { track: Track | null }) {
  const liked = usePlayerStore((state) => state.liked)
  const toggleLike = usePlayerStore((state) => state.toggleLike)
  const isLiked = track ? liked.some((item) => item.id === track.id) : false

  if (!track) {
    return (
      <div className="flex min-h-64 items-center justify-center px-6 text-center">
        <p className="text-sm leading-relaxed text-secondary">Putar sebuah lagu untuk melihat detailnya.</p>
      </div>
    )
  }

  return (
    <div className="soniv-scroll flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-y-auto overflow-x-hidden px-4 pb-6 pt-2">
      <section className="w-full max-w-full shrink-0 overflow-hidden rounded-2xl bg-panel p-4 shadow-[0_14px_36px_rgba(0,0,0,0.3)]">
        <div className="flex min-w-0 flex-col items-center">
          <div className="relative mx-auto w-full max-w-[280px] min-w-0">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[12%] rounded-full opacity-60 blur-3xl"
              style={{ background: 'radial-gradient(circle at 50% 45%, var(--soniv-glow-1), transparent 70%)' }}
            />
            <div className="relative aspect-square w-full max-w-full overflow-hidden rounded-xl bg-elevated shadow-[0_20px_50px_rgba(0,0,0,0.45)]">
              <Cover
                src={track.coverUrl || track.thumbnail}
                videoId={track.videoId}
                alt=""
                className="h-full w-full"
                logoClassName="h-14 w-14"
              />
              <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/85 to-transparent" />
            </div>
          </div>

          <AudioVisualizer className="mt-3 w-full min-w-0 max-w-full overflow-hidden px-0" />

          <div className="mt-3 flex w-full min-w-0 shrink-0 items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-xl font-bold leading-tight text-ink">{track.title}</h3>
              <Link
                to={`/app/artist/${encodeURIComponent(track.channelId || track.artist)}?name=${encodeURIComponent(track.artist)}`}
                className="mt-1 block max-w-full truncate text-sm text-secondary hover:text-ink hover:underline"
              >
                {track.artist}
              </Link>
              {(track.localId || track.lossless || track.hiRes) && (
                <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-1.5">
                  {track.localId && (
                    <span className="max-w-full truncate rounded-full bg-accent/15 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.08em] text-accent">Lokal</span>
                  )}
                  {track.hiRes && (
                    <span className="max-w-full truncate rounded-full bg-white/10 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.08em] text-secondary">Hi-Res</span>
                  )}
                  {track.lossless && (
                    <span className="max-w-full truncate rounded-full bg-white/10 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.08em] text-secondary">Lossless</span>
                  )}
                  {track.format && (
                    <span className="max-w-full truncate rounded-full bg-white/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] text-secondary">
                      {track.format}
                      {track.bitDepth ? ` • ${track.bitDepth}-bit` : ''}
                    </span>
                  )}
                </div>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-0.5">
              <TrackMenu track={track} />
              <IconAction label={isLiked ? 'Hapus dari Disukai' : 'Tambah ke Disukai'} onClick={() => toggleLike(track)} active={isLiked}>
                {isLiked ? <CheckIcon className="h-[18px] w-[18px]" /> : <PlusIcon className="h-[18px] w-[18px]" />}
              </IconAction>
            </div>
          </div>
        </div>
      </section>

      <LyricsCard track={track} />
      <ArtistCard track={track} />
      <CreditsCard track={track} />
      <NextQueueCard />
    </div>
  )
}

const QUEUE_ROW_HEIGHT = 64

type DropHint = { position: number; after: boolean }

function QueueView() {
  const queue = usePlayerStore((state) => state.queue)
  const index = usePlayerStore((state) => state.index)
  const isPlaying = usePlayerStore((state) => state.isPlaying)
  const playQueue = usePlayerStore((state) => state.playQueue)
  const removeFromQueue = usePlayerStore((state) => state.removeFromQueue)
  const reorderQueue = usePlayerStore((state) => state.reorderQueue)
  const [dragged, setDragged] = useState<number | null>(null)
  const [dropHint, setDropHint] = useState<DropHint | null>(null)
  const current = queue[index] ?? null
  const upcoming = useMemo(
    () => queue.map((track, position) => ({ track, position })).filter((item) => item.position !== index),
    [queue, index],
  )
  const { anchorRef, range } = useVirtualRows(upcoming.length, QUEUE_ROW_HEIGHT)

  const commitDrop = (hint: DropHint) => {
    if (dragged === null) return
    const from = dragged
    // Posisi sasaran dihitung setelah baris seret diangkat dari antrean.
    let to = hint.position - (from < hint.position ? 1 : 0)
    if (hint.after) to += 1
    reorderQueue(from, Math.max(0, Math.min(queue.length - 1, to)))
    setDragged(null)
    setDropHint(null)
  }

  if (!current) {
    return (
      <div className="flex min-h-64 items-center justify-center px-6 text-center">
        <p className="text-sm leading-relaxed text-secondary">Antrean kosong. Putar lagu atau tambahkan dari koleksi.</p>
      </div>
    )
  }

  return (
    <div className="min-w-0 max-w-full overflow-x-hidden px-4 pb-8">
      <p className="pb-2 pt-4 text-[11px] font-bold uppercase tracking-[0.16em] text-muted">Sedang Diputar</p>
      <div className="flex min-w-0 items-center gap-3 rounded-lg bg-panel p-2">
        <Cover src={current.coverUrl || current.thumbnail} videoId={current.videoId} alt="" className="h-11 w-11 shrink-0 rounded-md" logoClassName="h-5 w-5" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-accent">{current.title}</p>
          <p className="truncate text-xs text-secondary">{current.artist}</p>
        </div>
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-canvas">
          {isPlaying ? (
            <span className="flex gap-0.5">
              <i className="h-2.5 w-0.5 rounded bg-canvas" />
              <i className="h-2.5 w-0.5 rounded bg-canvas" />
            </span>
          ) : <PlayIcon className="h-3 w-3" />}
        </span>
      </div>

      <p className="pb-2 pt-5 text-[11px] font-bold uppercase tracking-[0.16em] text-muted">Berikutnya di Antrean</p>
      {upcoming.length ? (
        <div ref={anchorRef} className="relative w-full max-w-full min-w-0" style={{ height: upcoming.length * QUEUE_ROW_HEIGHT }}>
          {upcoming.slice(range.start, Math.min(range.end, upcoming.length)).map(({ track, position }, offset) => (
            <div
              key={`${track.id}-${position}`}
              draggable
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = 'move'
                event.dataTransfer.setData('text/plain', track.title)
                setDragged(position)
              }}
              onDragOver={(event) => {
                event.preventDefault()
                event.dataTransfer.dropEffect = 'move'
                const rect = event.currentTarget.getBoundingClientRect()
                const after = event.clientY > rect.top + rect.height / 2
                setDropHint((previous) => (
                  previous?.position === position && previous.after === after ? previous : { position, after }
                ))
              }}
              onDragLeave={(event) => {
                if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
                setDropHint((previous) => (previous?.position === position ? null : previous))
              }}
              onDrop={(event) => {
                event.preventDefault()
                commitDrop(dropHint ?? { position, after: false })
              }}
              onDragEnd={() => { setDragged(null); setDropHint(null) }}
              className={`absolute left-0 right-0 flex w-full min-w-0 cursor-grab items-center gap-2 rounded-lg p-2 transition-[background-color,opacity] duration-200 hover:bg-white/[0.07] active:cursor-grabbing ${
                dragged === position ? 'opacity-50' : ''
              }`}
              style={{ height: QUEUE_ROW_HEIGHT, transform: `translateY(${(range.start + offset) * QUEUE_ROW_HEIGHT}px)` }}
            >
              {dropHint?.position === position && (
                <span
                  key={dropHint.after ? 'after' : 'before'}
                  className={`animate-pop-in pointer-events-none absolute left-2 right-2 z-10 h-[2px] bg-[#25F16B] shadow-[0_0_10px_rgba(37,241,107,0.45)] ${
                    dropHint.after ? 'bottom-0.5' : 'top-0.5'
                  }`}
                />
              )}
              <GripIcon className="h-4 w-4 shrink-0 text-muted" />
              <button type="button" onClick={() => playQueue(queue, position)} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
                <Cover src={track.coverUrl || track.thumbnail} videoId={track.videoId} alt="" className="h-9 w-9 shrink-0 rounded-md" logoClassName="h-4 w-4" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-ink">{track.title}</span>
                  <span className="block truncate text-[11px] text-secondary">{track.artist}</span>
                </span>
              </button>
              <IconAction label="Hapus dari antrean" onClick={() => removeFromQueue(position)}>
                <TrashIcon className="h-4 w-4" />
              </IconAction>
            </div>
          ))}
        </div>
      ) : (
        <p className="px-2 py-4 text-xs text-secondary">Antrean berikutnya kosong.</p>
      )}
    </div>
  )
}

function contextLabel(pathname: string): string {
  if (pathname === '/app') return 'Beranda'
  if (pathname.startsWith('/app/search')) return 'Pencarian'
  if (pathname.startsWith('/app/liked')) return 'Lagu Disukai'
  if (pathname.startsWith('/app/playlist')) return 'Playlist Kamu'
  if (pathname.startsWith('/app/artist')) return 'Artis'
  if (pathname.startsWith('/app/lyrics')) return 'Lirik'
  return 'soniv'
}

export default function RightPanel({ overlay = false, width = 300 }: { overlay?: boolean; width?: number }) {
  const mode = usePlayerStore((state) => state.panelMode)
  const setPanel = usePlayerStore((state) => state.setPanel)
  const closePanel = usePlayerStore((state) => state.closePanel)
  const track = usePlayerStore(selectCurrentTrack)
  const navigate = useNavigate()
  const location = useLocation()
  const [moreOpen, setMoreOpen] = useState(false)
  const moreTriggerRef = useRef<HTMLButtonElement>(null)
  const themeStyle = useArtworkTheme(track)

  return (
    <aside
      style={{ ...themeStyle, ...(overlay ? {} : { width }) }}
      className={`@container relative flex h-full min-h-0 min-w-0 max-w-full shrink-0 flex-col overflow-x-hidden overflow-y-hidden rounded-lg bg-canvas [container-type:inline-size] ${overlay ? 'w-[min(92vw,360px)]' : 'w-full'}`}
    >
      <MeshBackdrop className="opacity-20" />
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <header className="z-20 flex h-16 shrink-0 items-center justify-between gap-2 bg-canvas/95 px-4 backdrop-blur-md">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <motion.button
              type="button"
              aria-label="Ciutkan panel"
              onClick={closePanel}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-secondary transition-colors duration-200 hover:bg-white/[0.08] hover:text-ink"
              {...controlTap}
            >
              <ChevronLeftIcon className="h-4 w-4" />
            </motion.button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
                {mode === 'connect' ? 'Sambung Perangkat' : mode === 'queue' ? 'Antrean' : 'Sedang Diputar'}
              </p>
              <p className="truncate text-xs font-semibold text-ink">{contextLabel(location.pathname)}</p>
            </div>
          </div>
          <div className="relative flex shrink-0 items-center gap-0.5">
            <motion.button
              ref={moreTriggerRef}
              type="button"
              aria-label="Opsi panel"
              aria-haspopup="menu"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen((value) => !value)}
              className="flex h-8 w-8 items-center justify-center rounded-full text-secondary transition-colors duration-200 hover:bg-white/[0.08] hover:text-ink"
              {...controlTap}
            >
              <MoreIcon className="kinetic-icon kinetic-more h-4 w-4" />
            </motion.button>
            <motion.button
              type="button"
              aria-label="Tutup panel"
              onClick={closePanel}
              className="flex h-8 w-8 items-center justify-center rounded-full text-secondary transition-colors duration-200 hover:bg-white/[0.08] hover:text-ink"
              {...controlTap}
            >
              <CloseIcon className="kinetic-icon kinetic-close h-4 w-4" />
            </motion.button>
            <PortalMenu
              open={moreOpen}
              anchorRef={moreTriggerRef}
              onClose={() => setMoreOpen(false)}
              label="Opsi panel"
              width={208}
              align="end"
            >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => { setPanel('queue'); setMoreOpen(false) }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-secondary transition-colors duration-200 hover:bg-ink/10 hover:text-ink"
                >
                  <QueueIcon className="h-4 w-4" /> Buka antrean penuh
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => { navigate('/app/lyrics/layar-penuh'); setMoreOpen(false) }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-secondary transition-colors duration-200 hover:bg-ink/10 hover:text-ink"
                >
                  <MicIcon className="h-4 w-4" /> Lirik layar penuh
                </button>
            </PortalMenu>
          </div>
        </header>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={mode}
            variants={panelViewVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className={mode === 'info'
              ? 'flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden'
              : 'soniv-scroll min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain'}
          >
            {mode === 'info' && <NowPlayingView track={track} />}
            {mode === 'queue' && <QueueView />}
            {mode === 'connect' && <ConnectView />}
          </motion.div>
        </AnimatePresence>
      </div>
    </aside>
  )
}
