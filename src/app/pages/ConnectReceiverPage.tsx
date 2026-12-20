import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type {
  ApiTrack,
  ConnectOutputTarget,
  ConnectRepeatMode,
  ConnectSession,
  ConnectSessionTrack,
  HomeSection,
  SearchResponse,
} from '../../../shared/types'
import {
  apiUrl,
  fetchConnectSession,
  fetchHome,
  importSpotifyPlaylist,
  pairConnectDevice,
  searchMusic,
  sendConnectCommand,
  setLanToken,
  updateConnectSession,
} from '../lib/api'
import { CANONICAL_CONNECT_ORIGIN, CONNECT_PATH, isPrivateLanHost } from '../lib/connectAddress'
import { fetchLyrics, type LyricLine } from '../lib/lyrics'
import { formatTime } from '../lib/format'
import { DESKTOP_RELEASES_PAGE_URL } from '../../config/desktopRelease'
import SonivLogo from '../../components/SonivLogo'
import { Cover } from '../components/Media'
import {
  CheckIcon,
  CloseIcon,
  ConnectDeviceIcon,
  DownloadIcon,
  HomeIcon,
  LyricsIcon,
  MoonIcon,
  NextIcon,
  PauseIcon,
  PhoneSpeakerIcon,
  PlayIcon,
  PrevIcon,
  RepeatIcon,
  RepeatOneIcon,
  SearchIcon,
  ShuffleIcon,
  SpinnerIcon,
  VolumeLevelIcon,
} from '../components/AppIcons'

const POLL_MS = 900
const PAIR_POLL_MS = 1500
const RESYNC_SECONDS = 2.5
const DEVICE_ID_STORAGE_KEY = 'soniv-connect-device-id'
const DEVICE_TOKEN_STORAGE_KEY = 'soniv-connect-device-token'
const DEVICE_PAIR_STORAGE_KEY = 'soniv-connect-pair-token'
const DEVICE_CODE_STORAGE_KEY = 'soniv-connect-device-code'
const TABS = [
  { id: 'play', label: 'Putar', icon: ConnectDeviceIcon },
  { id: 'lyrics', label: 'Lirik', icon: LyricsIcon },
  { id: 'search', label: 'Cari', icon: SearchIcon },
  { id: 'home', label: 'Beranda', icon: HomeIcon },
  { id: 'playlists', label: 'Playlist', icon: PlayIcon },
] as const

type TabId = (typeof TABS)[number]['id']
type PairStatus = 'idle' | 'pending' | 'approved' | 'denied'

function isHexToken(value: string): boolean {
  return /^[a-f0-9]{32,128}$/i.test(value.trim())
}

function readStored(key: string): string {
  try {
    return window.localStorage.getItem(key) ?? ''
  } catch {
    return ''
  }
}

function storeValue(key: string, value: string, valid: (input: string) => boolean): void {
  try {
    if (valid(value)) window.localStorage.setItem(key, value)
    else window.localStorage.removeItem(key)
  } catch {
    // Penyimpanan bisa ditolak; nilai tetap dipakai dari state.
  }
}

function readStoredDeviceToken(): string {
  const value = readStored(DEVICE_TOKEN_STORAGE_KEY)
  return isHexToken(value) ? value : ''
}

function readStoredPairToken(): string {
  try {
    const value = window.sessionStorage.getItem(DEVICE_PAIR_STORAGE_KEY) ?? ''
    return isHexToken(value) ? value : ''
  } catch {
    return ''
  }
}

function storePairToken(value: string): void {
  try {
    if (isHexToken(value)) window.sessionStorage.setItem(DEVICE_PAIR_STORAGE_KEY, value)
    else window.sessionStorage.removeItem(DEVICE_PAIR_STORAGE_KEY)
  } catch {
    // Token tetap dipakai dari state.
  }
}

function readStoredCode(): string {
  const value = readStored(DEVICE_CODE_STORAGE_KEY)
  return /^\d{6}$/.test(value) ? value : ''
}

function storeCode(value: string): void {
  storeValue(DEVICE_CODE_STORAGE_KEY, value, (input) => /^\d{6}$/.test(input))
}

/** ID perangkat stabil agar izin desktop tidak diminta ulang untuk ponsel yang sama. */
function ensureDeviceId(): string {
  const existing = readStored(DEVICE_ID_STORAGE_KEY)
  if (/^[a-zA-Z0-9_-]{8,80}$/.test(existing)) return existing
  const created = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  storeValue(DEVICE_ID_STORAGE_KEY, created, (input) => /^[a-zA-Z0-9_-]{8,80}$/.test(input))
  return created
}

/** Nama perangkat yang ditampilkan di kartu izin desktop. */
function detectDeviceNameFallback(): string {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent
  if (/Android/i.test(ua)) {
    const match = ua.match(/Android[^;]*;\s*([^;)]+?)(?:\s+Build|\)|;)/i)
    const model = match?.[1]?.trim() ?? ''
    if (model && model.toLowerCase() !== 'k' && !/^android/i.test(model)) return model.slice(0, 40)
    return 'Ponsel Android'
  }
  if (/iPhone/i.test(ua)) return 'iPhone'
  if (/iPad/i.test(ua)) return 'iPad'
  return 'Ponsel'
}

async function detectDeviceName(): Promise<string> {
  if (typeof navigator === 'undefined') return 'Ponsel'
  try {
    const nav = navigator as Navigator & {
      userAgentData?: {
        getHighEntropyValues?: (hints: string[]) => Promise<{ model?: string; platform?: string }>
      }
    }
    const values = await nav.userAgentData?.getHighEntropyValues?.(['model', 'platform'])
    const model = values?.model?.trim() ?? ''
    const platform = values?.platform?.trim() ?? ''
    if (model && model.toLowerCase() !== 'k') return model.slice(0, 40)
    if (platform === 'Android' || platform === 'iOS') return detectDeviceNameFallback()
  } catch {
    // Fallback ke User-Agent.
  }
  return detectDeviceNameFallback()
}

function toApiTrack(track: ConnectSessionTrack): ApiTrack {
  return {
    id: track.id || track.videoId,
    title: track.title,
    artist: track.artist,
    artists: [track.artist],
    duration: track.duration,
    thumbnail: track.coverUrl,
    coverUrl: track.coverUrl,
    videoId: track.videoId || undefined,
  }
}

