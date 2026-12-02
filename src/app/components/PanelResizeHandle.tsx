import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

type PanelResizeHandleProps = {
  /** Sisi panel tempat gagang berada: kanan untuk Sidebar, kiri untuk RightPanel. */
  edge: 'left' | 'right'
  value: number
  min: number
  max: number
  label: string
  onResize: (next: number) => void
  onKeyboardStep?: (direction: -1 | 1) => void
  onReset: () => void
  className?: string
}

/**
 * Gagang tipis tanpa garis tepi. Area sentuh 12px dibuat lebih lebar dari
 * indikator 3px agar mudah ditarik, sementara permukaannya tetap menyatu
 * dengan latar sampai pengguna mengarahkan pointer.
 */
export default function PanelResizeHandle({
  edge,
  value,
  min,
  max,
  label,
  onResize,
  onKeyboardStep,
  onReset,
  className = '',
}: PanelResizeHandleProps) {
  const drag = useRef<{ pointerId: number; startX: number; startValue: number } | null>(null)
  const [dragging, setDragging] = useState(false)

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startValue: value,
    }
    setDragging(true)
  }

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current
    if (!current || current.pointerId !== event.pointerId) return
    const delta = edge === 'right'
      ? event.clientX - current.startX
      : current.startX - event.clientX
    onResize(current.startValue + delta)
  }

  const finishDrag = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current
    if (!current || current.pointerId !== event.pointerId) return
    drag.current = null
    setDragging(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const horizontal = event.key === 'ArrowRight' ? 1 : -1
    const direction = (edge === 'right' ? horizontal : -horizontal) as -1 | 1
    if (onKeyboardStep) {
      onKeyboardStep(direction)
      return
    }
    const step = (max - min) / 20
    onResize(value + direction * step)
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Math.round(value)}
      tabIndex={0}
      title="Tarik untuk mengatur lebar • klik dua kali untuk reset"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onDoubleClick={onReset}
      onKeyDown={handleKeyDown}
      className={`group absolute inset-y-2 z-30 w-3 cursor-col-resize touch-none select-none focus:outline-none ${className}`}
    >
      <span
        aria-hidden="true"
        className={`absolute inset-y-0 left-1/2 w-[3px] -translate-x-1/2 rounded-full transition-colors duration-200 ${
          dragging
            ? 'bg-white/40'
            : 'bg-white/[0.06] group-hover:bg-white/25 group-focus-visible:bg-white/35'
        }`}
      />
    </div>
  )
}
