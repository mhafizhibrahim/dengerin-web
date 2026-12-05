import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion, type Variants } from 'framer-motion'
import { Check, SlidersHorizontal, type LucideIcon } from 'lucide-react'
import { EASE_SOFT, SPRING_PANEL, SPRING_SNAPPY } from '../lib/motion'

export type SortPopoverOption<T extends string> = {
  value: T
  label: string
  hint?: string
  icon?: LucideIcon
}

type SortPopoverProps<T extends string> = {
  value: T
  options: readonly SortPopoverOption<T>[]
  onChange: (value: T) => void
  /** Nilai acuan untuk indikator titik hijau; default-nya opsi pertama. */
  defaultValue?: T
  label?: string
  triggerLabel?: string
  align?: 'start' | 'end'
  width?: number
  fullWidth?: boolean
  disabled?: boolean
  className?: string
}

type MenuPosition = {
  left: number
  top: number
  width: number
  maxHeight: number
  placement: 'top' | 'bottom'
}

const MARGIN = 12
const GAP = 8

/**
 * Pemilih urutan bergaya soniv: pemicu ringkas tanpa panah bawaan, panel
 * melayang lewat portal yang otomatis membalik arah saat ruang habis.
 */
export default function SortPopover<T extends string>({
  value,
  options,
  onChange,
  defaultValue,
  label = 'Urutkan',
  triggerLabel,
  align = 'start',
  width = 248,
  fullWidth = false,
  disabled = false,
  className = '',
}: SortPopoverProps<T>) {
  const reducedMotion = useReducedMotion()
  const listId = useId()
  const anchorRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])
  const [open, setOpen] = useState(false)
  const [hovered, setHovered] = useState(-1)
  const [position, setPosition] = useState<MenuPosition | null>(null)

  const fallbackValue = defaultValue ?? options[0]?.value
  const active = options.find((option) => option.value === value) ?? options[0]
  const isDefault = active ? active.value === fallbackValue : true

  useLayoutEffect(() => {
    if (!open) return
    const anchor = anchorRef.current
    const panel = panelRef.current
    if (!anchor || !panel) return

    const place = () => {
      const rect = anchor.getBoundingClientRect()
      const actualWidth = Math.min(width, window.innerWidth - MARGIN * 2)
      const height = panel.offsetHeight
      const maxHeight = Math.max(140, window.innerHeight - MARGIN * 2)
      const below = window.innerHeight - rect.bottom - GAP - MARGIN
      const above = rect.top - GAP - MARGIN
      const placement: MenuPosition['placement'] = below >= height || below >= above ? 'bottom' : 'top'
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
    observer?.observe(panel)
    window.addEventListener('resize', place)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', place)
    }
  }, [open, align, width])

  useEffect(() => {
    if (!open) return

    const closeAndRestore = () => {
      setOpen(false)
      anchorRef.current?.focus({ preventScroll: true })
    }

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (panelRef.current?.contains(target)) return
      if (anchorRef.current?.contains(target)) return
      closeAndRestore()
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      closeAndRestore()
    }

    const onScroll = (event: Event) => {
      if (panelRef.current?.contains(event.target as Node)) return
      closeAndRestore()
    }

    const onResize = () => closeAndRestore()

    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onResize)
    }
  }, [open])

  useEffect(() => {
    if (!open || !position) return
    const frame = window.requestAnimationFrame(() => {
      const index = Math.max(0, options.findIndex((option) => option.value === value))
      optionRefs.current[index]?.focus({ preventScroll: true })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [open, position, options, value])

  const choose = (next: T) => {
    onChange(next)
    setOpen(false)
    anchorRef.current?.focus({ preventScroll: true })
  }

  const onPanelKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation()
      setOpen(false)
      anchorRef.current?.focus({ preventScroll: true })
      return
    }
    if (event.key === 'Tab') {
      setOpen(false)
      return
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    const items = optionRefs.current.filter((item): item is HTMLButtonElement => Boolean(item))
    if (!items.length) return
    event.preventDefault()
    const current = items.indexOf(document.activeElement as HTMLButtonElement)
    let next = 0
    if (event.key === 'ArrowDown') next = current < 0 ? 0 : (current + 1) % items.length
    else if (event.key === 'ArrowUp') next = current <= 0 ? items.length - 1 : current - 1
    else if (event.key === 'End') next = items.length - 1
    items[next]?.focus({ preventScroll: true })
  }

  const listVariants: Variants = {
    hidden: {},
    show: {
      transition: {
        staggerChildren: reducedMotion ? 0 : 0.018,
        delayChildren: reducedMotion ? 0 : 0.012,
      },
    },
  }

  const itemVariants: Variants = {
    hidden: { opacity: reducedMotion ? 1 : 0, y: reducedMotion ? 0 : 6 },
    show: {
      opacity: 1,
      y: 0,
      transition: reducedMotion ? { duration: 0 } : SPRING_SNAPPY,
    },
  }

  return (
    <>
      <motion.button
        ref={anchorRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={label}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
          event.preventDefault()
          setOpen(true)
        }}
        whileHover={reducedMotion || disabled ? undefined : { scale: 1.03 }}
        whileTap={reducedMotion || disabled ? undefined : { scale: 0.96 }}
        transition={reducedMotion ? { duration: 0 } : SPRING_SNAPPY}
        className={`group/sort relative flex h-10 items-center gap-2 rounded-full px-3.5 text-xs font-semibold text-secondary transition-colors duration-200 hover:bg-white/10 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#25F16B]/50 disabled:cursor-not-allowed disabled:opacity-40 ${
          open ? 'bg-white/10 text-ink shadow-[0_0_0_4px_rgba(37,241,107,0.10),0_0_24px_rgba(37,241,107,0.16)]' : ''
        } ${fullWidth ? 'w-full justify-between' : ''} ${className}`}
      >
        <span className="flex min-w-0 items-center gap-2">
          {triggerLabel && (
            <span className="shrink-0 text-[10px] font-bold uppercase tracking-[0.14em] text-muted">{triggerLabel}</span>
          )}
          <span className="flex min-w-0 items-center gap-1.5">
            <AnimatePresence initial={false} mode="wait">
              <motion.span
                key={active?.value ?? 'empty'}
                initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                transition={reducedMotion ? { duration: 0 } : { duration: 0.16, ease: EASE_SOFT }}
                className="truncate"
              >
                {active?.label ?? 'Pilih'}
              </motion.span>
            </AnimatePresence>
            {!isDefault && (
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#25F16B] shadow-[0_0_10px_rgba(37,241,107,0.85)]"
              />
            )}
          </span>
        </span>
        <motion.span
          aria-hidden="true"
          animate={{ rotate: open ? 180 : 0 }}
          whileHover={reducedMotion ? undefined : { rotate: open ? 180 : 12 }}
          transition={reducedMotion ? { duration: 0 } : SPRING_SNAPPY}
          className="shrink-0 text-secondary transition-colors duration-200 group-hover/sort:text-ink"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
        </motion.span>
      </motion.button>

      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              ref={panelRef}
              data-overlay="true"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: -8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -6 }}
              transition={reducedMotion ? { duration: 0 } : SPRING_PANEL}
              onKeyDown={onPanelKeyDown}
              onClick={(event) => event.stopPropagation()}
              onContextMenu={(event) => event.stopPropagation()}
              className="fixed z-[70] overflow-y-auto rounded-2xl bg-elevated-2/95 p-2 shadow-[0_24px_70px_rgba(0,0,0,0.72)] backdrop-blur-xl soniv-scroll"
              style={{
                left: position?.left ?? 0,
                top: position?.top ?? 0,
                width: position?.width ?? width,
                maxHeight: position?.maxHeight ?? 'calc(100dvh - 24px)',
                visibility: position ? 'visible' : 'hidden',
                transformOrigin: position?.placement === 'top' ? 'bottom center' : 'top center',
              }}
            >
              <motion.div
                id={listId}
                role="listbox"
                aria-label={label}
                variants={listVariants}
                initial="hidden"
                animate="show"
                className="flex flex-col gap-0.5"
              >
                {options.map((option, index) => {
                  const selected = option.value === active?.value
                  const Icon = option.icon
                  return (
                    <motion.button
                      key={option.value}
                      ref={(element) => {
                        optionRefs.current[index] = element
                      }}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      tabIndex={-1}
                      variants={itemVariants}
                      onClick={() => choose(option.value)}
                      onMouseEnter={() => setHovered(index)}
                      onMouseLeave={() => setHovered((current) => (current === index ? -1 : current))}
                      className={`relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition-colors duration-200 focus-visible:outline-none ${
                        selected ? 'text-ink' : 'text-secondary hover:text-ink'
                      }`}
                    >
                      {selected && (
                        <motion.span
                          layoutId={`${listId}-active`}
                          transition={reducedMotion ? { duration: 0 } : SPRING_SNAPPY}
                          className="absolute inset-0 rounded-xl bg-[#25F16B]/15 shadow-[0_0_24px_rgba(37,241,107,0.16)]"
                          aria-hidden="true"
                        />
                      )}
                      {!selected && hovered === index && (
                        <motion.span
                          layoutId={`${listId}-hover`}
                          transition={reducedMotion ? { duration: 0 } : SPRING_SNAPPY}
                          className="absolute inset-0 rounded-xl bg-white/[0.07]"
                          aria-hidden="true"
                        />
                      )}
                      <span className="relative z-10 flex min-w-0 flex-1 items-center gap-3">
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors duration-200 ${
                            selected ? 'bg-[#25F16B]/20 text-[#25F16B]' : 'bg-white/[0.06] text-secondary'
                          }`}
                        >
                          {Icon ? <Icon className="h-3.5 w-3.5" /> : null}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">{option.label}</span>
                          {option.hint && <span className="mt-0.5 block truncate text-[10px] font-medium text-muted">{option.hint}</span>}
                        </span>
                        {selected && (
                          <motion.span
                            initial={reducedMotion ? false : { scale: 0.4, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={reducedMotion ? { duration: 0 } : SPRING_SNAPPY}
                            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#25F16B] text-black"
                          >
                            <Check className="h-3 w-3" />
                          </motion.span>
                        )}
                      </span>
                    </motion.button>
                  )
                })}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  )
}
