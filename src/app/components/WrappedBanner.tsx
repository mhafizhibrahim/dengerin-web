import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { getWrappedYear, isWrappedSeason } from '../lib/wrappedSeason'
import { getAppNow, useDevStore } from '../store/devStore'
import { openWrappedModal } from '../lib/modalEvents'
import { getWrappedReport } from '../lib/wrappedAnalytics'
import { useActivityStore } from '../store/activityStore'
import { useAuthStore } from '../store/authStore'

export default function WrappedBanner() {
  const [dismissed, setDismissed] = useState(false)
  const force = useDevStore((s) => s.forceWrappedBanner)
  const isDeveloper = useAuthStore((s) => s.profile?.role === 'developer' && s.status === 'authenticated')
  const events = useActivityStore((s) => s.events)
  const now = getAppNow()
  const year = getWrappedYear(now)
  const active = isDeveloper && (isWrappedSeason(now) || force) && !dismissed
  const report = useMemo(() => getWrappedReport(events, year, 'all', now), [events, year, now])
  if (!active) return null
  return (
    <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="mb-6 overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B2418] via-[#143D29] to-[#1F5A3A] p-6 text-ink shadow-[0_20px_50px_rgba(0,0,0,0.35)]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-accent">soniv Wrapped {year}</p>
          <h2 className="mt-2 max-w-xl text-3xl font-extrabold tracking-[-0.04em] text-ink">Musik yang menemanimu sepanjang tahun ini.</h2>
          <p className="mt-2 text-sm text-secondary">{report.totalMinutes} menit • {report.totalPlays} putaran • {report.topSongs[0]?.title ? `Lagu teratas: ${report.topSongs[0].title}` : 'Siap ditonton'}</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => openWrappedModal(year)} className="rounded-full bg-accent px-5 py-3 text-sm font-bold text-canvas transition-transform duration-200 hover:scale-[1.02]">Tonton Wrapped</button>
          <button type="button" onClick={() => setDismissed(true)} className="rounded-full bg-ink/10 px-5 py-3 text-sm font-bold text-ink transition-colors duration-200 hover:bg-ink/15">Tutup</button>
        </div>
      </div>
    </motion.section>
  )
}
