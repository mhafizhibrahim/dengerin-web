import { useEffect, useMemo, useState } from 'react'
import { Disc3, Heart, Moon, Music2, Repeat, Sparkles, Timer } from 'lucide-react'
import DiscordModal from './DiscordModal'
import SortPopover, { type SortPopoverOption } from './SortPopover'
import { useAuthStore } from '../store/authStore'
import { useActivityStore } from '../store/activityStore'
import { getAppNow, useDevStore, type WrappedPersonaId } from '../store/devStore'
import { firebaseConfigured, firebaseTarget } from '../lib/firebase'
import { getWrappedYear } from '../lib/wrappedSeason'
import { fetchBackendHealth, isDesktopApp, type BackendHealth } from '../lib/api'
import {
  getBackendStatus,
  onBackendStatus,
  openBackendLog,
  restartBackend,
  type BackendStatus,
} from '../lib/desktop'
import { getPersistenceHealth, subscribePersistenceHealth } from '../lib/persistenceHealth'
import { clearRuntimeErrors, getRuntimeErrors, subscribeRuntimeErrors, type RuntimeErrorEntry } from '../lib/runtimeErrors'
import {
  getConnectPollingStatus,
  subscribeConnectPolling,
  type ConnectPollingStatus,
} from '../player/connectPolling'

type Tab = 'time' | 'mock' | 'sync' | 'diag'
const TABS = [
  { id: 'time' as const, label: 'Time Machine' },
  { id: 'mock' as const, label: 'Mock Data' },
  { id: 'sync' as const, label: 'Sync Inspector' },
  { id: 'diag' as const, label: 'System Diagnostics' },
]

const PERSONAS: Array<{ id: WrappedPersonaId | ''; label: string }> = [
  { id: '', label: 'Otomatis' },
  { id: 'night-explorer', label: 'Penjelajah Tengah Malam' },
  { id: 'loyalist', label: 'Si Paling Setia' },
  { id: 'repeater', label: 'Pengulang Lagu Favorit' },
  { id: 'marathoner', label: 'Maraton Musik' },
  { id: 'lossless-collector', label: 'Kolektor Audio Jernih' },
  { id: 'mood-traveler', label: 'Penikmat Lintas Suasana' },
]

const PERSONA_ICONS = {
  '': Sparkles,
  'night-explorer': Moon,
  loyalist: Heart,
  repeater: Repeat,
  marathoner: Timer,
  'lossless-collector': Disc3,
  'mood-traveler': Music2,
} as const

const PERSONA_OPTIONS: readonly SortPopoverOption<WrappedPersonaId | ''>[] = PERSONAS.map((persona) => ({
  value: persona.id,
  label: persona.label,
  icon: PERSONA_ICONS[persona.id],
}))

const TIME_PRESETS: Array<{ label: string; month: number; day: number }> = [
  { label: '15 Desember', month: 12, day: 15 },
  { label: '1 Januari', month: 1, day: 1 },
  { label: '15 Juni', month: 6, day: 15 },
]

