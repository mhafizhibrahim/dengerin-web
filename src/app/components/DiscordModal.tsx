import { useEffect, useId, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { SPRING_PANEL } from '../lib/motion'
import { CloseIcon } from './AppIcons'

export type DiscordModalTab<T extends string = string> = {
  id: T
  label: string
  icon?: ReactNode
}

type DiscordModalProps<T extends string> = {
  open: boolean
  onClose: () => void
  title: string
  tabs: ReadonlyArray<DiscordModalTab<T>>
  activeTab: T
  onTabChange: (tab: T) => void
  children: ReactNode
  layoutId?: string
}

export default function DiscordModal<T extends string>({
  open,
  onClose,
  title,
  tabs,
  activeTab,
  onTabChange,
  children,
  layoutId = 'dengerin-modal',
}: DiscordModalProps<T>) {
  const titleId = useId()

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  const activeLabel = tabs.find((tab) => tab.id === activeTab)?.label ?? title

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          data-overlay="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={SPRING_PANEL}
            onClick={(event) => event.stopPropagation()}
            className="w-[min(920px,92vw)] h-[min(640px,85vh)] rounded-2xl bg-[#181818] shadow-[0_24px_64px_rgba(0,0,0,0.75)] overflow-hidden flex"
          >
            <aside className="w-[220px] shrink-0 bg-[#121212] p-3 flex flex-col gap-1">
              <p className="px-3 pb-3 pt-2 text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
                {title}
              </p>
              {tabs.map((tab) => {
                const active = tab.id === activeTab
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onTabChange(tab.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[13px] font-semibold transition-colors duration-200 ${
                      active ? 'text-ink' : 'text-secondary hover:bg-white/[0.05] hover:text-ink'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId={`${layoutId}-active-tab`}
                        transition={SPRING_PANEL}
                        className="absolute inset-0 rounded-lg bg-elevated-2"
                      />
                    )}
                    {tab.icon && <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">{tab.icon}</span>}
                    <span className="relative truncate">{tab.label}</span>
                  </button>
                )
              })}
            </aside>

            <div className="flex-1 min-w-0 flex flex-col bg-[#181818]">
              <header className="flex h-16 shrink-0 items-center justify-between gap-4 px-6">
                <h2 id={titleId} className="truncate text-base font-extrabold tracking-[-0.02em] text-ink">
                  {activeLabel}
                </h2>
                <button
                  type="button"
                  aria-label="Tutup"
                  onClick={onClose}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-elevated text-secondary transition-[background-color,color,transform] duration-200 hover:scale-105 hover:bg-hover hover:text-ink"
                >
                  <CloseIcon className="h-4 w-4" />
                </button>
              </header>
              <div className="dengerin-scroll min-h-0 flex-1 overflow-y-auto p-6">{children}</div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
