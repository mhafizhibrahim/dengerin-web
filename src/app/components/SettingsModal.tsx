import { useEffect, useRef, useState } from 'react'
import type { AudioQuality, LyricMotion } from '../../../shared/types'
import { useDesktopUpdate } from '../hooks/useDesktopUpdate'
import { isDesktopApp } from '../lib/api'
import { openExternalUrl } from '../lib/external'
import { qualityDetails } from '../lib/format'
import { openShortcutGuide, type SettingsModalTab } from '../lib/modalEvents'
import { useAuthStore } from '../store/authStore'
import { useActivityStore } from '../store/activityStore'
import { usePlayerStore, type CollectionBackup } from '../store/playerStore'
import {
  CheckIcon,
  DownloadIcon,
  ImportIcon,
  InfoIcon,
  KeyboardIcon,
  LibraryIcon,
  LyricsIcon,
  MoonIcon,
  MusicNoteIcon,
  SettingsIcon,
  SunIcon,
  TrashIcon,
  UserCircleIcon,
  SyncIcon,
} from './AppIcons'
import { CrossfadeControl, EqualizerControl, SleepTimerControl } from './AudioControls'
import DiscordModal, { type DiscordModalTab } from './DiscordModal'
import FloatingLyricsSettings from './FloatingLyricsSettings'
import ThemeSelector from './ThemeSelector'

const LYRICS_TAB: DiscordModalTab<SettingsModalTab> = {
  id: 'lyrics',
  label: 'Floating Lyrics',
  icon: <LyricsIcon className="h-4 w-4" />,
}

const TABS: ReadonlyArray<DiscordModalTab<SettingsModalTab>> = [
  { id: 'audio', label: 'Audio & Kualitas', icon: <SettingsIcon className="h-4 w-4" /> },
  { id: 'appearance', label: 'Tampilan', icon: <SunIcon className="h-4 w-4" /> },
  { id: 'equalizer', label: 'Equalizer', icon: <MusicNoteIcon className="h-4 w-4" /> },
  { id: 'timer', label: 'Timer Tidur', icon: <MoonIcon className="h-4 w-4" /> },
  LYRICS_TAB,
  { id: 'collection', label: 'Koleksi & Data', icon: <LibraryIcon className="h-4 w-4" /> },
  { id: 'account', label: 'Akun & Sinkronisasi', icon: <UserCircleIcon className="h-4 w-4" /> },
  { id: 'about', label: 'Pembaruan & Tentang', icon: <InfoIcon className="h-4 w-4" /> },
]

const QUALITY_OPTIONS: Array<{ id: AudioQuality; title: string; extra: string }> = [
  { id: 'standard', title: 'Standar Stabil (~3–4 MB/lagu)', extra: 'Jernih dan aman untuk koneksi stabil.' },
  { id: 'saver', title: 'Hemat Data (~1,8 MB/lagu)', extra: 'Paling ringan untuk kuota terbatas.' },
  { id: 'lossless', title: 'Lossless Hybrid (lokal dulu)', extra: 'Putar FLAC/WAV/ALAC dari folder lokal; fallback mulus ke standar bila tidak ada.' },
]

const LYRIC_MOTION_OPTIONS: Array<{ id: LyricMotion; title: string; desc: string }> = [
  { id: 'focus', title: 'Focus Rise', desc: 'Baris aktif naik tipis dengan sorotan putih yang tenang.' },
  { id: 'calm', title: 'Calm', desc: 'Hanya opacity dan kontras; paling hemat gerak.' },
]

type SettingsModalProps = {
  open: boolean
  onClose: () => void
  initialTab?: SettingsModalTab
  onOpenAuth?: () => void
  onOpenDeveloper?: () => void
}