function toSessionTrack(track: ApiTrack): ConnectSessionTrack {
  return {
    id: track.videoId || track.id,
    videoId: track.videoId || '',
    title: track.title,
    artist: track.artist,
    coverUrl: track.coverUrl || track.thumbnail || '',
    duration: track.duration,
  }
}

function activeLyricIndex(lines: LyricLine[], time: number): number {
  let found = -1
  for (let index = 0; index < lines.length; index += 1) {
    if (lines[index].time > time) break
    found = index
  }
  return found
}

export default function ConnectReceiverPage() {
  const [params, setParams] = useSearchParams()
  const queryCode = params.get('code')?.trim() ?? ''
  const queryToken = params.get('token')?.trim() ?? ''
  const onLanHost = typeof window !== 'undefined' && isPrivateLanHost(window.location.hostname)

  const [code, setCode] = useState(/^\d{6}$/.test(queryCode) ? queryCode : readStoredCode())
  const [deviceId] = useState(ensureDeviceId)
  const [deviceName, setDeviceName] = useState(detectDeviceNameFallback)
  const [token, setToken] = useState(() => {
    if (isHexToken(queryToken)) return queryToken
    return readStoredDeviceToken() || readStoredPairToken()
  })
  const [pairStatus, setPairStatus] = useState<PairStatus>('idle')
  const [session, setSession] = useState<ConnectSession | null>(null)
  const [connected, setConnected] = useState(false)
  const [error, setError] = useState('')
  const [unlocked, setUnlocked] = useState(false)
  const [tab, setTab] = useState<TabId>('play')
  const [localTime, setLocalTime] = useState(0)
  const [phoneVolume, setPhoneVolume] = useState(0.8)
  const [hostVolume, setHostVolume] = useState(0.72)
  const [pendingOutput, setPendingOutput] = useState<ConnectOutputTarget | null>(null)
  const [scanOpen, setScanOpen] = useState(false)
  const [scanError, setScanError] = useState('')
  /** QR dari halaman jembatan publik: tampilkan tautan dulu agar WebView tidak memblokir. */
  const [redirectTarget, setRedirectTarget] = useState('')
  const [searchDraft, setSearchDraft] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResult, setSearchResult] = useState<SearchResponse | null>(null)
  const [searching, setSearching] = useState(false)
  const [homeSections, setHomeSections] = useState<HomeSection[]>([])
  const [loadingHome, setLoadingHome] = useState(false)
  const [lyrics, setLyrics] = useState<LyricLine[]>([])
  const [lyricsLoading, setLyricsLoading] = useState(false)
  const [lyricsError, setLyricsError] = useState('')
  const [importUrl, setImportUrl] = useState('')
  const [importStatus, setImportStatus] = useState('')
  const [importing, setImporting] = useState(false)
  const audioRef = useRef<HTMLAudioElement>(null)
  const lyricBoxRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const reportedOutputRef = useRef<ConnectOutputTarget>('host')
  const volumeTimerRef = useRef(0)
  const hostVolumeTouchedAt = useRef(0)
  const localSeekAt = useRef(0)
  const pendingGesturePlayRef = useRef(false)
  const retryPairRef = useRef(false)

  const hasCode = /^\d{6}$/.test(code)
  const track = session?.track ?? null
  const isIos = typeof navigator !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent)
  const trackKey = track ? `${track.videoId}:${track.id}:${track.title}` : ''
  const phoneOutput = session?.outputTarget === 'phone'
  const activeDuration = audioRef.current?.duration || track?.duration || 0
  const shownTime = phoneOutput && unlocked ? localTime : session?.positionSec ?? 0
  const progress = activeDuration > 0 ? Math.max(0, Math.min(100, (shownTime / activeDuration) * 100)) : 0
  const activeLyric = useMemo(() => activeLyricIndex(lyrics, shownTime), [lyrics, shownTime])
  const volume = phoneOutput ? phoneVolume : hostVolume

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  useEffect(() => {
    setLanToken(token)
  }, [token])

  useEffect(() => {
    let cancelled = false
    void detectDeviceName().then((name) => {
      if (!cancelled && name) setDeviceName(name)
    })
    return () => { cancelled = true }
  }, [])

  /* Token QR hanya untuk pairing; setelah desktop menyetujui, token perangkat
     menggantikannya. Token QR tidak perlu tertinggal di address bar. */
  useEffect(() => {
    if (!isHexToken(queryToken)) return
    storePairToken(queryToken)
    setToken(queryToken)
    if (/^\d{6}$/.test(queryCode)) {
      setCode(queryCode)
      storeCode(queryCode)
    }
    setParams(/^\d{6}$/.test(queryCode) ? { code: queryCode } : {}, { replace: true })
  }, [queryToken, queryCode, setParams])

  useEffect(() => {
    if (/^\d{6}$/.test(queryCode)) {
      setCode(queryCode)
      storeCode(queryCode)
    }
  }, [queryCode])

  /* Pairing QR-only: ponsel meminta izin, desktop menekan Izinkan. */
  useEffect(() => {
    if (!onLanHost || !hasCode) return
    if (pairStatus === 'approved') return
    let cancelled = false
    let timer = 0

    const tick = async () => {
      try {
        const retry = retryPairRef.current
        retryPairRef.current = false
        const response = await pairConnectDevice({ code, deviceId, deviceName, retry })
        if (cancelled) return
        if (response.status === 'approved' && response.token && isHexToken(response.token)) {
          storeValue(DEVICE_TOKEN_STORAGE_KEY, response.token, isHexToken)
          setToken(response.token)
          setPairStatus('approved')
          setError('')
          if (response.session) setSession(response.session)
          return
        }
        if (response.status === 'denied') {
          setPairStatus('denied')
          return
        }
        setPairStatus('pending')
        setError('')
      } catch (cause) {
        if (cancelled) return
        const message = cause instanceof Error ? cause.message : 'Gagal menghubungi komputer.'
        // Token QR berputar setiap aplikasi desktop dijalankan ulang. Perangkat
        // yang menyimpan token lama harus memindai QR baru agar bisa meminta izin.
        if (/akses lan tidak diizinkan/i.test(message)) {
          setPairStatus('idle')
          setSession(null)
          setConnected(false)
          setUnlocked(false)
          setCode('')
          storeCode('')
          storePairToken('')
          storeValue(DEVICE_TOKEN_STORAGE_KEY, '', () => false)
          setLanToken(null)
          setError('Sesi komputer sudah berubah. Pindai QR terbaru dari panel Sambung Perangkat di komputer.')
          if (onLanHost && typeof window !== 'undefined') {
            window.location.assign(`${CANONICAL_CONNECT_ORIGIN}${CONNECT_PATH}`)
          }
          return
        }
        setPairStatus('idle')
        setError(message)
      }
      if (!cancelled) timer = window.setTimeout(() => { void tick() }, PAIR_POLL_MS)
    }

    void tick()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [code, deviceId, deviceName, hasCode, onLanHost, pairStatus])

  /* Polling sesi setelah disetujui: satu sumber kebenaran untuk kedua perangkat. */
  useEffect(() => {
    if (!onLanHost || !hasCode || pairStatus !== 'approved') return
    let cancelled = false
    let inFlight = false
    let timer = 0
    let delay = POLL_MS

    const resetToScan = (message: string) => {
      setConnected(false)
      setSession(null)
      setPairStatus('idle')
      setUnlocked(false)
      setPendingOutput(null)
      setCode('')
      storeCode('')
      setToken('')
      setLanToken(null)
      storeValue(DEVICE_TOKEN_STORAGE_KEY, '', () => false)
      storePairToken('')
      setError(message)
      // Halaman LAN (HTTP) tidak bisa pakai scanner kamera; arahkan ke halaman publik.
      if (onLanHost && typeof window !== 'undefined') {
        window.location.assign(`${CANONICAL_CONNECT_ORIGIN}${CONNECT_PATH}`)
      }
    }

    const schedule = () => {
      if (cancelled) return
      timer = window.setTimeout(() => { void poll() }, delay)
    }

    const poll = async () => {
      if (cancelled || inFlight) return
      inFlight = true
      try {
        const response = await fetchConnectSession(code)
        if (cancelled) return
        if (response.session) {
          setSession(response.session)
          setConnected(true)
          setError('')
          delay = POLL_MS
        } else {
          setConnected(false)
          delay = POLL_MS * 2
        }
      } catch (cause) {
        if (cancelled) return
        const message = cause instanceof Error ? cause.message : 'Ruang sambung belum tersedia.'
        // Desktop mencabut izin / token perangkat tidak berlaku lagi.
        if (/belum diizinkan|DEVICE_TOKEN|tidak diizinkan/i.test(message)) {
          resetToScan('Izin perangkat ini sudah tidak berlaku. Pindai QR lagi lalu minta izin dari komputer.')
          return
        }
        setConnected(false)
        setError(message)
        delay = POLL_MS * 3
      } finally {
        inFlight = false
        if (!cancelled) schedule()
      }
    }

    void poll()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [code, hasCode, onLanHost, pairStatus])

  /* Audio HTTP dari backend lokal; output ponsel hanya berbunyi setelah gesture. */
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    if (!track?.videoId) {
      audio.pause()
      audio.removeAttribute('src')
      delete audio.dataset.src
      audio.load()
      return
    }

    const src = apiUrl(`/api/stream?id=${encodeURIComponent(track.videoId)}`)
    if (audio.dataset.src !== src) {
      audio.dataset.src = src
      audio.src = src
      audio.load()
    }

    const target = Math.max(0, session?.positionSec ?? 0)
    if (Date.now() - localSeekAt.current > 2500 && Math.abs(audio.currentTime - target) > RESYNC_SECONDS) {
      try {
        audio.currentTime = target
      } catch {
        // Metadata belum siap; sinkronisasi berikutnya mencoba lagi.
      }
    }

    const shouldPlay = phoneOutput && unlocked && Boolean(session?.isPlaying)
    audio.muted = !shouldPlay
    audio.volume = phoneVolume
    if (shouldPlay) {
      void audio.play().catch(() => {
        setError('Ketuk Mulai dengar sekali lagi agar browser mengizinkan audio di ponsel.')
      })
    } else {
      audio.pause()
    }
  }, [track?.videoId, session?.positionSec, session?.isPlaying, phoneOutput, unlocked, phoneVolume, token])

  /* Setiap kali output kembali ke komputer, tombol Mulai dengar harus muncul lagi. */
  useEffect(() => {
    if (phoneOutput) return
    setUnlocked(false)
    audioRef.current?.pause()
  }, [phoneOutput])

  useEffect(() => {
    if (!pendingOutput) return
    if (session?.outputTarget === pendingOutput) setPendingOutput(null)
  }, [pendingOutput, session?.outputTarget])

  /* Volume komputer disalin dari sesi, kecuali pengguna baru saja menggeser slider. */
  useEffect(() => {
    if (phoneOutput) return
    if (Date.now() - hostVolumeTouchedAt.current < 2500) return
    if (typeof session?.volume === 'number') setHostVolume(session.volume)
  }, [session?.volume, phoneOutput])

  /* Laporkan output yang benar-benar berbunyi di ponsel. Desktop memakai laporan
     ini untuk menahan suaranya sampai ponsel benar-benar berhenti. */
  useEffect(() => {
    if (!hasCode || pairStatus !== 'approved') return
    if (!session) return
    const actual: ConnectOutputTarget = phoneOutput && unlocked ? 'phone' : 'host'
    if (reportedOutputRef.current === actual) return
    reportedOutputRef.current = actual
    void updateConnectSession({ code, receiverOutput: actual }).catch(() => {})
  }, [code, hasCode, pairStatus, phoneOutput, unlocked, session])

  /* Lirik mengikuti lagu aktif. */
  useEffect(() => {
    if (!track) {
      setLyrics([])
      setLyricsError('')
      return
    }
    const controller = new AbortController()
    let cancelled = false
    setLyricsLoading(true)
    setLyricsError('')
    setLyrics([])
    fetchLyrics(toApiTrack(track), controller.signal, track.duration)
      .then((result) => {
        if (cancelled) return
        setLyrics(result.lines)
      })
      .catch((reason: unknown) => {
        if (cancelled) return
        if (reason instanceof DOMException && reason.name === 'AbortError') return
        setLyricsError(reason instanceof Error ? reason.message : 'Lirik gagal dimuat.')
      })
      .finally(() => {
        if (!cancelled) setLyricsLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [trackKey, track?.duration])

  useEffect(() => {
    if (!lyrics.length || activeLyric < 0) return
    const box = lyricBoxRef.current
    if (!box) return
    const line = box.querySelector<HTMLElement>(`[data-line="${activeLyric}"]`)
    if (!line) return
    const top = line.offsetTop - box.clientHeight / 2 + line.clientHeight / 2
    box.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
  }, [activeLyric, lyrics.length])

  /* Beranda diambil saat tab dibuka. */
  useEffect(() => {
    if (tab !== 'home' || homeSections.length) return
    const controller = new AbortController()
    setLoadingHome(true)
    fetchHome(controller.signal)
      .then((response) => setHomeSections(response.sections))
      .catch(() => setHomeSections([]))
      .finally(() => setLoadingHome(false))
    return () => controller.abort()
  }, [tab, homeSections.length])

  const applyScannedValue = useCallback((value: string) => {
    const raw = value.trim()
    let url: URL | null = null
    try {
      url = new URL(raw)
    } catch {
      url = null
    }
    if (!url || (url.protocol !== 'http:' && url.protocol !== 'https:')) {
      setError('QR tidak berisi tautan komputer yang sah.')
      return
    }
    if (!isPrivateLanHost(url.hostname)) {
      setError('QR bukan alamat komputer di jaringan lokal. Pastikan memakai QR terbaru dari aplikasi desktop.')
      return
    }
    const nextCode = url.searchParams.get('code')?.replace(/\D/g, '').slice(0, 6) ?? ''
    if (!/^\d{6}$/.test(nextCode)) {
      setError('QR tidak memuat kode sambung.')
      return
    }
    if (url.origin !== window.location.origin) {
      // Jembatan publik tidak bisa memaksa navigasi di WebView WhatsApp/Instagram.
      // Tampilkan tautan agar pengguna bisa membukanya sendiri.
      setError('')
      setRedirectTarget(url.toString())
      setScanOpen(false)
      return
    }
    setRedirectTarget('')
    setError('')
    setSession(null)
    setConnected(false)
    setPairStatus('idle')
    setCode(nextCode)
    storeCode(nextCode)
    setParams({ code: nextCode }, { replace: true })
    const nextToken = url.searchParams.get('token')?.trim() ?? ''
    if (isHexToken(nextToken)) {
      storePairToken(nextToken)
      setToken(nextToken)
    }
  }, [setParams])

  /* Scanner QR memakai BarcodeDetector bawaan. */
  useEffect(() => {
    if (!scanOpen) return
    let stream: MediaStream | null = null
    let timer = 0
    let cancelled = false
    setScanError('')

    const start = async () => {
      const Detector = (window as unknown as {
        BarcodeDetector?: new (options?: { formats?: string[] }) => {
          detect: (source: CanvasImageSource) => Promise<Array<{ rawValue: string }>>
        }
      }).BarcodeDetector
      if (!Detector) {
        setScanError('Browser ini belum mendukung pemindai QR. Pakai aplikasi kamera ponsel untuk memindai QR.')
        return
      }
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setScanError('Kamera browser butuh HTTPS. Pakai aplikasi kamera ponsel untuk memindai QR.')
        return
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (cancelled) return
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play().catch(() => {})
        }
        const detector = new Detector({ formats: ['qr_code'] })
        timer = window.setInterval(async () => {
          const video = videoRef.current
          if (!video || video.readyState < 2) return
          try {
            const codes = await detector.detect(video)
            const value = codes[0]?.rawValue
            if (!value) return
            window.clearInterval(timer)
            timer = 0
            applyScannedValue(value)
            setScanOpen(false)
          } catch {
            // Frame yang belum siap diabaikan.
          }
        }, 350)
      } catch {
        setScanError('Kamera tidak dapat diakses. Pakai aplikasi kamera ponsel untuk memindai QR.')
      }
    }
    void start()
    return () => {
      cancelled = true
      if (timer) window.clearInterval(timer)
      stream?.getTracks().forEach((item) => item.stop())
    }
  }, [scanOpen, applyScannedValue])

  const disconnect = () => {
    if (hasCode && pairStatus === 'approved') {
      void updateConnectSession({ code, receiverName: null, receiverOutput: 'host' }).catch(() => {})
    }
    setCode('')
    setSession(null)
    setConnected(false)
    setPairStatus('idle')
    setUnlocked(false)
    setPendingOutput(null)
    setError('')
    setRedirectTarget('')
    storeCode('')
    storeValue(DEVICE_TOKEN_STORAGE_KEY, '', () => false)
    storePairToken('')
    setToken('')
    setLanToken(null)
    setParams({})
    // Saat dibuka dari IP LAN (HTTP), scanner in-page tidak bisa dipakai.
    // Kembalikan ke halaman connect publik agar user bisa scan QR lagi.
    if (onLanHost && typeof window !== 'undefined') {
      window.location.assign(`${CANONICAL_CONNECT_ORIGIN}${CONNECT_PATH}`)
    }
  }

  const command = (
    type: 'play' | 'pause' | 'next' | 'prev' | 'seek' | 'shuffle' | 'repeat' | 'volume' | 'playTrack' | 'playPlaylist' | 'importPlaylist' | 'output',
    value?: number,
    extras?: Parameters<typeof sendConnectCommand>[4],
  ) => {
    if (!hasCode) return
    void sendConnectCommand(code, type, value, deviceName, extras).catch(() => {
      setError('Perintah belum terkirim. Periksa jaringan dan coba lagi.')
    })
  }

  const primePhoneAudio = () => {
    const audio = audioRef.current
    if (!audio) return
    audio.muted = false
    audio.volume = phoneVolume
    pendingGesturePlayRef.current = true
    if (!track?.videoId) {
      pendingGesturePlayRef.current = false
      return
    }
    const src = apiUrl(`/api/stream?id=${encodeURIComponent(track.videoId)}`)
    if (audio.dataset.src !== src) {
      audio.dataset.src = src
      audio.src = src
      audio.load()
    }
    void audio.play().then(() => {
      pendingGesturePlayRef.current = false
      setError('')
    }).catch(() => {
      setError('Audio belum siap. Coba ketuk Mulai dengar sekali lagi.')
    })
  }

  const chooseOutput = (target: ConnectOutputTarget) => {
    if (!hasCode) return
    const resumeAt = phoneOutput && unlocked ? localTime : session?.positionSec ?? 0
    if (target === 'phone') {
      setUnlocked(true)
      setPendingOutput('phone')
      primePhoneAudio()
      command('output', resumeAt, { output: 'phone' })
      return
    }
    setUnlocked(false)
    setPendingOutput('host')
    audioRef.current?.pause()
    command('output', resumeAt, { output: 'host' })
  }

  const togglePlayback = () => {
    if (!unlocked && phoneOutput) {
      setUnlocked(true)
      primePhoneAudio()
      command('play')
      return
    }
    if (session?.isPlaying) {
      command('pause')
      audioRef.current?.pause()
    } else {
      command('play')
      if (phoneOutput) primePhoneAudio()
    }
  }

  const startListening = () => {
    setError('')
    setUnlocked(true)
    primePhoneAudio()
    command('play')
  }

  const seekToSeconds = (seconds: number) => {
    const duration = activeDuration
    if (duration <= 0) return
    const value = Math.max(0, Math.min(duration, seconds))
    setLocalTime(value)
    localSeekAt.current = Date.now()
    if (phoneOutput) {
      const audio = audioRef.current
      if (audio) {
        try {
          audio.currentTime = value
        } catch {
          // Metadata belum siap; sinkronisasi berikutnya akan mengejar.
        }
      }
    }
    command('seek', value)
  }

  const seekTo = (ratio: number) => {
    const duration = activeDuration
    if (duration <= 0) return
    seekToSeconds(ratio * duration)
  }

  const toggleShuffle = () => command('shuffle', undefined, { shuffle: !session?.shuffle })
  const cycleRepeat = () => {
    const next: ConnectRepeatMode = session?.repeat === 'off' ? 'all' : session?.repeat === 'all' ? 'one' : 'off'
    command('repeat', undefined, { repeat: next })
  }
  const changeVolume = (value: number) => {
    const next = Math.max(0, Math.min(1, value))
    if (phoneOutput) {
      setPhoneVolume(next)
      return
    }
    setHostVolume(next)
    hostVolumeTouchedAt.current = Date.now()
    window.clearTimeout(volumeTimerRef.current)
    volumeTimerRef.current = window.setTimeout(() => command('volume', next), 120)
  }

  const playFromSearch = (item: ApiTrack) => {
    if (phoneOutput) setUnlocked(true)
    command('playTrack', undefined, { track: toSessionTrack(item) })
  }

  const playPlaylistFromRemote = (playlistId: string) => {
    if (phoneOutput) setUnlocked(true)
    command('playPlaylist', undefined, { playlistId })
  }

  const runSearch = () => {
    const query = searchDraft.trim()
    if (!query) return
    setSearchQuery(query)
    setSearching(true)
    setSearchResult(null)
    searchMusic(query, 'songs')
      .then((response) => setSearchResult(response))
      .catch(() => setError('Pencarian gagal. Coba lagi.'))
      .finally(() => setSearching(false))
  }

  const submitImport = async () => {
    const url = importUrl.trim()
    if (!url || importing) return
    setImporting(true)
    setImportStatus('Mengambil metadata playlist Spotify...')
    try {
      const playlist = await importSpotifyPlaylist(url)
      setImportStatus(`${playlist.tracks.length} lagu ditemukan. Mengirim ke komputermu...`)
      command('importPlaylist', undefined, {
        spotify: {
          id: playlist.id,
          name: playlist.name,
          coverUrl: playlist.coverUrl,
          description: playlist.description,
          url,
        },
      })
      setImportStatus('Playlist dikirim dan disinkronkan ke komputer.')
      setImportUrl('')
    } catch (cause) {
      setImportStatus(cause instanceof Error ? cause.message : 'Playlist gagal diimpor.')
    } finally {
      setImporting(false)
    }
  }

  const scanFallback = (reason: string) => {
    setScanError(reason)
    setScanOpen(true)
  }

  return (
    <div className="min-h-dvh bg-canvas px-4 pb-28 pt-6 text-ink">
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
          <div className="min-w-0 flex-1">
            <p className="soniv-text-eyebrow text-muted">soniv Connect</p>
            <h1 className="truncate text-lg font-extrabold tracking-[-0.03em]">
              {connected ? session?.hostName || 'Komputer tersambung' : 'Remote ponsel'}
            </h1>
          </div>
          {hasCode && (
            <button
              type="button"
              onClick={disconnect}
              className="shrink-0 rounded-full bg-[#222222] px-3 py-2 text-[11px] font-bold text-secondary transition-colors hover:bg-[#2A2A2A] hover:text-ink"
            >
              Putuskan
            </button>
          )}
        </header>

        {!hasCode && (
          <section className="mt-6 rounded-3xl bg-canvas p-5">
            <p className="text-xs leading-relaxed text-secondary">
              Buka soniv di komputer, buka panel <span className="font-semibold text-ink">Sambung Perangkat</span>,
              lalu pindai QR yang tampil. Bisa lewat kamera ponsel atau tombol pindai di halaman ini. Pastikan HP dan
              PC berada di Wi-Fi yang sama.
            </p>
            <a
              href={DESKTOP_RELEASES_PAGE_URL}
              target="_blank"
              rel="noreferrer"
              className="mt-4 flex items-center gap-3 rounded-2xl bg-accent/10 p-4 transition-colors hover:bg-accent/15"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent text-black">
                <DownloadIcon className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-bold text-ink">Unduh aplikasi desktop dulu</span>
                <span className="mt-1 block text-[11px] leading-relaxed text-secondary">
                  Tanpa aplikasi soniv di komputer, QR tidak akan tersambung.
                </span>
              </span>
            </a>
            <button
              type="button"
              onClick={() => {
                if (!window.isSecureContext) {
                  scanFallback('Kamera browser butuh HTTPS. Pakai aplikasi kamera ponsel untuk memindai QR.')
                  return
                }
                setScanError('')
                setScanOpen(true)
              }}
              className="mt-4 w-full rounded-full bg-accent px-5 py-3.5 text-sm font-bold text-black transition-transform hover:scale-[1.01] active:scale-95"
            >
              Scan QR dari komputer
            </button>
            {redirectTarget && (
              <div className="mt-4 rounded-2xl bg-[#1B1B1B] p-4">
                <p className="text-[11px] font-bold text-ink">QR terbaca — buka soniv di Wi-Fi yang sama</p>
                <p className="mt-1 text-[10px] leading-relaxed text-secondary">
                  Halaman ini hanya jembatan. Tekan tombol di bawah; bila browser menolak, salin alamatnya ke browser ponsel.
                </p>
                <a
                  href={redirectTarget}
                  className="mt-3 block w-full rounded-full bg-accent px-5 py-3 text-center text-xs font-bold text-black"
                >
                  Buka soniv di komputer
                </a>
                <p className="mt-2 select-all break-all text-[10px] leading-relaxed text-muted">{redirectTarget}</p>
              </div>
            )}
            {error && <p className="mt-4 text-xs leading-relaxed text-secondary">{error}</p>}
          </section>
        )}

        {hasCode && pairStatus !== 'approved' && (
          <section className="mt-6 rounded-3xl bg-canvas p-5">
            <div className="flex items-center gap-2">
              {pairStatus === 'denied'
                ? <CloseIcon className="h-4 w-4 text-accent" />
                : <SpinnerIcon className="h-4 w-4 animate-spin text-secondary" />}
              <p className="text-xs font-bold text-ink">
                {pairStatus === 'denied'
                  ? 'Permintaan ditolak di komputer'
                  : 'Menunggu izin dari komputer'}
              </p>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-secondary">
              {pairStatus === 'denied'
                ? 'Tekan Izinkan di panel Sambung Perangkat pada komputer, lalu coba lagi.'
                : 'Lihat layar komputer. Kartu permintaan dari perangkat ini harus ditekan Izinkan terlebih dahulu.'}
            </p>
            {pairStatus === 'denied' && (
              <button
                type="button"
                onClick={() => {
                  retryPairRef.current = true
                  setPairStatus('idle')
                }}
                className="mt-4 w-full rounded-full bg-accent px-5 py-3 text-xs font-bold text-black"
              >
                Coba lagi
              </button>
            )}
            <button
              type="button"
              onClick={disconnect}
              className="mt-2 w-full rounded-full bg-[#222222] px-5 py-3 text-xs font-bold text-ink hover:bg-[#2A2A2A]"
            >
              Putuskan
            </button>
            {error && <p className="mt-3 text-xs leading-relaxed text-secondary">{error}</p>}
          </section>
        )}

        {hasCode && pairStatus === 'approved' && !connected && (
          <section className="mt-6 rounded-3xl bg-canvas p-5">
            <div className="flex items-center gap-2">
              <SpinnerIcon className="h-4 w-4 animate-spin text-secondary" />
              <p className="text-xs font-bold text-ink">Menghubungkan ke komputer...</p>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-secondary">
              Perangkat ini sudah diizinkan. Pastikan aplikasi desktop masih terbuka dan panel Sambung Perangkat aktif.
            </p>
            {error && <p className="mt-3 text-xs leading-relaxed text-secondary">{error}</p>}
            <button
              type="button"
              onClick={disconnect}
              className="mt-4 w-full rounded-full bg-[#222222] px-5 py-3 text-xs font-bold text-ink hover:bg-[#2A2A2A]"
            >
              Putuskan
            </button>
          </section>
        )}

        {connected && session && (
          <>
            <section className="mt-5 rounded-3xl bg-canvas p-4">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-accent" />
                <p className="min-w-0 flex-1 truncate text-xs font-bold text-ink">
                  {session.hostName || 'Komputer'} · {phoneOutput ? 'suara di ponsel' : 'suara di komputer'}
                </p>
                <span className="text-[10px] tabular-nums text-secondary">{code.slice(0, 3)} {code.slice(3)}</span>
              </div>
              <p className="mt-1 text-[10px] leading-relaxed text-secondary">
                {session.receiverName ? `${session.receiverName} sudah diizinkan` : 'Perangkat ini sudah diizinkan'}
              </p>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => chooseOutput('host')}
                  className={`flex items-center gap-2 rounded-xl p-3 text-left transition-colors ${
                    session.outputTarget === 'host' ? 'bg-accent/15' : 'bg-[#222222]'
                  }`}
                >
                  <ConnectDeviceIcon className={`h-4 w-4 shrink-0 ${session.outputTarget === 'host' ? 'text-accent' : 'text-secondary'}`} />
                  <span className="min-w-0">
                    <span className="block text-[11px] font-bold text-ink">Suara di komputer</span>
                    <span className="block text-[10px] text-secondary">PC yang memutar</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => chooseOutput('phone')}
                  className={`flex items-center gap-2 rounded-xl p-3 text-left transition-colors ${
                    session.outputTarget === 'phone' ? 'bg-accent/15' : 'bg-[#222222]'
                  }`}
                >
                  <PhoneSpeakerIcon className={`h-4 w-4 shrink-0 ${session.outputTarget === 'phone' ? 'text-accent' : 'text-secondary'}`} />
                  <span className="min-w-0">
                    <span className="block text-[11px] font-bold text-ink">Suara di ponsel</span>
                    <span className="block text-[10px] text-secondary">HP yang memutar</span>
                  </span>
                </button>
              </div>
              {pendingOutput && (
                <p className="mt-2 flex items-center gap-2 text-[10px] text-secondary">
                  <SpinnerIcon className="h-3 w-3 animate-spin" />
                  Menunggu {pendingOutput === 'phone' ? 'komputer melepas suara' : 'komputer mengambil suara'}...
                </p>
              )}
            </section>

            {tab === 'play' && (
              <section className="mt-3 rounded-3xl bg-canvas p-5">
                {track ? (
                  <>
                    <div className="flex items-center gap-4">
                      <Cover
                        src={track.coverUrl}
                        videoId={track.videoId}
                        alt=""
                        className="h-24 w-24 shrink-0 rounded-2xl"
                        logoClassName="h-9 w-9"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-base font-extrabold">{track.title}</p>
                        <p className="mt-1 truncate text-xs text-secondary">{track.artist}</p>
                        <p className="mt-2 text-[10px] text-secondary">
                          {phoneOutput ? 'Memutar lewat speaker ponsel' : 'Suara tetap di komputer'}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 flex items-center gap-3">
                      <span className="w-9 text-right text-[10px] tabular-nums text-secondary">{formatTime(shownTime)}</span>
                      <div
                        role="slider"
                        tabIndex={0}
                        aria-label="Posisi lagu"
                        aria-valuemin={0}
                        aria-valuemax={Math.round(activeDuration)}
                        aria-valuenow={Math.round(shownTime)}
                        onPointerDown={(event) => {
                          const rect = event.currentTarget.getBoundingClientRect()
                          seekTo(Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)))
                        }}
                        onKeyDown={(event) => {
                          if (event.key === 'ArrowLeft') seekToSeconds(shownTime - 5)
                          if (event.key === 'ArrowRight') seekToSeconds(shownTime + 5)
                        }}
                        className="relative h-5 flex-1 cursor-pointer touch-none"
                      >
                        <div className="absolute left-0 right-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white/15">
                          <div className="absolute inset-y-0 left-0 rounded-full bg-[#25F16B]" style={{ width: `${progress}%` }} />
                        </div>
                      </div>
                      <span className="w-9 text-[10px] tabular-nums text-secondary">{formatTime(activeDuration)}</span>
                    </div>

                    <div className="mt-5 flex items-center justify-center gap-6">
                      <button
                        type="button"
                        aria-label="Acak"
                        onClick={toggleShuffle}
                        className={`flex h-10 w-10 items-center justify-center rounded-full ${session.shuffle ? 'text-accent' : 'text-secondary'}`}
                      >
                        <ShuffleIcon className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Lagu sebelumnya"
                        onClick={() => command('prev')}
                        className="flex h-10 w-10 items-center justify-center rounded-full text-secondary hover:bg-white/10 hover:text-ink"
                      >
                        <PrevIcon className="h-5 w-5" />
                      </button>
                      <button
                        type="button"
                        aria-label={session.isPlaying ? 'Jeda' : 'Putar'}
                        onClick={togglePlayback}
                        className="flex h-16 w-16 items-center justify-center rounded-full bg-accent text-black transition-transform hover:scale-105 active:scale-95"
                      >
                        {session.isPlaying ? <PauseIcon className="h-6 w-6" /> : <PlayIcon className="h-6 w-6 translate-x-[1px]" />}
                      </button>
                      <button
                        type="button"
                        aria-label="Lagu berikutnya"
                        onClick={() => command('next')}
                        className="flex h-10 w-10 items-center justify-center rounded-full text-secondary hover:bg-white/10 hover:text-ink"
                      >
                        <NextIcon className="h-5 w-5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Ulang"
                        onClick={cycleRepeat}
                        className={`flex h-10 w-10 items-center justify-center rounded-full ${session.repeat !== 'off' ? 'text-accent' : 'text-secondary'}`}
                      >
                        {session.repeat === 'one' ? <RepeatOneIcon className="h-4 w-4" /> : <RepeatIcon className="h-4 w-4" />}
                      </button>
                    </div>

                    {isIos && phoneOutput ? (
                      <p className="mt-5 text-[11px] leading-relaxed text-secondary">
                        Atur volume lewat tombol fisik ponsel; iOS mengunci volume elemen audio.
                      </p>
                    ) : (
                      <div className="mt-5 flex items-center gap-3">
                        <VolumeLevelIcon className="h-4 w-4 shrink-0 text-secondary" level={volume === 0 ? 0 : volume < 0.34 ? 1 : volume < 0.67 ? 2 : 3} />
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.01}
                          value={volume}
                          onChange={(event) => changeVolume(Number(event.target.value))}
                          aria-label={phoneOutput ? 'Volume ponsel' : 'Volume komputer'}
                          className="h-1 flex-1 accent-[#25F16B]"
                        />
                      </div>
                    )}

                    {phoneOutput && !unlocked && (
                      <button
                        type="button"
                        onClick={startListening}
                        className="mt-5 w-full rounded-full bg-white px-5 py-3.5 text-sm font-bold text-black transition-transform hover:scale-[1.01]"
                      >
                        Mulai dengar
                      </button>
                    )}
                    {phoneOutput && unlocked && (
                      <div className="mt-4 space-y-2">
                        <p className="flex items-center justify-center gap-2 text-[11px] font-semibold text-accent">
                          <CheckIcon className="h-3.5 w-3.5" /> {session.isPlaying ? 'Speaker ponsel aktif — komputer dibisukan' : 'Siap diputar — tekan Play jika belum mulai'}
                        </p>
                        <button
                          type="button"
                          onClick={startListening}
                          className="w-full rounded-full bg-[#222222] px-4 py-2.5 text-xs font-bold text-secondary transition-colors hover:bg-[#2A2A2A] hover:text-ink"
                        >
                          Bunyi tidak keluar? Ketuk lagi
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="flex min-h-44 flex-col items-center justify-center text-center">
                    <MoonIcon className="h-7 w-7 text-secondary" />
                    <p className="mt-3 text-xs leading-relaxed text-secondary">
                      Putar lagu dari komputer atau pilih dari tab Cari/Beranda.
                    </p>
                  </div>
                )}
                {error && <p className="mt-4 text-center text-xs leading-relaxed text-secondary">{error}</p>}
              </section>
            )}

            {tab === 'lyrics' && (
              <section className="mt-3 rounded-3xl bg-canvas p-5">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-bold text-ink">Lirik</p>
                  <span className="truncate text-[10px] text-secondary">{track ? `${track.title} · ${track.artist}` : 'Belum ada lagu'}</span>
                </div>
                {lyricsLoading && <p className="mt-4 text-xs text-secondary">Memuat lirik...</p>}
                {lyricsError && <p className="mt-4 text-xs leading-relaxed text-secondary">{lyricsError}</p>}
                {!lyricsLoading && !lyricsError && !lyrics.length && (
                  <p className="mt-4 text-xs text-secondary">Lirik belum tersedia untuk lagu ini.</p>
                )}
                {lyrics.length > 0 && (
                  <div ref={lyricBoxRef} className="mt-4 max-h-[60vh] overflow-y-auto pb-24 pr-1">
                    {lyrics.map((line, index) => (
                      <p
                        key={`${line.time}-${index}`}
                        data-line={index}
                        onClick={() => { if (line.timed) seekToSeconds(line.time) }}
                        className={`py-1.5 text-sm font-semibold leading-relaxed transition-colors ${
                          index === activeLyric ? 'text-ink' : 'text-secondary/60'
                        } ${line.timed ? 'cursor-pointer' : ''}`}
                      >
                        {line.text}
                      </p>
                    ))}
                  </div>
                )}
              </section>
            )}

            {tab === 'search' && (
              <section className="mt-3 rounded-3xl bg-canvas p-5">
                <div className="flex items-center gap-2 rounded-full bg-[#222222] px-4 py-2">
                  <SearchIcon className="h-4 w-4 shrink-0 text-secondary" />
                  <input
                    value={searchDraft}
                    onChange={(event) => setSearchDraft(event.target.value)}
                    onKeyDown={(event) => { if (event.key === 'Enter') runSearch() }}
                    placeholder="Cari lagu..."
                    className="min-w-0 flex-1 bg-transparent text-sm text-ink placeholder:text-secondary focus:outline-none"
                  />
                  <button type="button" onClick={runSearch} className="text-[11px] font-bold text-accent">Cari</button>
                </div>
                {searching && <p className="mt-4 text-xs text-secondary">Mencari...</p>}
                {searchQuery && !searching && searchResult?.songs.length === 0 && (
                  <p className="mt-4 text-xs text-secondary">Tidak ada lagu untuk “{searchQuery}”.</p>
                )}
                <div className="mt-3 space-y-1.5">
                  {searchResult?.songs.map((item) => (
                    <button
                      key={`${item.id}-${item.videoId ?? ''}`}
                      type="button"
                      onClick={() => playFromSearch(item)}
                      className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-white/5"
                    >
                      <Cover src={item.coverUrl || item.thumbnail} videoId={item.videoId} alt="" className="h-11 w-11 shrink-0 rounded-lg" logoClassName="h-5 w-5" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-bold text-ink">{item.title}</span>
                        <span className="block truncate text-[11px] text-secondary">{item.artist}</span>
                      </span>
                      <PlayIcon className="h-4 w-4 shrink-0 text-secondary" />
                    </button>
                  ))}
                </div>
              </section>
            )}

            {tab === 'home' && (
              <section className="mt-3 rounded-3xl bg-canvas p-5">
                <p className="text-xs font-bold text-ink">Beranda</p>
                {loadingHome && <p className="mt-4 text-xs text-secondary">Memuat beranda...</p>}
                {!loadingHome && homeSections.length === 0 && (
                  <p className="mt-4 text-xs text-secondary">Beranda belum tersedia. Coba lagi nanti.</p>
                )}
                <div className="mt-3 space-y-5">
                  {homeSections.map((section) => (
                    <div key={section.id}>
                      <p className="text-[11px] font-bold text-ink">{section.title}</p>
                      <div className="mt-2 space-y-1">
                        {section.tracks.slice(0, 8).map((item) => (
                          <button
                            key={`${section.id}-${item.id}-${item.videoId ?? ''}`}
                            type="button"
                            onClick={() => playFromSearch(item)}
                            className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-white/5"
                          >
                            <Cover src={item.coverUrl || item.thumbnail} videoId={item.videoId} alt="" className="h-10 w-10 shrink-0 rounded-lg" logoClassName="h-4 w-4" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-xs font-bold text-ink">{item.title}</span>
                              <span className="block truncate text-[11px] text-secondary">{item.artist}</span>
                            </span>
                            <PlayIcon className="h-4 w-4 shrink-0 text-secondary" />
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {tab === 'playlists' && (
              <section className="mt-3 rounded-3xl bg-canvas p-5">
                <p className="text-xs font-bold text-ink">Playlist komputer</p>
                {(session.playlists?.length ?? 0) === 0 && (
                  <p className="mt-3 text-xs text-secondary">Belum ada playlist tersimpan di komputer.</p>
                )}
                <div className="mt-3 space-y-1.5">
                  {session.playlists?.map((playlist) => (
                    <div key={playlist.id} className="flex items-center gap-3 rounded-xl bg-[#1B1B1B] p-2">
                      <Cover src={playlist.coverUrl} alt="" className="h-11 w-11 shrink-0 rounded-lg" logoClassName="h-5 w-5" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-ink">{playlist.name}</p>
                        <p className="text-[10px] text-secondary">{playlist.trackCount} lagu</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => playPlaylistFromRemote(playlist.id)}
                        aria-label={`Putar ${playlist.name}`}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-black"
                      >
                        <PlayIcon className="h-4 w-4 translate-x-[1px]" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="mt-5 rounded-2xl bg-[#1B1B1B] p-4">
                  <p className="text-[11px] font-bold text-ink">Tambah dari link Spotify</p>
                  <p className="mt-1 text-[10px] leading-relaxed text-secondary">
                    Tempel link playlist Spotify. Playlist akan diimpor dan langsung masuk ke komputer.
                  </p>
                  <input
                    value={importUrl}
                    onChange={(event) => setImportUrl(event.target.value)}
                    placeholder="https://open.spotify.com/playlist/..."
                    className="mt-3 h-10 w-full rounded-xl bg-[#222222] px-3 text-[11px] text-ink placeholder:text-secondary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => { void submitImport() }}
                    disabled={importing || !importUrl.trim()}
                    className="mt-2 w-full rounded-full bg-accent px-4 py-2.5 text-[11px] font-bold text-black disabled:opacity-50"
                  >
                    {importing ? 'Mengimpor...' : 'Impor ke komputer'}
                  </button>
                  {importStatus && <p className="mt-2 text-[10px] leading-relaxed text-secondary">{importStatus}</p>}
                </div>
              </section>
            )}
          </>
        )}

        <p className="mt-6 text-center text-[10px] leading-relaxed text-[#727272]">
          Perangkat baru harus disetujui dulu di komputer. Sambungan berhenti otomatis setelah dua jam tanpa pembaruan.
          {session?.receiverName ? ` Menyambung sebagai ${session.receiverName}.` : ''}
        </p>
      </div>

      {connected && session && (
        <nav className="fixed inset-x-0 bottom-0 bg-[#0B0B0B]/95 shadow-[0_-1px_0_rgba(255,255,255,0.05)] px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 backdrop-blur">
          <div className="mx-auto flex max-w-md items-center justify-between">
            {TABS.map((item) => {
              const Icon = item.icon
              const active = tab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex flex-1 flex-col items-center gap-1 rounded-xl px-1 py-2 transition-colors ${
                    active ? 'text-accent' : 'text-secondary'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span className="text-[10px] font-semibold">{item.label}</span>
                </button>
              )
            })}
          </div>
        </nav>
      )}

      {scanOpen && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/90 p-5">
          <div className="mx-auto flex w-full max-w-md items-center justify-between">
            <p className="text-sm font-bold text-white">Scan QR dari komputer</p>
            <button
              type="button"
              onClick={() => setScanOpen(false)}
              aria-label="Tutup pemindai"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </div>
          <div className="mx-auto mt-5 w-full max-w-md overflow-hidden rounded-3xl bg-[#111]">
            <video ref={videoRef} className="h-72 w-full object-cover" muted playsInline />
          </div>
          {scanError ? (
            <p className="mx-auto mt-4 max-w-md text-center text-xs leading-relaxed text-white/70">{scanError}</p>
          ) : (
            <p className="mx-auto mt-4 max-w-md text-center text-xs leading-relaxed text-white/70">
              Arahkan kamera ke QR di panel Sambung Perangkat pada komputer.
            </p>
          )}
          <button
            type="button"
            onClick={() => setScanOpen(false)}
            className="mx-auto mt-4 w-full max-w-md rounded-full bg-white/10 px-5 py-3 text-xs font-bold text-white"
          >
            Tutup
          </button>
        </div>
      )}
    </div>
  )
}
