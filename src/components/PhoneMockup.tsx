import { useCallback, useEffect, useRef, useState, type TouchEvent } from 'react'
import { screenshots as shots, type PhoneTab } from '../config/screenshots'
import AmbientGlow from './AmbientGlow'
import SonivLogo from './SonivLogo'
import { NoteIcon } from './Icons'
import PhoneTabs from './PhoneTabs'
import ScreenshotLightbox from './ScreenshotLightbox'

type Shot = (typeof shots)[number]

const initialFlags: Record<PhoneTab, boolean> = {
  home: false,
  search: false,
  library: false,
  player: false,
  lyrics: false,
}

type PhoneMockupProps = {
  onTabChange?: (tab: PhoneTab) => void
}

export default function PhoneMockup({ onTabChange }: PhoneMockupProps) {
  const [tab, setTab] = useState<PhoneTab>('home')
  const [lightbox, setLightbox] = useState<Shot | null>(null)
  const [failed, setFailed] = useState<Record<PhoneTab, boolean>>(initialFlags)
  const [loaded, setLoaded] = useState<Record<PhoneTab, boolean>>(initialFlags)
  const touchStartX = useRef<number | null>(null)
  const swiped = useRef(false)
  const swipeTimer = useRef<number | undefined>(undefined)
  const activeIndex = shots.findIndex((shot) => shot.id === tab)
  // Hanya slide aktif dan tetangganya yang dirender agar lima gambar tidak dimuat sekaligus.
  const visibleShots = shots.filter((_, index) => {
    const distance = Math.abs(index - activeIndex)
    return Math.min(distance, shots.length - distance) <= 1
  })

  useEffect(() => () => window.clearTimeout(swipeTimer.current), [])

  useEffect(() => {
    onTabChange?.(tab)
  }, [tab, onTabChange])

  const closeLightbox = useCallback(() => setLightbox(null), [])

  const navigateLightbox = useCallback(
    (direction: -1 | 1) => {
      if (!lightbox) return
      const index = shots.findIndex((shot) => shot.id === lightbox.id)
      const next = shots[(index + direction + shots.length) % shots.length]
      setLightbox(next)
      setTab(next.id)
    },
    [lightbox],
  )

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    touchStartX.current = event.touches[0]?.clientX ?? null
  }

  const handleTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const start = touchStartX.current
    touchStartX.current = null
    if (start === null) return

    const end = event.changedTouches[0]?.clientX ?? start
    const delta = end - start
    if (Math.abs(delta) < 45) return

    swiped.current = true
    window.clearTimeout(swipeTimer.current)
    swipeTimer.current = window.setTimeout(() => {
      swiped.current = false
    }, 350)

    const index = shots.findIndex((shot) => shot.id === tab)
    const direction = delta < 0 ? 1 : -1
    setTab(shots[(index + direction + shots.length) % shots.length].id)
  }

  return (
    <div className="relative mx-auto w-full max-w-[320px]">
      <AmbientGlow
        tab={tab}
        className="absolute left-1/2 top-1/2 h-[400px] w-[400px] -translate-x-1/2 -translate-y-1/2"
      />

      <div className="relative z-10 rounded-[2.75rem] bg-[#0b0b0b] p-[9px] shadow-[0_45px_100px_-35px_rgba(0,0,0,0.95)]">
        <div
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          style={{ touchAction: 'pan-y' }}
          className="relative aspect-[9/20] w-full overflow-hidden rounded-[2.25rem] bg-canvas"
        >
          <div className="absolute left-1/2 top-2 z-30 h-5 w-24 -translate-x-1/2 rounded-full bg-[#050505]" />

          {visibleShots.map((shot) => {
            const isActive = tab === shot.id
            return (
              <div
                key={shot.id}
                aria-hidden={!isActive}
                className={`absolute inset-0 transition-[transform,opacity] duration-500 ease-soft ${
                  isActive
                    ? 'z-10 translate-y-0 opacity-100'
                    : 'pointer-events-none z-0 translate-y-2 opacity-0'
                }`}
              >
                {failed[shot.id] ? (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-[#1E1E1E] px-6 text-center">
                    <SonivLogo size={54} className="text-muted/40" />
                    <p className="mt-5 text-xs font-bold text-secondary">Screenshot belum tersedia</p>
                    <p className="mt-2 break-all text-[10px] leading-relaxed text-muted">
                      {shot.filename}
                    </p>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (swiped.current) return
                      setLightbox(shot)
                    }}
                    aria-label={`Perbesar tampilan ${shot.label}`}
                    className="relative block h-full w-full"
                  >
                    <img
                      src={shot.src}
                      alt={`Tampilan ${shot.label} aplikasi soniv`}
                      width={shot.width}
                      height={shot.height}
                      loading={isActive ? 'eager' : 'lazy'}
                      decoding="async"
                      onLoad={() => setLoaded((prev) => ({ ...prev, [shot.id]: true }))}
                      onError={() => setFailed((prev) => ({ ...prev, [shot.id]: true }))}
                      className={`h-full w-full object-cover object-top transition-opacity duration-300 ease-soft ${
                        loaded[shot.id] ? 'opacity-100' : 'opacity-0'
                      }`}
                    />
                    {!loaded[shot.id] && (
                      <span className="absolute inset-0 overflow-hidden bg-[#1E1E1E]">
                        <span className="animate-shimmer absolute inset-0 bg-gradient-to-r from-transparent via-white/[0.06] to-transparent" />
                      </span>
                    )}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-10 top-20 z-20 hidden animate-float-soft lg:block xl:-left-16"
      >
        <div className="pointer-events-auto flex items-center gap-2.5 rounded-2xl bg-[#222222]/90 px-3.5 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.10),0_18px_40px_rgba(0,0,0,0.65)] backdrop-blur-xl transition-[transform,scale,opacity] duration-200 ease-soft hover:scale-[1.03]">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/15">
            <span className="flex h-4 items-end gap-[3px]">
              {[0, 1, 2, 3].map((index) => (
                <span
                  key={index}
                  className="animate-eq-bounce h-full w-[3px] rounded-full bg-accent"
                  style={{ animationDelay: `${index * 140}ms` }}
                />
              ))}
            </span>
          </span>
          <span className="whitespace-nowrap">
            <span className="block text-xs font-semibold leading-tight text-ink">
              Audio On-Demand
            </span>
            <span className="block text-[11px] font-medium leading-tight text-accent">
              0 MB Prefetch
            </span>
          </span>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 bottom-28 z-20 hidden animate-float-soft lg:block xl:-right-16"
        style={{ animationDelay: '-2.8s' }}
      >
        <div className="pointer-events-auto flex items-center gap-2.5 rounded-2xl bg-[#222222]/90 px-3.5 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.10),0_18px_40px_rgba(0,0,0,0.65)] backdrop-blur-xl transition-[transform,scale,opacity] duration-200 ease-soft hover:scale-[1.03]">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/15">
            <NoteIcon className="h-4 w-4 text-accent" />
          </span>
          <span className="whitespace-nowrap">
            <span className="block text-xs font-semibold leading-tight text-ink">Lirik Sinkron</span>
            <span className="block text-[11px] font-medium leading-tight text-accent">
              60 FPS • ±0.5s
            </span>
          </span>
        </div>
      </div>

      <PhoneTabs active={tab} onChange={setTab} />
      <ScreenshotLightbox
        shot={lightbox}
        shots={shots}
        onClose={closeLightbox}
        onNavigate={navigateLightbox}
      />
    </div>
  )
}
