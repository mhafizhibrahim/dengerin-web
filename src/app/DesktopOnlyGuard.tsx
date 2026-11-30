import { lazy, Suspense, useEffect, useState } from 'react'
import DengerinLogo from '../components/DengerinLogo'
import MobileGate from './MobileGate'

const AppPlayer = lazy(() => import('./AppPlayer'))

function Loading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-black">
      <div className="animate-soft-pulse text-accent">
        <DengerinLogo size={38} />
      </div>
    </div>
  )
}

export default function DesktopOnlyGuard() {
  const [desktop, setDesktop] = useState<boolean | null>(null)

  useEffect(() => {
    const tauriApp = '__TAURI_INTERNALS__' in window
    const mobileAgent = /Android|iPhone|iPad|iPod|Mobile|Windows Phone/i.test(navigator.userAgent || '')
    const evaluate = () => setDesktop(tauriApp || (!mobileAgent && window.innerWidth >= 800))
    evaluate()
    window.addEventListener('resize', evaluate)
    return () => window.removeEventListener('resize', evaluate)
  }, [])

  if (desktop === null) return <Loading />
  if (!desktop) return <MobileGate />

  return (
    <Suspense fallback={<Loading />}>
      <AppPlayer />
    </Suspense>
  )
}
