import { ArrowDownAZ, History, Timer, TimerOff, Users } from 'lucide-react'
import type { PlaylistSort } from '../lib/playlistFilter'
import { PLAYLIST_SORT_LABELS } from '../lib/playlistFilter'
import { CloseIcon, SearchIcon } from './AppIcons'
import SortPopover, { type SortPopoverOption } from './SortPopover'
import Tooltip from './Tooltip'

const SORT_ICONS = {
  original: History,
  title: ArrowDownAZ,
  artist: Users,
  'duration-asc': Timer,
  'duration-desc': TimerOff,
} as const

const SORT_HINTS: Partial<Record<PlaylistSort, string>> = {
  original: 'Ikuti urutan sumber playlist',
  title: 'Nama lagu dari A ke Z',
  artist: 'Nama artis dari A ke Z',
  'duration-asc': 'Lagu pendek lebih dulu',
  'duration-desc': 'Lagu panjang lebih dulu',
}

const SORT_OPTIONS: readonly SortPopoverOption<PlaylistSort>[] = (Object.keys(PLAYLIST_SORT_LABELS) as PlaylistSort[])
  .map((value) => ({
    value,
    label: PLAYLIST_SORT_LABELS[value],
    hint: SORT_HINTS[value],
    icon: SORT_ICONS[value],
  }))

type PlaylistToolbarProps = {
  query: string
  onQuery: (value: string) => void
  sort: PlaylistSort
  onSort: (value: PlaylistSort) => void
  count: number
  total: number
}

export default function PlaylistToolbar({ query, onQuery, sort, onSort, count, total }: PlaylistToolbarProps) {
  const filtered = query.trim().length > 0 || sort !== 'original'
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <div className="flex h-10 min-w-[220px] max-w-sm flex-1 items-center gap-2 rounded-full bg-elevated px-3.5 transition-colors duration-200 focus-within:bg-hover">
        <SearchIcon className="h-4 w-4 shrink-0 text-secondary" />
        <input
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          placeholder="Cari di dalam playlist..."
          aria-label="Cari di dalam playlist"
          className="min-w-0 flex-1 bg-transparent text-xs text-ink placeholder:text-secondary focus:outline-none"
        />
        {query && (
          <Tooltip label="Hapus pencarian" side="top">
            <button
              type="button"
              aria-label="Hapus pencarian"
              onClick={() => onQuery('')}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-secondary transition-colors duration-200 hover:bg-white/10 hover:text-ink"
            >
              <CloseIcon className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
        )}
      </div>

      <SortPopover
        value={sort}
        options={SORT_OPTIONS}
        onChange={onSort}
        defaultValue="original"
        label="Urutkan lagu"
        triggerLabel="Urutkan"
        width={248}
      />

      {filtered && (
        <span className="text-[11px] font-semibold text-secondary">
          {count} dari {total} lagu
        </span>
      )}
    </div>
  )
}
