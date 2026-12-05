import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import type { AudioQuality } from '../../../shared/types'
import { useDesktopUpdate } from '../hooks/useDesktopUpdate'
import { isDesktopApp } from '../lib/api'
import { openExternalUrl } from '../lib/external'
import { qualityDetails } from '../lib/format'
import { openShortcutGuide } from '../lib/modalEvents'
import { usePlayerStore, type CollectionBackup } from '../store/playerStore'
import { CheckIcon, DownloadIcon, ImportIcon, InfoIcon, KeyboardIcon, TrashIcon } from '../components/AppIcons'
import AudioControls from '../components/AudioControls'
import FloatingLyricsSettings from '../components/FloatingLyricsSettings'
import ThemeSelector from '../components/ThemeSelector'

const OPTIONS: Array<{ id: AudioQuality; title: string; extra: string }> = [
  { id: 'standard', title: 'Standar Stabil (~3–4 MB/lagu)', extra: 'Jernih dan aman untuk koneksi stabil.' },
  { id: 'saver', title: 'Hemat Data (~1,8 MB/lagu)', extra: 'Paling ringan untuk kuota terbatas.' },
]

export default function SettingsPage() {
  const quality = usePlayerStore((state) => state.quality)
  const setQuality = usePlayerStore((state) => state.setQuality)
  const preResolve = usePlayerStore((state) => state.preResolve)
  const setPreResolve = usePlayerStore((state) => state.setPreResolve)
  const discordRpcEnabled = usePlayerStore((state) => state.discordRpcEnabled)
  const setDiscordRpcEnabled = usePlayerStore((state) => state.setDiscordRpcEnabled)
  const historyCount = usePlayerStore((state) => state.history.length)
  const clearHistory = usePlayerStore((state) => state.clearHistory)
  const fileRef = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState('')
  const [releaseError, setReleaseError] = useState('')
  const location = useLocation()
  const update = useDesktopUpdate()

  useEffect(() => {
    const id = location.hash.slice(1)
    if (!id) return
    const target = document.getElementById(id)
    if (!target) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const timer = window.setTimeout(() => {
      target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
    }, 80)
    return () => window.clearTimeout(timer)
  }, [location.hash])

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

  return (
    <div className="mx-auto max-w-3xl px-6 pb-12 pt-8">
      <p className="soniv-text-eyebrow text-muted">Player</p>
      <h1 className="soniv-text-display mt-1">Pengaturan</h1>

      <section className="mt-7">
        <h2 className="text-xl font-bold tracking-[-0.03em]">Kualitas Audio Desktop</h2>
        <p className="mt-1 text-sm text-secondary">Pilih aliran audio yang paling nyaman untuk perangkatmu.</p>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {OPTIONS.map((option) => {
            const details = qualityDetails(option.id)
            const selected = quality === option.id
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setQuality(option.id)}
                className={`relative rounded-2xl p-5 text-left transition-colors duration-200 ${
                  selected ? 'bg-elevated' : 'bg-panel hover:bg-elevated'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-extrabold">{option.title}</h3>
                    <p className="mt-2 text-sm font-bold text-accent">{details.size}</p>
                  </div>
                  {selected && (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent text-canvas">
                      <CheckIcon className="h-3.5 w-3.5" />
                    </span>
                  )}
                </div>
                <p className="mt-3 text-xs leading-relaxed text-secondary">{option.extra}</p>
                <p className="mt-3 text-[11px] text-muted">Codec {details.codec} • audio-only</p>
              </button>
            )
          })}
        </div>
      </section>

      <section id="tampilan" className="mt-7 scroll-mt-24">
        <h2 className="soniv-text-section">Tampilan</h2>
        <p className="mt-1 text-sm text-secondary">
          Pilih suasana antarmuka. Warna aksen dan latar mesh mengikuti sampul lagu aktif.
        </p>
        <div className="mt-4">
          <ThemeSelector />
        </div>
        <button
          type="button"
          onClick={openShortcutGuide}
          className="mt-3 flex w-full items-center justify-between gap-3 rounded-2xl bg-panel px-4 py-3 text-left transition-colors duration-200 hover:bg-elevated"
        >
          <span className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-dim text-accent">
              <KeyboardIcon className="h-4 w-4" />
            </span>
            <span>
              <span className="block text-sm font-bold">Daftar Pintasan</span>
              <span className="mt-0.5 block text-[11px] text-secondary">Ctrl + / atau tombol ? di pengaturan</span>
            </span>
          </span>
          <span className="rounded-full bg-elevated px-2.5 py-1 text-[11px] font-bold text-secondary">?</span>
        </button>
      </section>

      <section id="audio" className="mt-7 scroll-mt-24">
        <h2 className="soniv-text-section">Audio Lanjutan</h2>
        <p className="mt-1 text-sm text-secondary">Crossfade, equalizer, dan timer tidur mengikuti pemutar desktop.</p>
        <div className="mt-4">
          <AudioControls />
        </div>
      </section>

      {isDesktopApp && (
        <section id="lirik" className="mt-7 scroll-mt-24">
          <h2 className="soniv-text-section">Floating Lyrics</h2>
          <p className="mt-1 text-sm text-secondary">
            Pilih template, warna, font, transparansi, dan ukuran lirik yang selalu di atas game atau aplikasi lain.
          </p>
          <div className="mt-4">
            <FloatingLyricsSettings />
          </div>
        </section>
      )}

      <section id="tentang" className="mt-7 scroll-mt-24 rounded-2xl bg-panel p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-dim text-accent">
            <InfoIcon className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-extrabold">Pembaruan &amp; Tentang</h2>
            <p className="mt-2 text-sm leading-relaxed text-secondary">
              {!isDesktopApp
                ? 'Pemeriksaan pembaruan desktop hanya tersedia di aplikasi desktop.'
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
              <DownloadIcon className="h-4 w-4" />
              Buka halaman rilis
            </button>
            {releaseError && (
              <p className="mt-2 text-[11px] leading-relaxed text-accent" role="alert">{releaseError}</p>
            )}
          </div>
        </div>

        <div className="mt-4 flex items-start justify-between gap-5 rounded-xl bg-elevated p-4">
          <div>
            <h3 className="text-sm font-bold">Discord Rich Presence</h3>
            <p className="mt-1 text-[11px] leading-relaxed text-secondary">
              Tampilkan lagu yang sedang diputar di profil Discord. Hanya aktif di aplikasi desktop.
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
      </section>

      <section className="mt-7 rounded-2xl bg-panel p-5">
        <div className="flex items-start justify-between gap-5">
          <div>
            <h2 className="text-base font-extrabold">Pre-resolve Lagu Berikutnya</h2>
            <p className="mt-2 text-sm leading-relaxed text-secondary">
              Siapkan tautan audio lagu berikutnya 15 detik sebelum selesai. Hanya metadata yang disiapkan, tanpa mengunduh audio lebih awal.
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
      </section>

      <section className="mt-7 rounded-2xl bg-panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-extrabold">Riwayat Lokal</h2>
            <p className="mt-2 text-sm text-secondary">{historyCount} lagu tersimpan di perangkat ini.</p>
          </div>
          <button
            type="button"
            onClick={clearHistory}
            disabled={historyCount === 0}
            className="flex items-center gap-2 rounded-full bg-elevated px-4 py-2.5 text-xs font-bold text-secondary transition-colors duration-200 hover:bg-hover hover:text-ink disabled:opacity-50"
          >
            <TrashIcon className="h-4 w-4" />
            Bersihkan riwayat
          </button>
        </div>
      </section>

      <section className="mt-7 rounded-2xl bg-panel p-5">
        <h2 className="text-base font-extrabold">Cadangkan Koleksi</h2>
        <p className="mt-2 text-sm leading-relaxed text-secondary">
          Simpan atau pulihkan Lagu Disukai, playlist lokal, playlist impor, riwayat, dan artis yang diikuti dalam satu berkas JSON.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportBackup}
            className="flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-xs font-bold text-canvas transition-transform duration-200 hover:scale-[1.02]"
          >
            <DownloadIcon className="h-4 w-4" />
            Ekspor backup
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex items-center gap-2 rounded-full bg-elevated px-4 py-2.5 text-xs font-bold text-secondary transition-colors duration-200 hover:bg-hover hover:text-ink"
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
      </section>

      <p className="mt-8 text-xs leading-relaxed text-muted">
        Lagu Disukai, playlist, riwayat, volume, dan kualitas disimpan di browser. Susunan ini siap disambungkan ke akun saat layanan akun tersedia.
      </p>
    </div>
  )
}
