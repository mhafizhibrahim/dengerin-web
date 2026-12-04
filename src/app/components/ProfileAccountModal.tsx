import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { isDesktopApp } from '../lib/api'
import { quitApp } from '../lib/desktop'
import { getFirebaseAuth } from '../lib/firebase'
import { openAuthModal, openDeveloperPanel, openSettingsModal, type ProfileAccountTab } from '../lib/modalEvents'
import { syncStatusLabel } from '../lib/format'
import { BANNER_PRESETS, DEFAULT_BANNER, useAuthStore } from '../store/authStore'
import { useActivityStore } from '../store/activityStore'
import {
  ChartIcon,
  InfoIcon,
  LockIcon,
  LogOutIcon,
  PowerIcon,
  SettingsIcon,
  SyncIcon,
  UserGearIcon,
  UserIcon,
} from './AppIcons'
import DiscordModal, { type DiscordModalTab } from './DiscordModal'

type Props = {
  open: boolean
  initialTab?: ProfileAccountTab
  onClose: () => void
}

const NAV: ReadonlyArray<DiscordModalTab<ProfileAccountTab> & { devOnly?: boolean; action?: boolean }> = [
  { id: 'profile', label: 'Profil Saya', icon: <UserIcon className="h-4 w-4" /> },
  { id: 'account', label: 'Akun & Sinkronisasi', icon: <SyncIcon className="h-4 w-4" /> },
  { id: 'settings', label: 'Pengaturan Aplikasi', icon: <SettingsIcon className="h-4 w-4" />, action: true },
  { id: 'about', label: 'Pembaruan & Tentang', icon: <InfoIcon className="h-4 w-4" />, action: true },
  { id: 'developer', label: 'Developer Panel', icon: <LockIcon className="h-4 w-4" />, devOnly: true, action: true },
]

function maskEmail(email: string | null | undefined): string {
  if (!email) return 'Belum masuk akun'
  const [name, domain] = email.split('@')
  if (!domain) return '*******'
  const head = name.slice(0, 1)
  return `${head}${'*'.repeat(Math.max(5, Math.min(name.length - 1, 8)))}@${domain}`
}

function formatDate(iso: string | null | undefined): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (!Number.isFinite(d.getTime())) return null
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
}

function joinedSinceLabel(authStatus: string, profileCreatedAt: string | null | undefined): string | null {
  if (authStatus !== 'authenticated') return null
  const creationTime = getFirebaseAuth()?.currentUser?.metadata?.creationTime ?? null
  return formatDate(creationTime) ?? formatDate(profileCreatedAt)
}

