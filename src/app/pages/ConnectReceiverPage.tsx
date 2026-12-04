import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { ConnectOutputTarget, ConnectSession } from '../../../shared/types'
import SonivLogo from '../../components/SonivLogo'
import { apiUrl, fetchConnectSession, sendConnectCommand, setLanToken, updateConnectSession } from '../lib/api'
import { formatTime } from '../lib/format'
import {
  CheckIcon,
  ConnectDeviceIcon,
  MoonIcon,
  NextIcon,
  PauseIcon,
  PhoneSpeakerIcon,
  PlayIcon,
  PrevIcon,
} from '../components/AppIcons'
import { Cover } from '../components/Media'

const POLL_MS = 1500
const RESYNC_SECONDS = 2.5
const TOKEN_STORAGE_KEY = 'dengerin-lan-token'

function readStoredToken(): string {
  try {
    return window.sessionStorage.getItem(TOKEN_STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

export default function ConnectReceiverPage() {
  const [params, setParams] = useSearchParams()
  const queryCode = params.get('code')?.trim() ?? ''
  const queryToken = params.get('token')?.trim() ?? ''
  const activeToken = queryToken || readStoredToken()
  const [code, setCode] = useState(/^\d{6}$/.test(queryCode) ? queryCode : '')
  const [draft, setDraft] = useState(queryCode.slice(0, 6).replace(/\D/g, ''))
  const [session, setSession] = useState<ConnectSession | null>(null)
  const [connected, setConnected] = useState(false)
  const [error, setError] = useState('')
  const [unlocked, setUnlocked] = useState(false)
  const [localTime, setLocalTime] = useState(0)
  const audioRef = useRef<HTMLAudioElement>(null)
  const registeredRef = useRef(false)

  useEffect(() => {
    const next = /^\d{6}$/.test(queryCode) ? queryCode : ''
    setCode(next)
    setDraft(queryCode.slice(0, 6).replace(/\D/g, ''))
    registeredRef.current = false
  }, [queryCode])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  useEffect(() => {
    if (!queryToken) return
    try {
      window.sessionStorage.setItem(TOKEN_STORAGE_KEY, queryToken)
    } catch {
      // Penyimpanan sesi bisa ditolak; token tetap dipakai dari URL.
    }
  }, [queryToken])

  useEffect(() => {
    setLanToken(activeToken)
  }, [activeToken])

  useEffect(() => {
    if (!/^\d{6}$/.test(code)) return
    let cancelled = false
    let inFlight = false

    const poll = async () => {
      if (cancelled || inFlight) return
      inFlight = true
      try {
        const response = await fetchConnectSession(code)
        if (cancelled) return
        setSession(response.session)
        setConnected(Boolean(response.session))
        setError('')
        if (response.session && !registeredRef.current) {
          registeredRef.current = true
          void updateConnectSession({ code, receiverName: 'Ponsel ini' }).catch(() => {})
        }
      } catch (cause) {
        if (cancelled) return
        setConnected(false)
        setError(cause instanceof Error ? cause.message : 'Ruang sambung belum tersedia.')
      } finally {
        inFlight = false
      }
    }

    void poll()
    const timer = window.setInterval(() => { void poll() }, POLL_MS)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [code])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio || !session?.track?.videoId) return

    const phoneOutput = session.outputTarget === 'phone'
    const src = apiUrl(`/api/stream?id=${encodeURIComponent(session.track.videoId)}`)
    if (audio.dataset.videoId !== session.track.videoId) {
      audio.dataset.videoId = session.track.videoId
      audio.src = src
      audio.load()
    }

    const target = Math.max(0, session.positionSec)
    if (Math.abs(audio.currentTime - target) > RESYNC_SECONDS) {
      try {
        audio.currentTime = target
      } catch {
        // Metadata belum siap; sinkronisasi berikutnya mencoba lagi.
      }
    }

    audio.muted = !phoneOutput || !unlocked
    if (phoneOutput && unlocked && session.isPlaying) {
      void audio.play().catch(() => {
        setError('Tekan Mulai dengar untuk mengizinkan audio di ponsel.')
      })
    } else {
      audio.pause()
    }
  }, [session?.track?.videoId, session?.positionSec, session?.isPlaying, session?.outputTarget, unlocked])

  const connect = () => {
    const value = draft.replace(/\D/g, '').slice(0, 6)
    if (!/^\d{6}$/.test(value)) {
      setError('Masukkan kode enam angka dari komputer.')
      return
    }
    setError('')
    setSession(null)
    registeredRef.current = false
    setParams(activeToken ? { code: value, token: activeToken } : { code: value })
    setCode(value)
  }

  const disconnect = () => {
    setCode('')
    setSession(null)
    setConnected(false)
    setUnlocked(false)
    setParams({})
  }

  const command = (type: 'play' | 'pause' | 'next' | 'prev' | 'seek', value?: number) => {
    if (!/^\d{6}$/.test(code)) return
    void sendConnectCommand(code, type, value, 'Ponsel ini').catch(() => {
      setError('Perintah belum terkirim. Periksa jaringan dan coba lagi.')
    })
  }

  const togglePlayback = () => {
    const audio = audioRef.current
    if (!unlocked) {
      setUnlocked(true)
      command('play')
      return
    }
    if (session?.isPlaying) {
      command('pause')
      audio?.pause()
    } else {
      command('play')
      if (session?.outputTarget === 'phone') void audio?.play().catch(() => {})
    }
  }

  const changeOutput = (target: ConnectOutputTarget) => {
    if (!/^\d{6}$/.test(code)) return
    void updateConnectSession({ code, outputTarget: target, receiverName: 'Ponsel ini' }).catch(() => {
      setError('Output belum berubah. Coba lagi.')
    })
  }

  const track = session?.track
  const activeDuration = audioRef.current?.duration || track?.duration || 0
  const shownTime = session?.outputTarget === 'phone' ? localTime : session?.positionSec ?? 0
  const progress = activeDuration > 0 ? Math.max(0, Math.min(100, (shownTime / activeDuration) * 100)) : 0

  return (
    <div className="min-h-dvh bg-canvas px-5 pb-12 pt-8 text-ink">
      <audio
        ref={audioRef}
        preload="auto"
        playsInline
        onTimeUpdate={(event) => setLocalTime(event.currentTarget.currentTime)}
        onLoadedMetadata={(event) => setLocalTime(event.currentTarget.currentTime)}
      />
      <div className="mx-auto w-full max-w-md">
        <header className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-canvas text-accent">
            <SonivLogo size={26} />
          </span>
          <div className="min-w-0">
            <p className="soniv-text-eyebrow text-muted">soniv Connect</p>
            <h1 className="text-xl font-extrabold tracking-[-0.03em]">Dengar dari ponsel</h1>
          </div>
        </header>

        {!code && (
          <section className="mt-8 rounded-3xl bg-canvas p-6">
            <p className="soniv-text-body text-secondary">
              Masukkan kode enam angka yang tampil di panel Sambung Perangkat pada komputer.
            </p>
            <label className="mt-5 block">
              <span className="soniv-text-eyebrow text-muted">Kode sambung</span>
              <input
                value={draft}
                onChange={(event) => setDraft(event.target.value.replace(/\D/g, '').slice(0, 6))}
                onKeyDown={(event) => { if (event.key === 'Enter') connect() }}
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder="000000"
                aria-label="Kode sambung enam angka"
                className="mt-2 h-14 w-full rounded-2xl bg-[#222222] px-5 text-center text-2xl font-extrabold tracking-[0.24em] text-ink placeholder:text-[#727272] focus:outline-none"
              />
            </label>
            <button
              type="button"
              onClick={connect}
              className="mt-4 w-full rounded-full bg-accent px-5 py-3.5 text-sm font-bold text-black transition-transform duration-200 hover:scale-[1.01] active:scale-95"
            >
              Hubungkan
            </button>
            {error && <p className="mt-4 text-xs leading-relaxed text-secondary">{error}</p>}
          </section>
        )}

        {code && (
          <>
            <section className="mt-8 rounded-3xl bg-canvas p-6">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${connected ? 'bg-accent' : 'bg-[#727272]'}`} />
                    <p className="text-xs font-bold text-ink">
                      {connected ? `Terhubung ke ${session?.hostName || 'komputer'}` : 'Mencari ruang sambung'}
                    </p>
                  </div>
                  <p className="mt-1 text-[11px] text-secondary">Kode {code.slice(0, 3)} {code.slice(3)}</p>
                </div>
                <button
                  type="button"
                  onClick={disconnect}
                  className="shrink-0 rounded-full bg-[#222222] px-3 py-2 text-[11px] font-bold text-secondary transition-colors duration-200 hover:bg-[#2A2A2A] hover:text-ink"
                >
                  Putuskan
                </button>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => changeOutput('host')}
                  className={`flex flex-col items-start gap-2 rounded-2xl p-4 text-left transition-colors duration-200 ${
                    session?.outputTarget === 'host' ? 'bg-accent/15' : 'bg-[#222222]'
                  }`}
                >
                  <ConnectDeviceIcon className={`h-5 w-5 ${session?.outputTarget === 'host' ? 'text-accent' : 'text-secondary'}`} />
                  <span className="text-xs font-bold text-ink">Suara di komputer</span>
                  <span className="text-[11px] leading-relaxed text-secondary">Ponsel jadi remot.</span>
                </button>
                <button
                  type="button"
                  onClick={() => changeOutput('phone')}
                  className={`flex flex-col items-start gap-2 rounded-2xl p-4 text-left transition-colors duration-200 ${
                    session?.outputTarget === 'phone' ? 'bg-accent/15' : 'bg-[#222222]'
                  }`}
                >
                  <PhoneSpeakerIcon className={`h-5 w-5 ${session?.outputTarget === 'phone' ? 'text-accent' : 'text-secondary'}`} />
                  <span className="text-xs font-bold text-ink">Suara di ponsel</span>
                  <span className="text-[11px] leading-relaxed text-secondary">Speaker ponsel aktif.</span>
                </button>
              </div>
            </section>

            <section className="mt-3 rounded-3xl bg-canvas p-6">
              {track ? (
                <>
                  <div className="flex items-center gap-4">
                    <Cover
                      src={track.coverUrl}
                      videoId={track.videoId}
                      alt=""
                      className="h-20 w-20 shrink-0 rounded-2xl"
                      logoClassName="h-8 w-8"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-base font-extrabold">{track.title}</p>
                      <p className="mt-1 truncate text-xs text-secondary">{track.artist}</p>
                      <p className="mt-2 text-[11px] text-secondary">
                        {session?.outputTarget === 'phone' ? 'Memutar lewat ponsel' : 'Suara tetap di komputer'}
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 flex items-center gap-3">
                    <span className="w-9 text-right text-[11px] tabular-nums text-secondary">{formatTime(shownTime)}</span>
                    <div
                      role="slider"
                      tabIndex={0}
                      aria-label="Posisi lagu"
                      aria-valuemin={0}
                      aria-valuemax={Math.round(activeDuration)}
                      aria-valuenow={Math.round(shownTime)}
                      onPointerDown={(event) => {
                        const rect = event.currentTarget.getBoundingClientRect()
                        const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width))
                        const value = ratio * activeDuration
                        setLocalTime(value)
                        command('seek', value)
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'ArrowLeft') command('seek', Math.max(0, shownTime - 5))
                        if (event.key === 'ArrowRight') command('seek', Math.min(activeDuration, shownTime + 5))
                      }}
                      className="relative h-4 flex-1 cursor-pointer touch-none"
                    >
                      <div className="absolute left-0 right-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white/15">
                        <div className="absolute inset-y-0 left-0 rounded-full bg-[#25F16B]" style={{ width: `${progress}%` }} />
                      </div>
                    </div>
                    <span className="w-9 text-[11px] tabular-nums text-secondary">{formatTime(activeDuration)}</span>
                  </div>

                  <div className="mt-6 flex items-center justify-center gap-7">
                    <button
                      type="button"
                      aria-label="Lagu sebelumnya"
                      onClick={() => command('prev')}
                      className="flex h-11 w-11 items-center justify-center rounded-full text-secondary transition-colors duration-200 hover:bg-white/10 hover:text-ink"
                    >
                      <PrevIcon className="kinetic-icon kinetic-skip-back h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      aria-label={session.isPlaying ? 'Jeda' : 'Putar'}
                      onClick={togglePlayback}
                      className="flex h-16 w-16 items-center justify-center rounded-full bg-accent text-black transition-transform duration-200 hover:scale-105 active:scale-95"
                    >
                      {session.isPlaying ? <PauseIcon className="h-6 w-6" /> : <PlayIcon className="h-6 w-6 translate-x-[1px]" />}
                    </button>
                    <button
                      type="button"
                      aria-label="Lagu berikutnya"
                      onClick={() => command('next')}
                      className="flex h-11 w-11 items-center justify-center rounded-full text-secondary transition-colors duration-200 hover:bg-white/10 hover:text-ink"
                    >
                      <NextIcon className="kinetic-icon kinetic-skip-forward h-5 w-5" />
                    </button>
                  </div>

                  {!unlocked && (
                    <button
                      type="button"
                      onClick={() => { setUnlocked(true); command('play') }}
                      className="mt-6 w-full rounded-full bg-white px-5 py-3.5 text-sm font-bold text-black transition-transform duration-200 hover:scale-[1.01]"
                    >
                      Mulai dengar
                    </button>
                  )}
                </>
              ) : (
                <div className="flex min-h-48 flex-col items-center justify-center text-center">
                  <MoonIcon className="h-7 w-7 text-secondary" />
                  <p className="mt-4 text-xs leading-relaxed text-secondary">
                    {connected ? 'Menunggu lagu dari komputer…' : 'Buka halaman ini dari panel Sambung Perangkat.'}
                  </p>
                </div>
              )}
            </section>

            {session?.outputTarget === 'phone' && unlocked && (
              <p className="mt-4 flex items-center justify-center gap-2 text-[11px] font-semibold text-accent">
                <CheckIcon className="h-3.5 w-3.5" /> Speaker ponsel siap diputar
              </p>
            )}
            {error && <p className="mt-4 text-center text-xs leading-relaxed text-secondary">{error}</p>}
          </>
        )}

        <p className="mt-8 text-center text-[11px] leading-relaxed text-[#727272]">
          Sesi berhenti otomatis setelah dua jam tanpa pembaruan dari komputer.
        </p>
      </div>
      <span className="sr-only" style={{ '--soniv-fill': `${progress}%` } as CSSProperties} />
    </div>
  )
}
