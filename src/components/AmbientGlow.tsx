import { screenshots } from '../config/screenshots'
import type { PhoneTab } from '../config/screenshots'

const glows = screenshots.map(({ id, glow }) => ({ id, background: glow }))

type AmbientGlowProps = {
  tab: PhoneTab
  className?: string
}

export default function AmbientGlow({ tab, className = '' }: AmbientGlowProps) {
  return (
    <div aria-hidden="true" className={`ambient-glow pointer-events-none ${className}`}>
      {glows.map((glow) => (
        <div
          key={glow.id}
          className="absolute inset-0 transition-opacity duration-700 ease-soft"
          style={{ background: glow.background, opacity: tab === glow.id ? 1 : 0 }}
        />
      ))}
    </div>
  )
}
