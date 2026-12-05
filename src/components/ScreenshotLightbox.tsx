import { useEffect } from 'react'

export type ScreenshotInfo = {
  id: string
  label: string
  src: string
  filename: string
  width: number
  height: number
}

type ScreenshotLightboxProps = {
  shot: ScreenshotInfo | null
  shots: ScreenshotInfo[]
  onClose: () => void
  onNavigate: (direction: -1 | 1) => void
}

export default function ScreenshotLightbox({
  shot,
  shots,
  onClose,
  onNavigate,
}: ScreenshotLightboxProps) {
  useEffect(() => {
    if (!shot) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
      if (event.key === 'ArrowLeft') onNavigate(-1)
      if (event.key === 'ArrowRight') onNavigate(1)
    }
    const previousOverflow = document.body.style.overflow

    document.addEventListener('keydown', onKeyDown)
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [shot, onClose, onNavigate])

  if (!shot) return null

  const index = shots.findIndex((item) => item.id === shot.id)

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-[#080808]/95 p-5 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-full flex-col items-center gap-4"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute -top-1 right-0 rounded-full bg-elevated px-4 py-2 text-xs font-bold text-ink hover:bg-hover"
        >
          Tutup
        </button>
        <img
          src={shot.src}
          alt={`Tampilan ${shot.label} aplikasi soniv, ukuran penuh`}
          width={shot.width}
          height={shot.height}
          decoding="async"
          className="max-h-[74vh] w-auto max-w-full object-contain"
        />
        <p className="text-center text-xs text-secondary">
          {shot.label} • <span className="text-muted">{shot.filename}</span>
        </p>
        <p className="text-[10px] text-muted">
          {index + 1} / {shots.length} • ← → untuk ganti, Esc untuk tutup
        </p>
      </div>
    </div>
  )
}