export default function DeveloperPanelModal({ open, onClose, onOpenWrapped }: { open: boolean; onClose: () => void; onOpenWrapped: (year?: number) => void }) {
  const [tab, setTab] = useState<Tab>('time')
  const [busy, setBusy] = useState('')
  const [status, setStatus] = useState('')
  const [diagBusy, setDiagBusy] = useState('')
  const [backend, setBackend] = useState<BackendStatus | null>(null)
  const [backendHealth, setBackendHealth] = useState<BackendHealth | null>(null)
  const [runtimeErrors, setRuntimeErrors] = useState<RuntimeErrorEntry[]>(() => getRuntimeErrors())
  const [persistenceHealth, setPersistenceHealth] = useState(() => getPersistenceHealth())
  const [connectPolling, setConnectPolling] = useState<ConnectPollingStatus>(() => getConnectPollingStatus())
  const auth = useAuthStore()
  const events = useActivityStore((s) => s.events)
  const seedMock = useActivityStore((s) => s.seedMockEvents)
  const removeMock = useActivityStore((s) => s.removeMockEvents)
  const syncNow = useActivityStore((s) => s.syncNow)
  const dev = useDevStore()
  const isDevRole = auth.profile?.role === 'developer' && auth.status === 'authenticated'
  const canCloud = isDevRole && firebaseConfigured

  const counts = useMemo(() => {
    const real = events.filter((e) => !e.isMock).length
    const mock = events.length - real
    const pc = events.filter((e) => e.deviceType === 'pc').length
    const android = events.filter((e) => e.deviceType === 'android').length
    const unsynced = events.filter((e) => !e.synced).length
    return { real, mock, pc, android, unsynced }
  }, [events])

  useEffect(() => subscribeRuntimeErrors(setRuntimeErrors), [])

  useEffect(
    () => subscribePersistenceHealth(() => setPersistenceHealth(getPersistenceHealth())),
    [],
  )

  useEffect(
    () => subscribeConnectPolling(() => setConnectPolling(getConnectPollingStatus())),
    [],
  )

  useEffect(() => {
    if (!open || !isDesktopApp) return
    let active = true
    let unlisten: (() => void) | undefined

    const refresh = async () => {
      const [local, health] = await Promise.all([
        getBackendStatus().catch(() => null),
        fetchBackendHealth().catch(() => null),
      ])
      if (!active) return
      if (local) setBackend(local)
      setBackendHealth(health)
    }

    void refresh()
    void onBackendStatus((next) => {
      if (active) setBackend(next)
    })
      .then((fn) => {
        if (active) unlisten = fn
        else fn()
      })
      .catch(() => undefined)

    return () => {
      active = false
      unlisten?.()
    }
  }, [open])

  const cacheTotal = backendHealth?.caches
    ? Object.values(backendHealth.caches).reduce((sum, value) => sum + value, 0)
    : null

  const refreshDiagnostics = async () => {
    setDiagBusy('health')
    try {
      const [local, health] = await Promise.all([
        getBackendStatus().catch(() => null),
        fetchBackendHealth().catch(() => null),
      ])
      if (local) setBackend(local)
      setBackendHealth(health)
      setStatus(health
        ? `Health OK • ${health.service} ${health.version} • build ${health.buildId || '-'}`
        : 'Health backend tidak merespons.')
    } finally {
      setDiagBusy('')
    }
  }

  const restartLocalBackend = async () => {
    setDiagBusy('restart')
    setStatus('')
    try {
      const next = await restartBackend()
      setBackend(next)
      if (next.status === 'ready') {
        const health = await fetchBackendHealth().catch(() => null)
        setBackendHealth(health)
        setStatus('Backend lokal siap dipakai.')
      } else {
        setStatus(next.message)
      }
    } catch (error) {
      setStatus(`Muat ulang backend: ${error instanceof Error ? error.message : 'gagal'}`)
    } finally {
      setDiagBusy('')
    }
  }

  const run = async (label: string, fn: () => Promise<void> | void) => {
    setBusy(label); setStatus('')
    try { await fn(); } catch (e) { setStatus(`${label}: ${e instanceof Error ? e.message : 'gagal'}`) }
    finally { setBusy('') }
  }

  return (
    <DiscordModal open={open} onClose={onClose} title="Developer Panel" tabs={TABS} activeTab={tab} onTabChange={setTab} layoutId="soniv-dev-modal">
      {!isDevRole && <p className="mb-4 rounded-xl bg-elevated px-3 py-2 text-[11px] text-secondary">Mode <span className="font-bold text-ink">Lokal saja</span>. Aksi cloud aktif hanya saat login sebagai akun developer terverifikasi.</p>}
      {status && <p className="mb-4 text-xs font-semibold text-accent">{status}</p>}

      {tab === 'time' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-panel p-4">
            <p className="text-xs font-bold text-ink">Override Waktu Aplikasi</p>
            <p className="mt-1 text-[11px] text-secondary">Hanya memengaruhi musim/UI Wrapped, bukan timestamp event nyata.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <input type="datetime-local" value={dev.nowOverrideIso ? dev.nowOverrideIso.slice(0, 16) : ''} onChange={(e) => dev.setNowOverrideIso(e.target.value ? new Date(e.target.value).toISOString() : '')} className="rounded-xl bg-elevated px-3 py-2 text-xs text-ink" />
              {TIME_PRESETS.map((preset) => (
                <button key={preset.label} type="button" onClick={() => dev.setNowOverrideIso(new Date(`${new Date().getFullYear()}-${String(preset.month).padStart(2, '0')}-${String(preset.day).padStart(2, '0')}T10:00:00`).toISOString())} className="rounded-full bg-elevated px-3 py-2 text-[11px] font-bold text-secondary hover:text-ink">{preset.label}</button>
              ))}
              <button type="button" onClick={() => dev.resetNowOverride()} className="rounded-full bg-elevated px-3 py-2 text-[11px] font-bold text-secondary hover:text-ink">Reset Waktu</button>
            </div>
            <p className="mt-3 text-[11px] text-muted">getAppNow(): {getAppNow().toLocaleString()}</p>
          </div>
          <div className="rounded-2xl bg-panel p-4 space-y-3">
            <label className="flex items-center justify-between gap-3 text-sm text-ink"><span>Paksa Banner Wrapped</span><input type="checkbox" checked={dev.forceWrappedBanner} onChange={(e) => dev.setForceWrappedBanner(e.target.checked)} /></label>
            <div className="block text-sm text-ink">
              <span>Persona Override</span>
              <SortPopover
                value={dev.wrappedPersonaOverride}
                options={PERSONA_OPTIONS}
                onChange={(next) => dev.setWrappedPersonaOverride(next)}
                defaultValue=""
                label="Persona Override"
                width={280}
                fullWidth
                className="mt-2"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => { onOpenWrapped(getWrappedYear(getAppNow())); onClose() }} className="rounded-full bg-accent px-4 py-2 text-xs font-bold text-canvas">Buka Wrapped</button>
              {[0,1,2,3,4,5,6,7].map((i) => <button key={i} type="button" onClick={() => { dev.setWrappedOpenSlide(i); onOpenWrapped(getWrappedYear(getAppNow())); onClose() }} className="rounded-full bg-elevated px-3 py-2 text-[11px] font-bold text-secondary hover:text-ink">Slide {i+1}</button>)}
            </div>
          </div>
        </div>
      )}

      {tab === 'mock' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-panel p-4">
            <p className="text-xs font-bold text-ink">Seeder Data Mock</p>
            <p className="mt-1 text-[11px] text-secondary">Semua mock ditandai <code>isMock: true</code>. Hapus mock aman, tidak menyentuh data asli.</p>
            <label className="mt-3 block text-[11px] text-secondary">Rasio PC / Android: {dev.mockRatioPc}% / {100 - dev.mockRatioPc}%
              <input type="range" min={0} max={100} value={dev.mockRatioPc} onChange={(e) => dev.setMockRatioPc(Number(e.target.value))} className="mt-2 w-full" />
            </label>
            <div className="mt-3 flex flex-wrap gap-2">
              {[50,250,1000].map((count) => (
                <button key={count} type="button" disabled={busy !== ''} onClick={() => void run(`+${count} mock`, async () => {
                  const cloud = dev.allowCloudMocks && canCloud
                  const res = await seedMock(count, dev.mockRatioPc, cloud)
                  setStatus(`+${res.added} event mock${cloud ? ` • Cloud: ${res.cloud}` : ' lokal'}.`)
                })} className="rounded-full bg-elevated px-3 py-2 text-[11px] font-bold text-secondary hover:text-ink disabled:opacity-50">+{count} Event</button>
              ))}
            </div>
            <label className={`mt-4 flex items-center gap-2 text-[11px] ${canCloud ? 'text-secondary' : 'text-muted'}`}>
              <input
                type="checkbox"
                disabled={!canCloud}
                checked={dev.allowCloudMocks}
                onChange={(e) => dev.setAllowCloudMocks(e.target.checked)}
              />
              Ikut simpan mock ke Firestore {canCloud ? '' : '(Lokal saja)'}
            </label>
            <p className="mt-1 text-[10px] text-muted">Mock tidak pernah diunggah kecuali akun developer terverifikasi dan opsi ini aktif.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" disabled={busy !== ''} onClick={() => void run('Hapus mock', async () => {
                const res = await removeMock(canCloud)
                setStatus(`Hapus ${res.removed} mock. Cloud: ${res.cloud}`)
              })} className="rounded-full bg-[#EF4444] px-4 py-2 text-xs font-bold text-white hover:bg-[#DC2626] disabled:opacity-50">Hapus Semua Data Mock</button>
            </div>
          </div>
        </div>
      )}

      {tab === 'sync' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-panel p-4 text-sm text-secondary">
            <p>Firebase: <span className="font-bold text-ink">{firebaseConfigured ? 'terkonfigurasi' : 'belum'}</span> • <span className="font-mono text-[11px]">{firebaseTarget()}</span></p>
            <p>User: <span className="font-bold text-ink">{auth.email || 'guest'}</span> • Role: <span className="font-bold text-ink">{auth.profile?.role || '-'}</span> • Verifikasi: <span className="font-bold text-ink">{auth.emailVerified ? 'ya' : 'belum'}</span></p>
            <p>Asli: <span className="font-bold text-ink">{counts.real}</span> • Mock: <span className="font-bold text-ink">{counts.mock}</span></p>
            <p>PC: <span className="font-bold text-ink">{counts.pc}</span> • Android: <span className="font-bold text-ink">{counts.android}</span> • Unsynced: <span className="font-bold text-ink">{counts.unsynced}</span></p>
            <p>Sync: <span className="font-bold text-ink">{auth.syncStatus}</span> • Last sync: <span className="font-bold text-ink">{auth.lastSyncedAt ? new Date(auth.lastSyncedAt).toLocaleString() : '-'}</span></p>
            {auth.syncError && <p className="mt-1 text-xs font-semibold text-[#EF4444]">{auth.syncError}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!canCloud || busy !== ''} onClick={() => void run('Sync', async () => { await syncNow('manual') })} className="rounded-full bg-accent px-4 py-2 text-xs font-bold text-canvas disabled:opacity-50">Sinkronkan Sekarang</button>
            <button type="button" disabled={!canCloud || busy !== ''} onClick={() => void run('Full sync', async () => { await syncNow('full') })} className="rounded-full bg-elevated px-4 py-2 text-xs font-bold text-secondary disabled:opacity-50">Paksa Sync Penuh {canCloud ? '' : '(Lokal saja)'}</button>
          </div>
        </div>
      )}

      {tab === 'diag' && (
        <div className="space-y-3">
          <div className="space-y-1 rounded-2xl bg-panel p-4 text-[11px] text-secondary">
            <p>Auth status: <span className="font-bold text-ink">{auth.status}</span> • Sync: <span className="font-bold text-ink">{auth.syncStatus}</span> • Visibility: <span className="font-bold text-ink">{typeof document !== 'undefined' ? document.visibilityState : '-'}</span></p>
            <p>Events: <span className="font-bold text-ink">{events.length}</span> • Unsynced: <span className="font-bold text-ink">{counts.unsynced}</span> • Cloud mock: <span className="font-bold text-ink">{dev.allowCloudMocks ? 'aktif' : 'nonaktif'}</span></p>
            <p>Firestore: <span className="font-bold text-ink">{firebaseConfigured ? `users/{uid}/listening_events • ${firebaseTarget()}` : 'belum dikonfigurasi'}</span></p>
            <p>App time: <span className="font-bold text-ink">{getAppNow().toISOString()}</span></p>
          </div>

          <div className="space-y-1 rounded-2xl bg-panel p-4 text-[11px] text-secondary">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold text-ink">Backend Lokal</p>
              <span className={`rounded-full px-2 py-0.5 font-bold ${backend?.status === 'ready' ? 'bg-[#1F3A2A] text-[#B8F5CE]' : backend?.status === 'error' ? 'bg-[#3A2020] text-[#FFD9D9]' : 'bg-elevated text-secondary'}`}>
                {isDesktopApp ? backend?.status || 'tidak diketahui' : 'mode web'}
              </span>
            </div>
            <p>Pesan: <span className="font-bold text-ink">{backend?.message || '-'}</span></p>
            <p>Health: <span className="font-bold text-ink">{backendHealth ? `${backendHealth.service} ${backendHealth.version}` : 'tidak merespons'}</span> • Build: <span className="font-mono text-ink">{backendHealth?.buildId || '-'}</span></p>
            <p>Connect sesi: <span className="font-bold text-ink">{backendHealth?.connectSessions ?? '-'}</span> • Gagal: <span className="font-bold text-ink">{backendHealth?.connectFailures ?? '-'}</span> • Total cache: <span className="font-bold text-ink">{cacheTotal ?? '-'}</span></p>
            <p>Persistence: <span className="font-bold text-ink">{persistenceHealth.persistenceDegraded ? `terdegradasi (${persistenceHealth.reason || 'tulis'})` : 'normal'}</span>{persistenceHealth.detail ? ` • ${persistenceHealth.detail}` : ''}</p>
          </div>

          <div className="space-y-1 rounded-2xl bg-panel p-4 text-[11px] text-secondary">
            <p className="font-bold text-ink">Polling Connect</p>
            <p>Fase: <span className="font-bold text-ink">{connectPolling.phase}</span> • Gagal: <span className="font-bold text-ink">{connectPolling.failures}</span> • Delay berikutnya: <span className="font-bold text-ink">{Math.round(connectPolling.nextDelayMs / 100) / 10} dtk</span></p>
            <p>Sukses terakhir: <span className="font-bold text-ink">{connectPolling.lastSuccessAt ? new Date(connectPolling.lastSuccessAt).toLocaleTimeString() : '-'}</span></p>
            {connectPolling.lastError && <p className="text-[#EF4444]">{connectPolling.lastError}</p>}
          </div>

          <div className="rounded-2xl bg-panel p-4 text-[11px] text-secondary">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold text-ink">Error Runtime ({runtimeErrors.length})</p>
              <button
                type="button"
                disabled={runtimeErrors.length === 0}
                onClick={() => { clearRuntimeErrors(); setStatus('Riwayat error runtime dibersihkan.') }}
                className="rounded-full bg-elevated px-3 py-1 font-bold text-secondary hover:text-ink disabled:opacity-50"
              >
                Bersihkan
              </button>
            </div>
            {runtimeErrors.length === 0 ? (
              <p className="mt-1 text-muted">Tidak ada error tercatat.</p>
            ) : (
              <div className="mt-2 max-h-40 space-y-1 overflow-y-auto">
                {runtimeErrors.slice(-6).reverse().map((entry) => (
                  <div key={entry.id} className="rounded-xl bg-elevated px-2 py-1.5">
                    <p className="font-mono text-[10px] text-muted">{new Date(entry.at).toLocaleTimeString()} • {entry.source}</p>
                    <p className="break-words text-ink">{entry.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button type="button" disabled={!isDesktopApp || diagBusy !== ''} onClick={() => void restartLocalBackend()} className="rounded-full bg-accent px-3 py-2 font-bold text-canvas hover:opacity-90 disabled:opacity-50">{diagBusy === 'restart' ? 'Memulai…' : 'Muat Ulang Backend'}</button>
            <button type="button" disabled={!isDesktopApp || diagBusy !== ''} onClick={() => void refreshDiagnostics()} className="rounded-full bg-elevated px-3 py-2 font-bold text-secondary hover:text-ink disabled:opacity-50">{diagBusy === 'health' ? 'Memeriksa…' : 'Cek Health'}</button>
            <button type="button" disabled={!isDesktopApp} onClick={() => void openBackendLog()} className="rounded-full bg-elevated px-3 py-2 font-bold text-secondary hover:text-ink disabled:opacity-50">Buka Log</button>
            <button type="button" onClick={() => { localStorage.removeItem('soniv-wrapped-banner-dismissed'); setStatus('Flag banner wrapped direset.') }} className="rounded-full bg-elevated px-3 py-2 font-bold text-secondary hover:text-ink">Reset Flag Banner</button>
            <button type="button" onClick={() => { localStorage.removeItem('soniv-onboarding-v1'); setStatus('Flag onboarding direset.') }} className="rounded-full bg-elevated px-3 py-2 font-bold text-secondary hover:text-ink">Reset Onboarding</button>
          </div>
        </div>
      )}
    </DiscordModal>
  )
}