export default function SettingsModal({ open, onClose, initialTab = 'audio', onOpenAuth, onOpenDeveloper }: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsModalTab>(initialTab)
  const [message, setMessage] = useState('')
  const [releaseError, setReleaseError] = useState('')
  const [devTap, setDevTap] = useState(0)
  const fileRef = useRef<HTMLInputElement>(null)
  const update = useDesktopUpdate()
  const auth = useAuthStore()
  const syncNow = useActivityStore((state) => state.syncNow)

  const quality = usePlayerStore((state) => state.quality)
  const setQuality = usePlayerStore((state) => state.setQuality)
  const preResolve = usePlayerStore((state) => state.preResolve)
  const setPreResolve = usePlayerStore((state) => state.setPreResolve)
  const automixEnabled = usePlayerStore((state) => state.automixEnabled)
  const setAutomixEnabled = usePlayerStore((state) => state.setAutomixEnabled)
  const visualizerEnabled = usePlayerStore((state) => state.visualizerEnabled)
  const setVisualizerEnabled = usePlayerStore((state) => state.setVisualizerEnabled)
  const lyricMotion = usePlayerStore((state) => state.lyricMotion)
  const setLyricMotion = usePlayerStore((state) => state.setLyricMotion)
  const discordRpcEnabled = usePlayerStore((state) => state.discordRpcEnabled)
  const setDiscordRpcEnabled = usePlayerStore((state) => state.setDiscordRpcEnabled)
  const historyCount = usePlayerStore((state) => state.history.length)
  const clearHistory = usePlayerStore((state) => state.clearHistory)

  useEffect(() => {
    if (open) {
      setTab(initialTab)
      setMessage('')
      setDevTap(0)
    }
  }, [open, initialTab])

  const exportBackup = () => {
    const state = usePlayerStore.getState()
    const backup: CollectionBackup = {
      liked: state.liked,
      playlists: state.playlists,
      history: state.history,
      following: state.following,
      spotifyCache: state.spotifyCache ?? {},
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `soniv-backup-${new Date().toISOString().slice(0, 10)}.json`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    setMessage('Backup koleksi berhasil disimpan.')
  }

  const importBackup = async (file: File | undefined) => {
    if (!file) return
    try {
      const parsed = JSON.parse(await file.text()) as Partial<CollectionBackup>
      if (!Array.isArray(parsed.liked) || !Array.isArray(parsed.playlists)) {
        throw new Error('Format backup tidak dikenali')
      }
      usePlayerStore.getState().importBackup(parsed as CollectionBackup)
      setMessage('Koleksi dari backup berhasil dipulihkan.')
    } catch {
      setMessage('Backup tidak dapat dibaca. Gunakan berkas JSON dari soniv.')
    }
  }

  const tabs = isDesktopApp ? TABS : TABS.filter((item) => item.id !== 'lyrics')

  return (
    <DiscordModal
      open={open}
      onClose={onClose}
      title="Pengaturan"
      tabs={tabs}
      activeTab={tab}
      onTabChange={setTab}
      layoutId="soniv-settings-modal"
    >
      {tab === 'audio' && (
        <div className="space-y-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">Streaming</p>
            <h3 className="mt-2 text-2xl font-extrabold tracking-[-0.04em] text-ink">Audio &amp; Kualitas</h3>
            <p className="mt-2 text-sm leading-relaxed text-secondary">
              Pilih aliran audio yang paling nyaman untuk perangkat ini.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {QUALITY_OPTIONS.filter((option) => option.id !== 'lossless' || isDesktopApp).map((option) => {
              const details = qualityDetails(option.id)
              const selected = quality === option.id
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setQuality(option.id)}
                  className={`rounded-2xl p-5 text-left transition-colors duration-200 ${
                    selected ? 'bg-elevated' : 'bg-panel hover:bg-elevated'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-extrabold text-ink">{option.title}</h4>
                      <p className="mt-2 text-xs font-bold text-accent">{details.size}</p>
                    </div>
                    {selected && (
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-canvas">
                        <CheckIcon className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </div>
                  <p className="mt-3 text-[11px] leading-relaxed text-secondary">{option.extra}</p>
                  <p className="mt-3 text-[10px] text-muted">Codec {details.codec} • audio-only</p>
                </button>
              )
            })}
          </div>

          <CrossfadeControl />

          {isDesktopApp && (
            <div className="flex items-start justify-between gap-5 rounded-xl bg-elevated p-3">
              <div className="min-w-0">
                <p className="text-xs font-bold text-ink">Smart Automix</p>
                <p className="mt-1 text-[11px] leading-relaxed text-secondary">
                  Transisi equal-power berbasis BPM dan energi outro. Aktif otomatis walau crossfade manual mati.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={automixEnabled}
                aria-label="Smart Automix"
                onClick={() => setAutomixEnabled(!automixEnabled)}
                className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ${
                  automixEnabled ? 'bg-accent' : 'bg-elevated-2'
                }`}
              >
                <span
                  className={`h-5 w-5 rounded-full bg-ink transition-transform duration-200 ease-soft ${
                    automixEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          )}

          <div className="flex items-start justify-between gap-5 rounded-xl bg-elevated p-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-ink">Visualizer Real-time</p>
              <p className="mt-1 text-[11px] leading-relaxed text-secondary">
                Spektrum ringan berbasis AnalyserNode di panel Now Playing; mati otomatis saat reduced-motion.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={visualizerEnabled}
              aria-label="Visualizer real-time"
              onClick={() => setVisualizerEnabled(!visualizerEnabled)}
              className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ${
                visualizerEnabled ? 'bg-accent' : 'bg-elevated-2'
              }`}
            >
              <span
                className={`h-5 w-5 rounded-full bg-ink transition-transform duration-200 ease-soft ${
                  visualizerEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-start justify-between gap-5 rounded-xl bg-elevated p-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-ink">Pre-resolve Lagu Berikutnya</p>
              <p className="mt-1 text-[11px] leading-relaxed text-secondary">
                Siapkan tautan audio lagu berikutnya 15 detik sebelum selesai, tanpa mengunduh audio lebih awal.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={preResolve}
              aria-label="Pre-resolve lagu berikutnya"
              onClick={() => setPreResolve(!preResolve)}
              className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ${
                preResolve ? 'bg-accent' : 'bg-elevated-2'
              }`}
            >
              <span
                className={`h-5 w-5 rounded-full bg-ink transition-transform duration-200 ease-soft ${
                  preResolve ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>
      )}

      {tab === 'appearance' && (
        <div className="space-y-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">Tampilan</p>
            <h3 className="mt-2 text-2xl font-extrabold tracking-[-0.04em] text-ink">Warna &amp; Permukaan</h3>
            <p className="mt-2 text-sm leading-relaxed text-secondary">
              Pilih suasana antarmuka. Warna aksen tetap mengikuti sampul lagu yang sedang diputar.
            </p>
          </div>

          <ThemeSelector />

          <div className="rounded-2xl bg-panel p-4">
            <div>
              <h4 className="text-sm font-bold text-ink">Animasi Lirik</h4>
              <p className="mt-1 text-[11px] leading-relaxed text-secondary">
                Koreografi yang sama dipakai di lirik tersemat, layar penuh, dan panel Now Playing.
                Reduced-motion otomatis memakai Calm.
              </p>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {LYRIC_MOTION_OPTIONS.map((option) => {
                const selected = lyricMotion === option.id
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setLyricMotion(option.id)}
                    className={`rounded-xl p-3 text-left transition-colors duration-200 ${
                      selected ? 'bg-accent/15' : 'bg-elevated hover:bg-hover'
                    }`}
                  >
                    <span className={`block text-xs font-extrabold ${selected ? 'text-accent' : 'text-ink'}`}>
                      {option.title}
                    </span>
                    <span className="mt-1 block text-[10px] leading-relaxed text-secondary">{option.desc}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={openShortcutGuide}
            className="flex w-full items-center justify-between gap-3 rounded-2xl bg-panel px-4 py-3 text-left transition-colors duration-200 hover:bg-elevated"
          >
            <span className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent/15 text-accent">
                <KeyboardIcon className="h-4 w-4" />
              </span>
              <span>
                <span className="block text-sm font-bold text-ink">Daftar Pintasan</span>
                <span className="mt-0.5 block text-[11px] text-secondary">Ctrl + / untuk membuka kapan saja</span>
              </span>
            </span>
            <span className="rounded-full bg-elevated px-2 py-1 text-[10px] font-bold text-secondary">?</span>
          </button>
        </div>
      )}

      {tab === 'equalizer' && (
        <div className="space-y-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">Pemutar</p>
            <h3 className="mt-2 text-2xl font-extrabold tracking-[-0.04em] text-ink">Equalizer</h3>
            <p className="mt-2 text-sm leading-relaxed text-secondary">
              Preset dan lima band slider memakai kontrol yang sama dengan halaman Pengaturan.
            </p>
          </div>
          <EqualizerControl />
        </div>
      )}

      {tab === 'timer' && (
        <div className="space-y-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">Pemutar</p>
            <h3 className="mt-2 text-2xl font-extrabold tracking-[-0.04em] text-ink">Timer Tidur</h3>
            <p className="mt-2 text-sm leading-relaxed text-secondary">
              Pilih durasi atau hentikan pemutaran setelah lagu berakhir.
            </p>
          </div>
          <SleepTimerControl />
        </div>
      )}

      {tab === 'lyrics' && (
        <div className="space-y-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">Desktop</p>
            <h3 className="mt-2 text-2xl font-extrabold tracking-[-0.04em] text-ink">Floating Lyrics</h3>
            <p className="mt-2 text-sm leading-relaxed text-secondary">
              Atur jendela lirik yang selalu di atas game atau aplikasi lain. Perubahan langsung terlihat di overlay.
            </p>
          </div>
          <FloatingLyricsSettings />
        </div>
      )}

      {tab === 'account' && (
        <div className="space-y-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">Akun</p>
            <h3 className="mt-2 text-2xl font-extrabold tracking-[-0.04em] text-ink">Akun &amp; Sinkronisasi</h3>
            <p className="mt-2 text-sm leading-relaxed text-secondary">Gabungkan aktivitas mendengar di PC dan Android dengan akun soniv.</p>
          </div>
          <div className="rounded-2xl bg-panel p-4">
            {auth.status === 'authenticated' ? (
              <>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-ink">{auth.profile?.displayName || auth.email || 'Akun soniv'}</p>
                    <p className="mt-1 text-[11px] text-secondary">{auth.email}</p>
                  </div>
                  {auth.profile?.role === 'developer' && (
                    <span className="rounded-full bg-accent/15 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-accent">DEV</span>
                  )}
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" onClick={() => void syncNow('manual')} className="inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-xs font-bold text-canvas transition-transform duration-200 hover:scale-[1.02]">
                    <SyncIcon className="kinetic-icon kinetic-sync h-4 w-4" /> Sinkronkan Sekarang
                  </button>
                  <button type="button" onClick={() => { void auth.signOut(); useActivityStore.getState().clearForSignOut() }} className="rounded-full bg-elevated px-4 py-2.5 text-xs font-bold text-secondary hover:bg-hover hover:text-ink">Keluar Akun</button>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm font-bold text-ink">Mode tamu aktif</p>
                <p className="mt-1 text-[11px] leading-relaxed text-secondary">Masuk untuk menggabungkan aktivitas mendengar PC dan Android. Tanpa akun, semua tetap berjalan lokal.</p>
                <button type="button" onClick={onOpenAuth} className="mt-4 rounded-full bg-accent px-4 py-2.5 text-xs font-bold text-canvas transition-transform duration-200 hover:scale-[1.02]">Masuk / Gabungkan Aktivitas PC &amp; HP</button>
              </>
            )}
          </div>
          <div className="rounded-2xl bg-panel p-4 text-[11px] text-secondary">
            <p>Status sinkronisasi: <span className="font-bold text-ink">{auth.syncStatus}</span></p>
            <p className="mt-1">Terakhir sinkron: <span className="font-bold text-ink">{auth.lastSyncedAt ? new Date(auth.lastSyncedAt).toLocaleString() : 'Belum pernah'}</span></p>
            <p className="mt-1">Antrian belum tersinkron: <span className="font-bold text-ink">{auth.unsyncedCount}</span></p>
            {auth.syncError && <p className="mt-2 text-accent">{auth.syncError}</p>}
          </div>
        </div>
      )}

      {tab === 'about' && (
        <div className="space-y-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">Aplikasi</p>
            <h3 className="mt-2 text-2xl font-extrabold tracking-[-0.04em] text-ink">Pembaruan &amp; Tentang</h3>
            <p className="mt-2 text-sm leading-relaxed text-secondary">
              soniv memeriksa rilis desktop dari repo GitHub terpisah tanpa mengubah tautan APK Android.
            </p>
          </div>

          <div className="rounded-xl bg-elevated p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold text-ink">Versi Desktop</h4>
                <p className="mt-1 text-[11px] leading-relaxed text-secondary">
                  {!isDesktopApp
                    ? 'Pemeriksaan pembaruan hanya tersedia di aplikasi desktop.'
                    : update.status === 'checking'
                      ? 'Memeriksa rilis terbaru…'
                      : update.status === 'available'
                        ? `Versi v${update.latestVersion} tersedia. Versi terpasang ${update.currentVersion}.`
                        : update.status === 'current'
                          ? `Versi ${update.currentVersion} sudah terbaru.`
                          : update.status === 'unpublished'
                            ? 'Belum ada rilis desktop yang dipublikasikan. Versi terpasang tetap dapat dipakai.'
                            : update.status === 'error'
                              ? 'Tidak dapat memeriksa GitHub saat ini. Buka halaman rilis untuk memeriksa manual.'
                              : 'Pemeriksaan belum berjalan.'}
                </p>
              </div>
              {update.status === 'available' && (
                <span className="rounded-full bg-accent-dim px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-accent">
                  Tersedia
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setReleaseError('')
                void openExternalUrl(update.url).catch((reason: unknown) => {
                  setReleaseError(reason instanceof Error ? reason.message : 'Tautan tidak dapat dibuka.')
                })
              }}
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-elevated px-4 py-2.5 text-xs font-bold text-secondary transition-colors duration-200 hover:bg-hover hover:text-ink"
            >
              <DownloadIcon className="kinetic-icon kinetic-download h-4 w-4" />
              Buka halaman rilis
            </button>
            {releaseError && (
              <p className="mt-2 text-[11px] leading-relaxed text-accent" role="alert">{releaseError}</p>
            )}
          </div>

          <div className="flex items-start justify-between gap-4 rounded-xl bg-elevated p-4">
            <div>
              <h4 className="text-sm font-bold text-ink">Discord Rich Presence</h4>
              <p className="mt-1 text-[11px] leading-relaxed text-secondary">
                Tampilkan lagu yang sedang diputar di profil Discord. Hanya aktif di aplikasi desktop dan tidak mengganggu pemutaran bila Discord tertutup.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={discordRpcEnabled}
              aria-label="Discord Rich Presence"
              onClick={() => setDiscordRpcEnabled(!discordRpcEnabled)}
              className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ${
                discordRpcEnabled ? 'bg-accent' : 'bg-elevated-2'
              }`}
            >
              <span
                className={`h-5 w-5 rounded-full bg-ink transition-transform duration-200 ease-soft ${
                  discordRpcEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="rounded-xl bg-elevated p-4">
            <h4 className="text-sm font-bold text-ink">Lisensi &amp; pihak ketiga</h4>
            <p className="mt-1 text-[11px] leading-relaxed text-secondary">
              Kode sumber soniv dirilis dengan lisensi MIT. Runtime Node.js, Tauri, React, Vite, Framer Motion, Zustand, dan Lucide memakai lisensi MIT/ISC masing-masing. Teks lengkap, notice Node.js, dan disclaimer konten media pihak ketiga tersedia di <span className="font-semibold text-ink">THIRD_PARTY_LICENSES.txt</span> pada folder instalasi.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              const next = devTap + 1
              setDevTap(next)
              if (next >= 7) {
                setDevTap(0)
                onOpenDeveloper?.()
              }
            }}
            className="text-left text-[10px] leading-relaxed text-muted transition-colors duration-200 hover:text-secondary"
          >
            soniv v1.0.0 • dibuat untuk desktop dan web. APK Android tetap memakai kanal rilis lama.
          </button>
        </div>
      )}

      {tab === 'collection' && (
        <div className="space-y-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">Lokal</p>
            <h3 className="mt-2 text-2xl font-extrabold tracking-[-0.04em] text-ink">Koleksi &amp; Data</h3>
            <p className="mt-2 text-sm leading-relaxed text-secondary">
              Simpan atau pulihkan koleksi, lalu bersihkan data lokal bila diperlukan.
            </p>
          </div>

          <div className="rounded-xl bg-elevated p-4">
            <h4 className="text-sm font-bold text-ink">Cadangkan Koleksi</h4>
            <p className="mt-2 text-[11px] leading-relaxed text-secondary">
              Simpan Lagu Disukai, playlist lokal dan impor, riwayat, serta artis yang diikuti dalam satu berkas JSON.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={exportBackup}
                className="inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-xs font-bold text-canvas transition-transform duration-200 hover:scale-[1.02]"
              >
                <DownloadIcon className="kinetic-icon kinetic-download h-4 w-4" />
                Ekspor backup
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-full bg-elevated px-4 py-2.5 text-xs font-bold text-secondary transition-colors duration-200 hover:bg-hover hover:text-ink"
              >
                <ImportIcon className="h-4 w-4" />
                Impor backup
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                aria-label="Berkas backup JSON"
                className="hidden"
                onChange={(event) => {
                  void importBackup(event.target.files?.[0])
                  event.target.value = ''
                }}
              />
            </div>
            {message && <p className="mt-3 text-xs font-semibold text-accent">{message}</p>}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-elevated p-4">
            <div>
              <h4 className="text-sm font-bold text-ink">Riwayat Lokal</h4>
              <p className="mt-1 text-[11px] text-secondary">{historyCount} lagu tersimpan di perangkat ini.</p>
            </div>
            <button
              type="button"
              onClick={clearHistory}
              disabled={historyCount === 0}
              className="inline-flex items-center gap-2 rounded-full bg-elevated px-4 py-2.5 text-xs font-bold text-secondary transition-colors duration-200 hover:bg-hover hover:text-ink disabled:opacity-50"
            >
              <TrashIcon className="h-4 w-4" />
              Bersihkan riwayat
            </button>
          </div>
        </div>
      )}
    </DiscordModal>
  )
}
