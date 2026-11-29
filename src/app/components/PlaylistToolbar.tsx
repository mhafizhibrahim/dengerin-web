import type { PlaylistSort } from '../lib/playlistFilter'
import { PLAYLIST_SORT_LABELS } from '../lib/playlistFilter'
import { CloseIcon, SearchIcon } from './AppIcons'
import Tooltip from './Tooltip'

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

      <label className="flex items-center gap-2">
        <span className="sr-only">Urutkan lagu</span>
        <select
          value={sort}
          onChange={(event) => onSort(event.target.value as PlaylistSort)}
          aria-label="Urutkan lagu"
          className="h-10 cursor-pointer rounded-full bg-elevated px-3.5 text-xs font-semibold text-secondary transition-colors duration-200 hover:bg-hover hover:text-ink focus:outline-none"
        >
          {(Object.keys(PLAYLIST_SORT_LABELS) as PlaylistSort[]).map((value) => (
            <option key={value} value={value} className="bg-elevated text-ink">
              {PLAYLIST_SORT_LABELS[value]}
            </option>
          ))}
        </select>
      </label>

      {filtered && (
        <span className="text-[11px] font-semibold text-secondary">
          {count} dari {total} lagu
        </span>
      )}
    </div>
  )
}
