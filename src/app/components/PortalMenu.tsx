import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, type Variants } from 'framer-motion'
import { EASE_SOFT, SPRING_SNAPPY } from '../lib/motion'

type MenuPlacement = 'top' | 'bottom'

type PortalMenuProps = {
  open: boolean
  anchorRef: RefObject<HTMLElement | null>
  onClose: () => void
  children: ReactNode
  label?: string
  align?: 'start' | 'end'
  width?: number
  className?: string
  closeOnScroll?: boolean
}

type MenuPosition = {
  left: number
  top: number
  width: number
  maxHeight: number
  placement: MenuPlacement
}

const MARGIN = 12
const GAP = 8

/**
 * Menu layang berbasis portal: selalu berada di atas permukaan lain, tidak
 * terpotong `overflow`, dan otomatis membalik arah saat ruang bawah habis.
 */
export default function PortalMenu({
  open,
  anchorRef,
  onClose,
  children,
  label,
  align = 'end',
  width = 256,
  className = '',
  closeOnScroll = true,
}: PortalMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState<MenuPosition | null>(null)

  useLayoutEffect(() => {
    if (!open) return
    const anchor = anchorRef.current
    const menu = menuRef.current
    if (!anchor || !menu) return

    const place = () => {
      const rect = anchor.getBoundingClientRect()
      const actualWidth = Math.min(width, window.innerWidth - MARGIN * 2)
      const height = menu.offsetHeight
      const maxHeight = Math.max(120, window.innerHeight - MARGIN * 2)
      const below = window.innerHeight - rect.bottom - GAP - MARGIN
      const above = rect.top - GAP - MARGIN
      const placement: MenuPlacement = below >= height || below >= above ? 'bottom' : 'top'
      const rawLeft = align === 'end' ? rect.right - actualWidth : rect.left
      const rawTop = placement === 'bottom' ? rect.bottom + GAP : rect.top - height - GAP
      setPosition({
        left: Math.max(MARGIN, Math.min(window.innerWidth - actualWidth - MARGIN, rawLeft)),
        top: Math.max(MARGIN, Math.min(window.innerHeight - Math.min(height, maxHeight) - MARGIN, rawTop)),
        width: actualWidth,
        maxHeight,
        placement,
      })
    }

    place()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(place) : null
    observer?.observe(menu)
    window.addEventListener('resize', place)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', place)
    }
  }, [open, align, width, anchorRef])

  useEffect(() => {
    if (!open) return

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (menuRef.current?.contains(target)) return
      if (anchorRef.current?.contains(target)) return
      onClose()
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose()
        anchorRef.current?.focus?.({ preventScroll: true })
        return
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') return
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      const menu = menuRef.current
      if (!menu) return
      const items = Array.from(menu.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled]):not([aria-disabled="true"]), button:not([disabled])'))
        .filter((item) => item.offsetParent !== null)
      if (!items.length) return
      event.preventDefault()
      const active = document.activeElement as HTMLElement | null
      const index = active ? items.indexOf(active) : -1
      let next = 0
      if (event.key === 'ArrowDown') next = index < 0 ? 0 : (index + 1) % items.length
      if (event.key === 'ArrowUp') next = index <= 0 ? items.length - 1 : index - 1
      if (event.key === 'End') next = items.length - 1
      items[next]?.focus({ preventScroll: true })
    }

    const onScroll = (event: Event) => {
      if (menuRef.current?.contains(event.target as Node)) return
      onClose()
    }

    const onResize = () => onClose()

    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('resize', onResize)
    if (closeOnScroll) window.addEventListener('scroll', onScroll, true)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open, onClose, closeOnScroll, anchorRef])

  useEffect(() => {
    if (!open || !position) return
    const frame = window.requestAnimationFrame(() => {
      const first = menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled]), button:not([disabled])')
      first?.focus({ preventScroll: true })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [open, position !== null])

  const variants: Variants = {
    hidden: (placement: MenuPlacement) => ({
      opacity: 0,
      scale: 0.96,
      y: placement === 'top' ? 4 : -4,
    }),
    visible: {
      opacity: 1,
      scale: 1,
      y: 0,
      transition: SPRING_SNAPPY,
    },
    exit: (placement: MenuPlacement) => ({
      opacity: 0,
      scale: 0.96,
      y: placement === 'top' ? 4 : -4,
      transition: { duration: 0.14, ease: EASE_SOFT },
    }),
  }

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          ref={menuRef}
          role="menu"
          aria-label={label}
          data-overlay="true"
          custom={position?.placement ?? 'bottom'}
          variants={variants}
          initial="hidden"
          animate="visible"
          exit="exit"
          onClick={(event) => event.stopPropagation()}
          onContextMenu={(event) => event.stopPropagation()}
          className={`fixed z-[60] overflow-y-auto rounded-xl bg-elevated-2/95 p-2 shadow-[0_18px_48px_rgba(0,0,0,0.7)] backdrop-blur-md soniv-scroll ${className}`}
          style={{
            left: position?.left ?? 0,
            top: position?.top ?? 0,
            width: position?.width ?? width,
            maxHeight: position?.maxHeight ?? 'calc(100dvh - 24px)',
            visibility: position ? 'visible' : 'hidden',
            transformOrigin: position?.placement === 'top' ? 'bottom center' : 'top center',
          }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
