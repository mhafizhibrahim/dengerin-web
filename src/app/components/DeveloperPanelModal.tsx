import { useMemo, useState } from 'react'
import DiscordModal from './DiscordModal'
import { useAuthStore } from '../store/authStore'
import { useActivityStore } from '../store/activityStore'
import { getAppNow, useDevStore, type WrappedPersonaId } from '../store/devStore'
import { getSupabase } from '../lib/supabase'
import { getWrappedYear } from '../lib/wrappedSeason'

type Tab = 'time' | 'mock' | 'sync' | 'diag'
const TABS = [
  { id: 'time' as const, label: 'Time Machine' },
  { id: 'mock' as const, label: 'Mock Data' },
  { id: 'sync' as const, label: 'Sync Inspector' },
  { id: 'diag' as const, label: 'Diagnostik' },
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

export default function DeveloperPanelModal({ open, onClose, onOpenWrapped }: { open: boolean; onClose: () => void; onOpenWrapped: (year?: number) => void }) {
  const [tab, setTab] = useState<Tab>('time')
  const [busy, setBusy] = useState('')
  const [status, setStatus] = useState('')
  const auth = useAuthStore()
  const events = useActivityStore((s) => s.events)
  const seedMock = useActivityStore((s) => s.seedMockEvents)
  const removeMock = useActivityStore((s) => s.removeMockEvents)
  const syncNow = useActivityStore((s) => s.syncNow)
  const dev = useDevStore()
  const isDevRole = auth.profile?.role === 'developer' && auth.status === 'authenticated'
  const canCloud = isDevRole && Boolean(getSupabase())

  const counts = useMemo(() => {
    const real = events.filter((e) => !e.isMock).length
    const mock = events.length - real
    const pc = events.filter((e) => e.deviceType === 'pc').length
    const android = events.filter((e) => e.deviceType === 'android').length
    const unsynced = events.filter((e) => !e.synced).length
    return { real, mock, pc, android, unsynced }
  }, [events])

  const run = async (label: string, fn: () => Promise<void> | void) => {
    setBusy(label); setStatus('')
    try { await fn(); setStatus(`${label}: selesai`) } catch (e) { setStatus(`${label}: ${e instanceof Error ? e.message : 'gagal'}`) }
    finally { setBusy('') }
  }

  return (
    <DiscordModal open={open} onClose={onClose} title="Developer Panel" tabs={TABS} activeTab={tab} onTabChange={setTab} layoutId="soniv-dev-modal">
      {!isDevRole && <p className="mb-4 rounded-xl bg-elevated px-3 py-2 text-[11px] text-secondary">Mode <span className="font-bold text-ink">Lokal saja</span>. Aksi cloud aktif hanya saat login sebagai akun developer.</p>}
      {status && <p className="mb-4 text-xs font-semibold text-accent">{status}</p>}

      {tab === 'time' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-panel p-4">
            <p className="text-xs font-bold text-ink">Override Waktu Aplikasi</p>
            <p className="mt-1 text-[11px] text-secondary">Hanya memengaruhi musim/UI Wrapped, bukan timestamp event nyata.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <input type="datetime-local" value={dev.nowOverrideIso ? dev.nowOverrideIso.slice(0, 16) : ''} onChange={(e) => dev.setNowOverrideIso(e.target.value ? new Date(e.target.value).toISOString() : '')} className="rounded-xl bg-elevated px-3 py-2 text-xs text-ink" />
              <button type="button" onClick={() => dev.setNowOverrideIso(new Date(`${new Date().getFullYear()}-12-15T10:00:00`).toISOString())} className="rounded-full bg-elevated px-3 py-2 text-[11px] font-bold text-secondary hover:text-ink">15 Desember</button>
              <button type="button" onClick={() => dev.resetNowOverride()} className="rounded-full bg-elevated px-3 py-2 text-[11px] font-bold text-secondary hover:text-ink">Reset Waktu</button>
            </div>
            <p className="mt-3 text-[11px] text-muted">getAppNow(): {getAppNow().toLocaleString()}</p>
          </div>
          <div className="rounded-2xl bg-panel p-4 space-y-3">
            <label className="flex items-center justify-between gap-3 text-sm text-ink"><span>Paksa Banner Wrapped</span><input type="checkbox" checked={dev.forceWrappedBanner} onChange={(e) => dev.setForceWrappedBanner(e.target.checked)} /></label>
            <label className="block text-sm text-ink">Persona Override
              <select value={dev.wrappedPersonaOverride} onChange={(e) => dev.setWrappedPersonaOverride(e.target.value as WrappedPersonaId | '')} className="mt-2 w-full rounded-xl bg-elevated px-3 py-2 text-xs text-ink">
                {PERSONAS.map((p) => <option key={p.id || 'auto'} value={p.id}>{p.label}</option>)}
              </select>
            </label>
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
                <button key={count} type="button" disabled={busy !== ''} onClick={() => void run(`+${count} mock`, async () => { await seedMock(count, dev.mockRatioPc, false) })} className="rounded-full bg-elevated px-3 py-2 text-[11px] font-bold text-secondary hover:text-ink disabled:opacity-50">+{count} Event</button>
              ))}
            </div>
            <label className={`mt-4 flex items-center gap-2 text-[11px] ${canCloud ? 'text-secondary' : 'text-muted'}`}>
              <input type="checkbox" disabled={!canCloud} id="mock-cloud" />
              Ikut simpan mock ke Supabase {canCloud ? '' : '(Lokal saja)'}
            </label>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" disabled={busy !== ''} onClick={() => void run('Seed cloud', async () => {
                const cloud = (document.getElementById('mock-cloud') as HTMLInputElement | null)?.checked ?? false
                const res = await seedMock(250, dev.mockRatioPc, cloud && canCloud)
                setStatus(`+250 event. Cloud: ${res.cloud}`)
              })} className="rounded-full bg-accent px-4 py-2 text-xs font-bold text-canvas disabled:opacity-50">Seed +250 (sesuai opsi cloud)</button>
              <button type="button" disabled={busy !== ''} onClick={() => void run('Hapus mock', async () => {
                const cloud = (document.getElementById('mock-cloud') as HTMLInputElement | null)?.checked ?? false
                const res = await removeMock(cloud && canCloud)
                setStatus(`Hapus ${res.removed} mock. Cloud: ${res.cloud}`)
              })} className="rounded-full bg-elevated px-4 py-2 text-xs font-bold text-secondary hover:text-ink disabled:opacity-50">Hapus Semua Data Mock</button>
            </div>
          </div>
        </div>
      )}

      {tab === 'sync' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-panel p-4 text-sm text-secondary">
            <p>Supabase: <span className="font-bold text-ink">{getSupabase() ? 'terkonfigurasi' : 'belum'}</span></p>
            <p>User: <span className="font-bold text-ink">{auth.email || 'guest'}</span> • Role: <span className="font-bold text-ink">{auth.profile?.role || '-'}</span></p>
            <p>Asli: <span className="font-bold text-ink">{counts.real}</span> • Mock: <span className="font-bold text-ink">{counts.mock}</span></p>
            <p>PC: <span className="font-bold text-ink">{counts.pc}</span> • Android: <span className="font-bold text-ink">{counts.android}</span> • Unsynced: <span className="font-bold text-ink">{counts.unsynced}</span></p>
            <p>Last sync: <span className="font-bold text-ink">{auth.lastSyncedAt ? new Date(auth.lastSyncedAt).toLocaleString() : '-'}</span></p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!canCloud || busy !== ''} onClick={() => void run('Sync', async () => { await syncNow('manual') })} className="rounded-full bg-accent px-4 py-2 text-xs font-bold text-canvas disabled:opacity-50">Sinkronkan Sekarang</button>
            <button type="button" disabled={!canCloud || busy !== ''} onClick={() => void run('Full sync', async () => { await syncNow('full') })} className="rounded-full bg-elevated px-4 py-2 text-xs font-bold text-secondary disabled:opacity-50">Paksa Sync Penuh {canCloud ? '' : '(Lokal saja)'}</button>
          </div>
        </div>
      )}

      {tab === 'diag' && (
        <div className="space-y-3 rounded-2xl bg-panel p-4 text-[11px] text-secondary">
          <p>Auth status: <span className="font-bold text-ink">{auth.status}</span> • Sync: <span className="font-bold text-ink">{auth.syncStatus}</span></p>
          <p>Events: <span className="font-bold text-ink">{events.length}</span> • Unsynced: <span className="font-bold text-ink">{counts.unsynced}</span></p>
          <p>App time: <span className="font-bold text-ink">{getAppNow().toISOString()}</span></p>
          <div className="flex flex-wrap gap-2 pt-2">
            <button type="button" onClick={() => { localStorage.removeItem('soniv-wrapped-banner-dismissed'); setStatus('Flag banner wrapped direset.') }} className="rounded-full bg-elevated px-3 py-2 font-bold text-secondary hover:text-ink">Reset Flag Banner</button>
            <button type="button" onClick={() => { localStorage.removeItem('soniv-onboarding-v1'); setStatus('Flag onboarding direset.') }} className="rounded-full bg-elevated px-3 py-2 font-bold text-secondary hover:text-ink">Reset Onboarding</button>
          </div>
        </div>
      )}
    </DiscordModal>
  )
}
