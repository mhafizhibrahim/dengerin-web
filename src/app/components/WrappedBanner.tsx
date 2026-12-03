import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { getWrappedYear, isWrappedSeason } from '../lib/wrappedSeason'
import { getAppNow, useDevStore } from '../store/devStore'
import { openWrappedModal } from '../lib/modalEvents'
import { getWrappedReport } from '../lib/wrappedAnalytics'
import { useActivityStore } from '../store/activityStore'

export default function WrappedBanner() {
  const [dismissed, setDismissed] = useState(false)
  const force = useDevStore((s) => s.forceWrappedBanner)
  const events = useActivityStore((s) => s.events)
  const now = getAppNow()
  const year = getWrappedYear(now)
  const active = (isWrappedSeason(now) || force) && !dismissed
  const report = useMemo(() => getWrappedReport(events, year, 'all', now), [events, year, now])
  if (!active) return null
  return (
    <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="mb-6 overflow-hidden rounded-3xl bg-gradient-to-r from-[#103321] via-[#1D6A46] to-[#B7FF8A] p-6 text-black">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.18em]">soniv Wrapped {year}</p>
          <h2 className="mt-2 max-w-xl text-3xl font-extrabold tracking-[-0.04em]">Musik yang menemanimu sepanjang tahun ini.</h2>
          <p className="mt-2 text-sm opacity-80">{report.totalMinutes} menit • {report.totalPlays} putaran • {report.topSongs[0]?.title ? `Lagu teratas: ${report.topSongs[0].title}` : 'Siap ditonton'}</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => openWrappedModal(year)} className="rounded-full bg-black px-5 py-3 text-sm font-bold text-white">Tonton Wrapped</button>
          <button type="button" onClick={() => setDismissed(true)} className="rounded-full bg-black/10 px-5 py-3 text-sm font-bold">Tutup</button>
        </div>
      </div>
    </motion.section>
  )
}
