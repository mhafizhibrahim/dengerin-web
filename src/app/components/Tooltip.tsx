import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
} from 'react'
import { createPortal } from 'react-dom'

type TooltipSide = 'top' | 'bottom' | 'right'

type TooltipProps = {
  label: string
  children: ReactElement
  side?: TooltipSide
  wrapperClassName?: string
  disabled?: boolean
}

const GAP = 8
const DELAY_MS = 250

export default function Tooltip({
  label,
  children,
  side = 'top',
  wrapperClassName = '',
  disabled = false,
}: TooltipProps) {
  const id = useId()
  const anchorRef = useRef<HTMLSpanElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const timerRef = useRef<number | null>(null)
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState({ left: 0, top: 0 })

  const hide = useCallback(() => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    timerRef.current = null
    setOpen(false)
  }, [])

  const show = useCallback(() => {
    if (disabled || !label) return
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => setOpen(true), DELAY_MS)
  }, [disabled, label])

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
  }, [])

  useLayoutEffect(() => {
    if (!open) return
    const anchor = anchorRef.current
    const tip = tipRef.current
    if (!anchor || !tip) return

    const place = () => {
      const rect = anchor.getBoundingClientRect()
      const width = tip.offsetWidth
      const height = tip.offsetHeight
      let left = rect.left + rect.width / 2 - width / 2
      let top = rect.top - height - GAP
      if (side === 'bottom') top = rect.bottom + GAP
      if (side === 'right') {
        left = rect.right + GAP
        top = rect.top + rect.height / 2 - height / 2
      }
      left = Math.max(GAP, Math.min(window.innerWidth - width - GAP, left))
      top = Math.max(GAP, Math.min(window.innerHeight - height - GAP, top))
      setPosition({ left, top })
    }

    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [open, side, label])

  return (
    <>
      <span
        ref={anchorRef}
        className={`inline-flex shrink-0 items-center justify-center ${wrapperClassName}`}
        onPointerEnter={show}
        onPointerLeave={hide}
        onPointerCancel={hide}
        onFocus={show}
        onBlur={hide}
        aria-describedby={open ? id : undefined}
      >
        {children}
      </span>
      {open && !disabled && createPortal(
        <div
          ref={tipRef}
          id={id}
          role="tooltip"
          style={{ left: position.left, top: position.top }}
          className="fixed bg-[#282828] text-white text-[13px] font-medium leading-none px-2.5 py-2 rounded-[4px] shadow-[0_8px_24px_rgba(0,0,0,0.65)] whitespace-nowrap pointer-events-none select-none z-[70]"
        >
          {label}
        </div>,
        document.body,
      )}
    </>
  )
}
