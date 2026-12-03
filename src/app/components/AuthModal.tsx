import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { getSupabase, supabaseConfigured } from '../lib/supabase'
import { useAuthStore } from '../store/authStore'
import { useActivityStore } from '../store/activityStore'
import { CloseIcon, SpinnerIcon, UserCircleIcon } from './AppIcons'

export default function AuthModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const signIn = useAuthStore((state) => state.signIn)
  const signUp = useAuthStore((state) => state.signUp)
  const syncNow = useActivityStore((state) => state.syncNow)

  useEffect(() => {
    if (!open) return
    setError('')
    setLoading(false)
  }, [open, mode])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  const submit = async () => {
    setLoading(true)
    setError('')
    const result = mode === 'signin'
      ? await signIn(email, password)
      : await signUp(email, password, displayName)
    setLoading(false)
    if (result.error) {
      setError(result.error)
      return
    }
    await syncNow('manual')
    onClose()
  }

  return (
    <div data-overlay="true" className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 px-4 backdrop-blur-md" onMouseDown={onClose}>
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        role="dialog"
        aria-modal="true"
        aria-label="Masuk ke soniv"
        className="w-full max-w-md rounded-3xl bg-panel p-6 shadow-[0_30px_90px_rgba(0,0,0,0.72)]"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent/15 text-accent"><UserCircleIcon className="h-5 w-5" /></span>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">Akun soniv</p>
              <h2 className="text-xl font-extrabold tracking-[-0.03em] text-ink">Gabungkan Aktivitas PC &amp; HP</h2>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="flex h-8 w-8 items-center justify-center rounded-full text-secondary hover:bg-ink/10 hover:text-ink"><CloseIcon className="h-4 w-4" /></button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-secondary">Masuk opsional. Tanpa akun, soniv tetap berjalan penuh di mode lokal/tamu.</p>

        <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-elevated p-1">
          {(['signin', 'signup'] as const).map((item) => (
            <button key={item} type="button" onClick={() => setMode(item)} className={`rounded-xl px-3 py-2 text-xs font-bold transition-colors duration-200 ${mode === item ? 'bg-ink text-canvas' : 'text-secondary hover:text-ink'}`}>
              {item === 'signin' ? 'Masuk' : 'Daftar'}
            </button>
          ))}
        </div>

        {!supabaseConfigured || !getSupabase() ? (
          <p className="mt-4 rounded-2xl bg-elevated p-3 text-xs text-secondary">Konfigurasi Supabase belum tersedia. Kamu tetap bisa memakai soniv tanpa akun.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {mode === 'signup' && (
              <label className="block">
                <span className="mb-1 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Nama Tampilan</span>
                <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="h-11 w-full rounded-xl bg-elevated px-4 text-sm text-ink placeholder:text-secondary focus:outline-none" placeholder="Namamu" />
              </label>
            )}
            <label className="block">
              <span className="mb-1 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Email</span>
              <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" className="h-11 w-full rounded-xl bg-elevated px-4 text-sm text-ink placeholder:text-secondary focus:outline-none" placeholder="nama@email.com" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Kata Sandi</span>
              <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" className="h-11 w-full rounded-xl bg-elevated px-4 text-sm text-ink placeholder:text-secondary focus:outline-none" placeholder="Minimal 6 karakter" />
            </label>
            {error && <p className="text-xs text-accent">{error}</p>}
            <button type="button" disabled={loading} onClick={() => void submit()} className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-accent px-4 text-sm font-bold text-canvas transition-transform duration-200 hover:scale-[1.01] disabled:opacity-60">
              {loading && <SpinnerIcon className="h-4 w-4 animate-spin" />}
              {mode === 'signin' ? 'Masuk' : 'Buat Akun'}
            </button>
          </div>
        )}

        <button type="button" onClick={onClose} className="mt-3 h-11 w-full rounded-full bg-elevated px-4 text-sm font-bold text-secondary transition-colors duration-200 hover:bg-hover hover:text-ink">Lanjut Tanpa Akun</button>
      </motion.div>
    </div>
  )
}