export default function ProfileAccountModal({ open, initialTab = 'profile', onClose }: Props) {
  const navigate = useNavigate()
  const auth = useAuthStore()
  const syncNow = useActivityStore((s) => s.syncNow)
  const events = useActivityStore((s) => s.events)
  const isDev = auth.profile?.role === 'developer' && auth.status === 'authenticated'
  const [tab, setTab] = useState<ProfileAccountTab>(initialTab)
  const [name, setName] = useState('')
  const [bio, setBio] = useState('')
  const [banner, setBanner] = useState<string>(DEFAULT_BANNER)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState('')
  const [showEmail, setShowEmail] = useState(false)
  const [confirmSignOut, setConfirmSignOut] = useState(false)

  useEffect(() => {
    if (!open) return
    setTab(initialTab)
    setName(auth.profile?.displayName || '')
    setBio(auth.profile?.bio || '')
    setBanner(auth.profile?.bannerColor || DEFAULT_BANNER)
    setSaved('')
    setShowEmail(false)
    setConfirmSignOut(false)
  }, [open, initialTab, auth.profile?.displayName, auth.profile?.bio, auth.profile?.bannerColor])

  const initial = (name || auth.profile?.displayName || auth.email || 'S').trim().charAt(0).toUpperCase() || 'S'
  const devices = useMemo(() => {
    const hasPc = events.some((e) => e.deviceType === 'pc')
    const hasAndroid = events.some((e) => e.deviceType === 'android')
    const list: string[] = []
    if (hasPc || isDesktopApp) list.push('PC Windows')
    if (hasAndroid) list.push('Android APK')
    if (list.length === 0) list.push(isDesktopApp ? 'PC Windows' : 'Perangkat ini')
    return list
  }, [events])

  const save = async () => {
    setSaving(true)
    setSaved('')
    const result = await auth.updateProfile({ displayName: name, bio, bannerColor: banner })
    setSaving(false)
    setSaved(result.error ? result.error : 'Perubahan profil tersimpan.')
  }

  const handleNav = (id: ProfileAccountTab) => {
    if (id === 'settings' || id === 'about') {
      onClose()
      if (isDesktopApp) openSettingsModal(id === 'about' ? 'about' : 'audio')
      else navigate(id === 'about' ? '/pembaruan' : '/app/settings')
      return
    }
    if (id === 'developer') {
      onClose()
      openDeveloperPanel()
      return
    }
    setTab(id)
  }

  const signOut = async () => {
    onClose()
    await auth.signOut()
    useActivityStore.getState().clearForSignOut()
  }

  const contentTitle = tab === 'account' ? 'Akun & Sinkronisasi' : 'Profil Saya'
  const joinedLabel = joinedSinceLabel(auth.status, auth.profile?.createdAt)
  const tabs = NAV.filter((item) => !item.devOnly || isDev)

  return (
    <DiscordModal
      open={open}
      onClose={onClose}
      title={contentTitle}
      sidebarLabel="Akun"
      tabs={tabs}
      activeTab={tab}
      onTabChange={handleNav}
      isTabActive={(id) => (id === 'profile' || id === 'account') && tab === id}
      layoutId="soniv-profile-account-modal"
      contentClassName="p-6"
      sidebarHeader={
        <div className="rounded-2xl bg-elevated/60 p-4">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-accent to-[#1E7F8C] text-base font-extrabold text-black">
              {auth.profile?.avatarUrl ? <img src={auth.profile.avatarUrl} alt="" className="h-full w-full object-cover" /> : initial}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-ink">{auth.profile?.displayName || auth.email || 'Pengguna soniv'}</p>
              <div className="mt-0.5 flex items-center gap-2">
                <p className="truncate text-[11px] text-secondary">Edit Profil</p>
                {isDev && <span className="shrink-0 rounded-full bg-accent/15 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.12em] text-accent">DEV</span>}
              </div>
            </div>
          </div>
        </div>
      }
      sidebarFooter={
        <div>
          <div className="mb-2 h-px bg-ink/[0.06]" aria-hidden="true" />
          {auth.status === 'authenticated' ? (
            confirmSignOut ? (
              <div className="rounded-xl bg-elevated/60 px-3 py-3">
                <p className="text-[12px] font-semibold text-ink">Yakin ingin keluar akun?</p>
                <div className="mt-2 flex gap-2">
                  <button type="button" onClick={() => void signOut()} className="rounded-full bg-[#F87171]/15 px-3 py-1.5 text-[11px] font-bold text-[#FCA5A5] hover:bg-[#F87171]/25">Keluar</button>
                  <button type="button" onClick={() => setConfirmSignOut(false)} className="rounded-full bg-ink/[0.08] px-3 py-1.5 text-[11px] font-bold text-secondary hover:text-ink">Batal</button>
                </div>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirmSignOut(true)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] font-semibold text-secondary transition-colors duration-200 hover:bg-[#F87171]/10 hover:text-[#FCA5A5]"><LogOutIcon className="h-4 w-4 shrink-0" />Keluar Akun</button>
            )
          ) : (
            <button type="button" onClick={() => { onClose(); openAuthModal() }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] font-semibold text-secondary transition-colors duration-200 hover:bg-ink/[0.07] hover:text-ink"><UserGearIcon className="h-4 w-4 shrink-0" />Masuk Akun Google</button>
          )}
          {isDesktopApp && (
            <button type="button" onClick={() => { onClose(); void quitApp() }} className="mt-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] font-semibold text-secondary transition-colors duration-200 hover:bg-[#F87171]/10 hover:text-[#FCA5A5]"><PowerIcon className="h-4 w-4 shrink-0" />Keluar soniv</button>
          )}
        </div>
      }
    >
      {tab === 'profile' && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-5">
            <div>
              <label className="mb-2 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Nama Tampilan</label>
              <input value={name} onChange={(e) => { setName(e.target.value); setSaved('') }} maxLength={60} placeholder="Nama tampilan" className="h-11 w-full rounded-xl bg-elevated px-4 text-sm text-ink placeholder:text-muted outline-none transition-colors duration-200 focus:bg-hover" />
            </div>
            <div>
              <label className="mb-2 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Bio singkat</label>
              <textarea value={bio} onChange={(e) => { setBio(e.target.value.slice(0, 120)); setSaved('') }} maxLength={120} rows={3} placeholder="Ceritakan selera musikmu (opsional)" className="w-full resize-none rounded-xl bg-elevated px-4 py-3 text-sm text-ink placeholder:text-muted outline-none transition-colors duration-200 focus:bg-hover" />
              <p className="mt-1 text-right text-[11px] text-muted">{bio.length}/120</p>
            </div>
            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Warna Banner</p>
              <div className="flex flex-wrap gap-2">
                {BANNER_PRESETS.map((preset) => (
                  <button key={preset.id} type="button" aria-label={preset.label} aria-pressed={banner === preset.value} onClick={() => { setBanner(preset.value); setSaved('') }} className={`h-10 w-10 rounded-full transition-transform duration-200 hover:scale-105 ${banner === preset.value ? 'shadow-[0_0_0_2px_var(--color-canvas),0_0_0_4px_var(--color-accent)]' : 'shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]'}`} style={{ background: preset.value }} />
                ))}
              </div>
              <p className="mt-2 text-[11px] text-secondary">{BANNER_PRESETS.find((p) => p.value === banner)?.label || 'Kustom'}</p>
            </div>
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => void save()} disabled={saving} className="rounded-full bg-accent px-5 py-2.5 text-sm font-bold text-canvas transition-transform duration-200 hover:scale-[1.02] disabled:opacity-60">{saving ? 'Menyimpan...' : 'Simpan Perubahan'}</button>
              {saved && <p className={`text-[12px] ${saved.includes('gagal') || saved.includes('kosong') ? 'text-[#FCA5A5]' : 'text-accent'}`}>{saved}</p>}
            </div>
          </div>

          <div>
            <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Pratinjau Kartu Profil</p>
            <div className="overflow-hidden rounded-2xl bg-canvas shadow-[0_16px_40px_rgba(0,0,0,0.35)]">
              <div className="h-24" style={{ background: banner }} />
              <div className="px-4 pb-4">
                <div className="-mt-8 mb-3 flex items-end justify-between">
                  <div className="relative">
                    <span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-elevated shadow-[0_0_0_4px_var(--color-canvas)] text-xl font-extrabold text-ink">
                      {auth.profile?.avatarUrl ? <img src={auth.profile.avatarUrl} alt="" className="h-full w-full object-cover" /> : initial}
                    </span>
                    <span className="absolute bottom-1 right-1 h-3.5 w-3.5 rounded-full bg-accent shadow-[0_0_0_3px_var(--color-canvas)]" aria-label="Tersinkron" />
                  </div>
                  {isDev && <span className="rounded-full bg-accent/15 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-accent">DEV</span>}
                </div>
                <p className="truncate text-lg font-extrabold tracking-[-0.02em] text-ink">{name || 'Nama Tampilan'}</p>
                <p className="mt-0.5 truncate text-[12px] text-secondary">{auth.email || 'Mode lokal'}</p>
                {bio && <p className="mt-3 text-[13px] leading-relaxed text-secondary">{bio}</p>}
                <div className="mt-4 space-y-1.5 text-[11px] text-muted">
                  <p>{joinedLabel ? `Bergabung sejak ${joinedLabel}` : 'Mode Lokal'}</p>
                  <p>Perangkat aktif: {devices.join(' • ')}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'account' && (
        <div className="max-w-2xl space-y-3">
          <div className="rounded-2xl bg-elevated/50 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Nama Tampilan</p>
                <p className="mt-1 text-sm font-semibold text-ink">{auth.profile?.displayName || 'Belum diatur'}</p>
              </div>
              <button type="button" onClick={() => setTab('profile')} className="rounded-full bg-ink/[0.08] px-3 py-1.5 text-[11px] font-bold text-secondary transition-colors duration-200 hover:bg-ink/[0.14] hover:text-ink">Edit</button>
            </div>
          </div>

          <div className="rounded-2xl bg-elevated/50 p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Email</p>
                <p className="mt-1 truncate text-sm font-semibold text-ink">{showEmail ? (auth.email || 'Belum masuk akun') : maskEmail(auth.email)}</p>
              </div>
              {auth.email && (
                <button type="button" onClick={() => setShowEmail((v) => !v)} className="rounded-full bg-ink/[0.08] px-3 py-1.5 text-[11px] font-bold text-secondary transition-colors duration-200 hover:bg-ink/[0.14] hover:text-ink">{showEmail ? 'Sembunyikan' : 'Tampilkan'}</button>
              )}
            </div>
          </div>

          <div className="rounded-2xl bg-elevated/50 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Status Sinkronisasi</p>
                <p className="mt-1 flex items-center gap-2 text-sm font-semibold text-ink">
                  <span className={`h-2 w-2 rounded-full ${auth.syncStatus === 'success' ? 'bg-accent' : auth.syncStatus === 'syncing' ? 'bg-accent/60' : auth.syncStatus === 'error' ? 'bg-[#F87171]' : 'bg-muted'}`} aria-hidden="true" />
                  {syncStatusLabel(auth.syncStatus, auth.lastSyncedAt)}
                </p>
              </div>
              <button type="button" onClick={() => void syncNow('manual')} className="rounded-full bg-ink/[0.08] px-3 py-1.5 text-[11px] font-bold text-secondary transition-colors duration-200 hover:bg-ink/[0.14] hover:text-ink">Sinkronkan Sekarang</button>
            </div>
          </div>

          <div className="rounded-2xl bg-elevated/50 p-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Perangkat Terhubung</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {devices.map((device) => (
                <span key={device} className="inline-flex items-center gap-2 rounded-full bg-canvas px-3 py-1.5 text-[12px] font-medium text-secondary">
                  <ChartIcon className="h-3.5 w-3.5 text-accent" />
                  {device}
                </span>
              ))}
            </div>
            <p className="mt-3 text-[11px] text-muted">Ringkasan perangkat yang tercatat dari aktivitas akun ini.</p>
          </div>

          <div className="rounded-2xl bg-elevated/50 p-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Akun</p>
            <p className="mt-1 text-sm text-secondary">{auth.status === 'authenticated' ? 'Kelola sesi akun Google yang terhubung ke soniv.' : 'Masuk dengan Google untuk menyinkronkan aktivitas PC dan Android.'}</p>
            <button type="button" onClick={() => { onClose(); openAuthModal() }} className="mt-3 rounded-full bg-accent px-4 py-2 text-xs font-bold text-canvas transition-transform duration-200 hover:scale-[1.02]">{auth.status === 'authenticated' ? 'Ganti Akun / Kelola Login' : 'Masuk dengan Google'}</button>
          </div>
        </div>
      )}
    </DiscordModal>
  )
}
