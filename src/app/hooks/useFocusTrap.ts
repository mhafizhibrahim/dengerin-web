import { useEffect, useRef, type RefObject } from 'react'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

/** Kumpulan elemen yang dapat menerima fokus di dalam satu dialog. */
export function getFocusableElements(root: ParentNode | null): HTMLElement[] {
  if (!root) return []
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((element) => (
    !element.hasAttribute('disabled')
    && !element.hasAttribute('hidden')
    && element.getAttribute('aria-hidden') !== 'true'
  ))
}

type TrapKeyEvent = {
  key: string
  shiftKey: boolean
  preventDefault: () => void
}

/**
 * Logika Tab melingkar yang dapat diuji tanpa DOM. Mengembalikan `true` jika
 * fokus dipindahkan dan event dibatalkan.
 */
export function trapTabKey(
  root: ParentNode | null,
  event: TrapKeyEvent,
  active: Element | null = null,
): boolean {
  if (event.key !== 'Tab') return false
  const items = getFocusableElements(root)
  if (!items.length) return false
  const first = items[0]
  const last = items[items.length - 1]
  const current = active ?? (
    typeof document !== 'undefined' ? document.activeElement : null
  )
  const atEdge = event.shiftKey
    ? current === first || !items.includes(current as HTMLElement)
    : current === last || !items.includes(current as HTMLElement)
  if (!atEdge) return false
  event.preventDefault()
  ;(event.shiftKey ? last : first).focus()
  return true
}

/**
 * Perangkap fokus untuk dialog: fokus awal masuk ke elemen pertama, Tab/Shift+Tab
 * berputar di dalam dialog, Escape menutup, dan fokus kembali ke pemicu semula.
 */
export function useFocusTrap(
  ref: RefObject<HTMLElement | null>,
  active: boolean,
  onClose?: () => void,
): void {
  const restoreRef = useRef<HTMLElement | null>(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!active) return
    const root = ref.current
    if (!root || typeof document === 'undefined') return

    restoreRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const frame = typeof requestAnimationFrame === 'function'
      ? requestAnimationFrame(() => {
          const target = getFocusableElements(root)[0] ?? root
          target.focus()
        })
      : 0

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && onCloseRef.current && !event.defaultPrevented) {
        event.preventDefault()
        onCloseRef.current()
        return
      }
      trapTabKey(root, event)
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      if (frame && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame)
      document.removeEventListener('keydown', onKeyDown)
      const previous = restoreRef.current
      restoreRef.current = null
      if (previous && typeof previous.focus === 'function') previous.focus()
    }
  }, [active, ref])
}
