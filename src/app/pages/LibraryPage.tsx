import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ApiTrack, LocalLibrary } from '../../../shared/types'
import { addLocalRoot, fetchLocalLibrary, isDesktopApp, localTrackToApiTrack, removeLocalRoot, rescanLocalLibrary } from '../lib/api'
import { pickMusicFolder } from '../lib/desktop'
import { formatSize } from '../lib/format'
import { usePlayerStore } from '../store/playerStore'
import { TrackTable } from '../components/Media'
import { DownloadIcon, LibraryIcon, PlayIcon, PlusIcon, SpinnerIcon, TrashIcon } from '../components/AppIcons'

type LocalFilter = 'all' | 'lossless' | 'hires'

const FILTERS: Array<{ id: LocalFilter; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'lossless', label: 'Lossless' },
  { id: 'hires', label: 'Hi-Res' },
]

export default function LibraryPage() {
  const [library, setLibrary] = useState<LocalLibrary | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<LocalFilter>('all')
  const playQueue = usePlayerStore((state) => state.playQueue)

  const load = useCallback((signal?: AbortSignal) => {
    if (!isDesktopApp) {
      setLoading(false)
      return
    }
    setLoading(true)
    fetchLocalLibrary(signal)
      .then((data) => {
        if (signal?.aborted) return
        setLibrary(data)
        setError('')
        setLoading(false)
      })
      .catch((reason: unknown) => {
        if (signal?.aborted) return
        if (reason instanceof DOMException && reason.name === 'AbortError') return
        setError(reason instanceof Error ? reason.message : 'Perpustakaan lokal tidak dapat dimuat.')
        setLoading(false)
      })
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal)
    return () => controller.abort()
  }, [load])

  const tracks = useMemo<ApiTrack[]>(() => {
    if (!library) return []
    return library.tracks.map(localTrackToApiTrack)
  }, [library])

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return tracks.filter((track) => {
      if (filter === 'lossless' && !track.lossless) return false
      if (filter === 'hires' && !track.hiRes) return false
      if (!needle) return true
      return `${track.title} ${track.artist} ${track.album ?? ''}`.toLowerCase().includes(needle)
    })
  }, [tracks, query, filter])

  const losslessCount = tracks.filter((track) => track.lossless).length
  const hiResCount = tracks.filter((track) => track.hiRes).length
  const totalSize = library?.tracks.reduce((sum, track) => sum + track.size, 0) ?? 0

  const addFolder = async () => {
    if (!isDesktopApp || busy) return
    try {
      const folder = await pickMusicFolder()
      if (!folder) return
      setBusy('add')
      setError('')
      const data = await addLocalRoot(folder)
      setLibrary(data)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Folder tidak dapat ditambahkan.')
    } finally {
      setBusy('')
    }
  }

  const rescan = async () => {
    if (busy) return
    setBusy('scan')
    setError('')
    try {
      setLibrary(await rescanLocalLibrary())
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Pemindaian gagal.')
    } finally {
      setBusy('')
    }
  }

  const forgetRoot = async (folder: string) => {
    if (busy) return
    setBusy(folder)
    try {
      setLibrary(await removeLocalRoot(folder))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Folder tidak dapat dihapus.')
    } finally {
      setBusy('')
    }
  }

  if (!isDesktopApp) {
    return (
      <div className="px-6 py-12">
        <p className="text-sm leading-relaxed text-secondary">
          Perpustakaan lokal tersedia di aplikasi desktop soniv. Di web, semua lagu diputar dari katalog online.
        </p>
      </div>
    )
  }

  return (
    <div className="pb-12">
      <header className="relative overflow-hidden bg-gradient-to-br from-[#123B25] via-[#0E2016] to-transparent px-6 pb-6 pt-8">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/70">Perpustakaan Lokal</p>
        <h1 className="mt-2 text-4xl font-extrabold tracking-[-0.05em] text-white md:text-5xl">Musik di Perangkat</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/75">
          Pindai folder FLAC, WAV, ALAC, AIFF, M4A, MP3, atau OGG. Audio diputar langsung dengan Range HTTP tanpa disalin
          ke memori dan tanpa diunggah ke mana pun.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => { if (shown.length) playQueue(shown, 0, { name: 'Perpustakaan Lokal', path: '/app/library' }) }}
            className="flex items-center gap-2 rounded-full bg-[#25F16B] px-5 py-2.5 text-sm font-extrabold text-black shadow-[0_8px_20px_rgba(0,0,0,0.35)] transition-transform duration-200 hover:scale-[1.03] active:scale-95"
          >
            <PlayIcon className="h-4 w-4" />
            Putar Semua
          </button>
          <button
            type="button"
            onClick={() => void addFolder()}
            disabled={Boolean(busy)}
            className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2.5 text-sm font-bold text-white transition-colors duration-200 hover:bg-white/20 disabled:opacity-50"
          >
            <PlusIcon className="h-4 w-4" />
            {busy === 'add' ? 'Memindai…' : 'Tambah Folder'}
          </button>
          <button
            type="button"
            onClick={() => void rescan()}
            disabled={Boolean(busy)}
            className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2.5 text-sm font-bold text-white transition-colors duration-200 hover:bg-white/20 disabled:opacity-50"
          >
            {busy === 'scan' ? <SpinnerIcon className="h-4 w-4 animate-spin" /> : <LibraryIcon className="h-4 w-4" />}
            Pindai Ulang
          </button>
        </div>
        <div className="mt-4 flex flex-wrap gap-4 text-[11px] font-semibold text-white/70">
          <span>{tracks.length} lagu</span>
          <span>{losslessCount} lossless</span>
          <span>{hiResCount} hi-res</span>
          <span>{formatSize(totalSize)}</span>
        </div>
      </header>

      <div className="px-6 pt-4">
        {loading && <p className="py-8 text-sm text-secondary">Memuat perpustakaan…</p>}
        {!loading && error && (
          <div className="rounded-xl bg-elevated p-4 text-sm text-secondary">
            {error}
            <button type="button" onClick={() => load()} className="ml-2 font-bold text-accent hover:underline">
              Coba lagi
            </button>
          </div>
        )}

        {library && library.roots.length > 0 && (
          <div className="mb-4 flex flex-wrap gap-2">
            {library.roots.map((root) => (
              <span key={root} className="flex max-w-full items-center gap-2 rounded-full bg-elevated px-3 py-1.5 text-[11px] text-secondary">
                <LibraryIcon className="h-3.5 w-3.5 shrink-0 text-accent" />
                <span className="truncate">{root}</span>
                <button
                  type="button"
                  aria-label={`Hapus folder ${root}`}
                  onClick={() => void forgetRoot(root)}
                  disabled={Boolean(busy)}
                  className="text-secondary transition-colors duration-200 hover:text-ink disabled:opacity-50"
                >
                  <TrashIcon className="h-3.5 w-3.5" />
                </button>
              </span>
            ))}
          </div>
        )}

        {library && !library.roots.length && !loading && (
          <div className="rounded-2xl bg-panel p-8 text-center">
            <DownloadIcon className="mx-auto h-8 w-8 text-secondary" />
            <h2 className="mt-3 text-lg font-extrabold text-ink">Belum ada folder musik</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-secondary">
              Tambahkan folder berisi berkas audio. Pemindaian membaca tag metadata dan sampul tanpa mengubah berkas asli.
            </p>
          </div>
        )}

        {library && library.roots.length > 0 && (
          <>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Cari judul, artis, atau album"
                aria-label="Cari di perpustakaan lokal"
                className="h-9 min-w-0 flex-1 rounded-full bg-elevated px-4 text-xs text-ink placeholder:text-secondary focus:outline-none focus:ring-1 focus:ring-accent/60 sm:max-w-sm"
              />
              {FILTERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={filter === item.id}
                  onClick={() => setFilter(item.id)}
                  className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors duration-200 ${
                    filter === item.id ? 'bg-accent text-canvas' : 'bg-elevated text-secondary hover:text-ink'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <TrackTable
              tracks={shown}
              context={shown}
              emptyLabel={library.scanning ? 'Pemindaian masih berjalan…' : 'Tidak ada lagu yang cocok.'}
            />
          </>
        )}
      </div>
    </div>
  )
}
