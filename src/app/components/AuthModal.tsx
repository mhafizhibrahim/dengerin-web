import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { firebaseConfigured } from '../lib/firebase'
import { useAuthStore, DEVELOPER_EMAIL } from '../store/authStore'
import { useActivityStore } from '../store/activityStore'
import { CloseIcon, SpinnerIcon, UserCircleIcon } from './AppIcons'

export default function AuthModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const signInWithGoogle = useAuthStore((state) => state.signInWithGoogle)
  const cancelGoogleSignIn = useAuthStore((state) => state.cancelGoogleSignIn)
  const syncNow = useActivityStore((state) => state.syncNow)
  const waiting = useRef(false)

  useEffect(() => {
    if (!open) return
    setError('')
    setLoading(false)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        void cancelGoogleSignIn()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose, cancelGoogleSignIn])

  useEffect(() => {
    if (open) return
    if (waiting.current) {
      waiting.current = false
      void cancelGoogleSignIn()
    }
  }, [open, cancelGoogleSignIn])

  if (!open) return null

  const close = () => {
    if (loading) void cancelGoogleSignIn()
    onClose()
  }

  const submit = async () => {
    setLoading(true)
    waiting.current = true
    setError('')
    const result = await signInWithGoogle()
    waiting.current = false
    setLoading(false)
    if (result.error) {
      setError(result.error)
      return
    }
    await syncNow('manual')
    onClose()
  }

  return (
    <div data-overlay="true" className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 px-4 backdrop-blur-md" onMouseDown={close}>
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
          <button type="button" onClick={close} aria-label="Tutup" className="flex h-8 w-8 items-center justify-center rounded-full text-secondary transition-colors duration-200 hover:bg-ink/10 hover:text-ink"><CloseIcon className="kinetic-icon kinetic-close h-4 w-4" /></button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-secondary">Masuk opsional dengan Google. Tanpa akun, soniv tetap berjalan penuh di mode lokal/tamu dan seluruh aktivitas tersimpan di perangkat ini.</p>

        {!firebaseConfigured ? (
          <p className="mt-4 rounded-2xl bg-elevated p-3 text-xs text-secondary">Konfigurasi Firebase belum tersedia. Kamu tetap bisa memakai soniv tanpa akun.</p>
        ) : (
          <div className="mt-4 space-y-3">
            <button
              type="button"
              disabled={loading}
              onClick={() => void submit()}
              className="flex h-12 w-full items-center justify-center gap-3 rounded-full bg-ink px-4 text-sm font-bold text-canvas transition-transform duration-200 hover:scale-[1.01] disabled:opacity-60"
            >
              {loading ? <SpinnerIcon className="h-4 w-4 animate-spin" /> : <GoogleGlyph />}
              {loading ? 'Menunggu persetujuan Google...' : 'Masuk dengan Google'}
            </button>
            <p className="text-center text-[11px] leading-relaxed text-muted">
              {loading ? 'Selesaikan login di browser yang terbuka. Menunggu maksimal 3 menit.' : 'Login membuka browser sistem dan kembali ke soniv secara aman lewat loopback.'}
            </p>
            {error && <p className="rounded-xl bg-accent/10 px-3 py-2 text-xs font-semibold text-accent">{error}</p>}
            <p className="text-center text-[10px] leading-relaxed text-muted">Akun pengembang terverifikasi {DEVELOPER_EMAIL} otomatis mendapat akses Developer Panel.</p>
          </div>
        )}

        <button type="button" onClick={close} className="mt-3 h-11 w-full rounded-full bg-elevated px-4 text-sm font-bold text-secondary transition-opacity duration-200 hover:bg-hover hover:text-ink hover:opacity-90">Lanjut Tanpa Akun</button>
      </motion.div>
    </div>
  )
}

function GoogleGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5">
      <path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.4-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-2 3.02v2.5h3.24c1.9-1.75 2.98-4.33 2.98-7.35Z" />
      <path fill="#34A853" d="M12 22c2.7 0 4.97-.9 6.62-2.42l-3.24-2.5c-.9.6-2.05.96-3.38.96-2.6 0-4.8-1.76-5.59-4.12H3.06v2.58A10 10 0 0 0 12 22Z" />
      <path fill="#FBBC05" d="M6.41 13.92a6 6 0 0 1 0-3.84V7.5H3.06a10 10 0 0 0 0 9l3.35-2.58Z" />
      <path fill="#EA4335" d="M12 5.96c1.47 0 2.79.5 3.83 1.49l2.87-2.87A9.64 9.64 0 0 0 12 2a10 10 0 0 0-8.94 5.5l3.35 2.58C7.2 7.72 9.4 5.96 12 5.96Z" />
    </svg>
  )
}
