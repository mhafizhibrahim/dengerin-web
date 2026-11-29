import type { PointerEvent, ReactNode } from 'react'

type SpotlightCardProps = {
  children: ReactNode
  className?: string
}

export default function SpotlightCard({ children, className = '' }: SpotlightCardProps) {
  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return
    const bounds = event.currentTarget.getBoundingClientRect()
    event.currentTarget.style.setProperty('--mx', `${event.clientX - bounds.left}px`)
    event.currentTarget.style.setProperty('--my', `${event.clientY - bounds.top}px`)
  }

  return (
    <div
      onPointerMove={handlePointerMove}
      className={`spotlight-card relative h-full overflow-hidden rounded-3xl ${className}`}
    >
      <div className="relative z-10 flex h-full flex-col">{children}</div>
      <span
        aria-hidden="true"
        className="spotlight-layer pointer-events-none absolute inset-0 z-0 rounded-[inherit]"
      />
    </div>
  )
}
