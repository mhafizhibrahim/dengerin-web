import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ApiTrack, OfflineEntry, OfflineState } from '../../../shared/types'
import { deleteOfflineEntry, fetchOfflineState, isDesktopApp } from '../lib/api'
import { formatSize, formatTime } from '../lib/format'
import { usePlayerStore } from '../store/playerStore'
import { TrackTable } from '../components/Media'
import { DownloadIcon, PlayIcon, SpinnerIcon, TrashIcon } from '../components/AppIcons'

function entryToTrack(entry: OfflineEntry): ApiTrack {
  return {
    id: entry.id,
    videoId: entry.id,
    title: entry.title,
    artist: entry.artist || 'Artis tidak dikenal',
    artists: entry.artist ? entry.artist.split(/\s*,\s*/).filter(Boolean) : [],
    duration: Math.max(0, Math.round(entry.duration)),
    thumbnail: '',
    offlineReady: true,
    source: 'offline',
    format: entry.format,
  }
}

export default function DownloadsPage() {
  const [state, setState] = useState<OfflineState | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const playQueue = usePlayerStore((store) => store.playQueue)
  const markOfflineTracks = usePlayerStore((store) => store.markOfflineTracks)

  const apply = useCallback((next: OfflineState) => {
    setState(next)
    markOfflineTracks(next.entries.map((entry) => entry.id))
  }, [markOfflineTracks])

  const load = useCallback((signal?: AbortSignal) => {
    if (!isDesktopApp) return
    fetchOfflineState(signal)
      .then((next) => {
        if (signal?.aborted) return
        apply(next)
        setError('')
      })
      .catch((reason: unknown) => {
        if (signal?.aborted) return
        if (reason instanceof DOMException && reason.name === 'AbortError') return
        setError(reason instanceof Error ? reason.message : 'Cache offline tidak dapat dimuat.')
      })
  }, [apply])

  useEffect(() => {
    if (!isDesktopApp) return
    const controller = new AbortController()
    load(controller.signal)
    const timer = window.setInterval(() => {
      if (!controller.signal.aborted) load(controller.signal)
    }, 2500)
    return () => {
      controller.abort()
      window.clearInterval(timer)
    }
  }, [load])

  const tracks = useMemo(() => (state?.entries ?? []).map(entryToTrack), [state])
  const activeJobs = (state?.jobs ?? []).filter((job) => job.status === 'queued' || job.status === 'running')

  const remove = async (id: string) => {
    if (busy) return
    setBusy(id)
    try {
      apply(await deleteOfflineEntry(id))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unduhan tidak dapat dihapus.')
    } finally {
      setBusy('')
    }
  }

  if (!isDesktopApp) {
    return (
      <div className="px-6 py-12">
        <p className="text-sm leading-relaxed text-secondary">
          Unduhan offline tersedia di aplikasi desktop soniv. Cache disimpan lokal dan tidak diunggah ke server.
        </p>
      </div>
    )
  }

  return (
    <div className="pb-12">
      <header className="relative overflow-hidden bg-gradient-to-br from-[#132A4A] via-[#0E1A2A] to-transparent px-6 pb-6 pt-8">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/70">Tanpa Jaringan</p>
        <h1 className="mt-2 text-4xl font-extrabold tracking-[-0.05em] text-white md:text-5xl">Unduhan Offline</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/75">
          Lagu yang diunduh disimpan sebagai berkas audio di perangkat dan diputar lewat Range HTTP. Saat jaringan
          putus, soniv memakai cache ini lebih dulu.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => { if (tracks.length) playQueue(tracks, 0, { name: 'Unduhan Offline', path: '/app/downloads' }) }}
            className="flex items-center gap-2 rounded-full bg-[#25F16B] px-5 py-2.5 text-sm font-extrabold text-black shadow-[0_8px_20px_rgba(0,0,0,0.35)] transition-transform duration-200 hover:scale-[1.03] active:scale-95"
          >
            <PlayIcon className="h-4 w-4" />
            Putar Semua
          </button>
          <span className="text-[11px] font-semibold text-white/70">
            {tracks.length} lagu • {formatSize(state?.totalBytes ?? 0)}
          </span>
        </div>
      </header>

      <div className="px-6 pt-4">
        {error && <p className="mb-4 rounded-xl bg-elevated p-4 text-sm text-secondary">{error}</p>}

        {activeJobs.length > 0 && (
          <div className="mb-5 space-y-2">
            {activeJobs.map((job) => (
              <div key={job.id} className="rounded-xl bg-panel p-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <SpinnerIcon className="h-4 w-4 shrink-0 animate-spin text-accent" />
                    <p className="truncate text-xs font-bold text-ink">{job.title}</p>
                  </div>
                  <span className="shrink-0 text-[10px] font-bold text-secondary">
                    {job.status === 'queued' ? 'Menunggu' : `${Math.round(job.progress * 100)}%`}
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-elevated">
                  <div
                    className="h-full rounded-full bg-accent transition-[width] duration-300"
                    style={{ width: `${Math.max(4, Math.round(job.progress * 100))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {!state && !error && <p className="py-8 text-sm text-secondary">Memuat cache offline…</p>}

        {state && tracks.length === 0 && (
          <div className="rounded-2xl bg-panel p-8 text-center">
            <DownloadIcon className="mx-auto h-8 w-8 text-secondary" />
            <h2 className="mt-3 text-lg font-extrabold text-ink">Belum ada unduhan</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-secondary">
              Buka menu titik tiga pada lagu mana pun lalu pilih “Unduh untuk Offline”.
            </p>
          </div>
        )}

        {tracks.length > 0 && (
          <>
            <div className="mb-3 flex flex-wrap gap-2">
              {(state?.entries ?? []).map((entry) => (
                <span key={entry.id} className="flex items-center gap-2 rounded-full bg-elevated px-3 py-1.5 text-[10px] text-secondary">
                  <span className="font-bold text-ink">{entry.format}</span>
                  <span>{formatSize(entry.size)}</span>
                  <span>{formatTime(entry.duration)}</span>
                  <button
                    type="button"
                    aria-label={`Hapus unduhan ${entry.title}`}
                    disabled={busy === entry.id}
                    onClick={() => void remove(entry.id)}
                    className="transition-colors duration-200 hover:text-ink disabled:opacity-50"
                  >
                    <TrashIcon className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>
            <TrackTable tracks={tracks} context={tracks} emptyLabel="Belum ada unduhan." />
          </>
        )}
      </div>
    </div>
  )
}
