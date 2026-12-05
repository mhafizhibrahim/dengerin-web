import { beforeEach, describe, expect, it } from 'vitest'
import { type ApiTrack } from '../../../shared/types'
import {
  buildShuffleOrder,
  normalizeShuffleOrder,
  selectNextIndex,
  selectPreviousIndex,
  usePlayerStore,
} from './playerStore'

function track(index: number): ApiTrack {
  return {
    id: `track-${index}`,
    title: `Lagu ${index}`,
    artist: `Artis ${index}`,
    artists: [`Artis ${index}`],
    duration: 180,
    thumbnail: '',
    videoId: `video${index}`,
  }
}

function queue(count: number): ApiTrack[] {
  return Array.from({ length: count }, (_, index) => track(index))
}

type StoreState = ReturnType<typeof usePlayerStore.getState>

function reset(overrides: Partial<StoreState> = {}): void {
  usePlayerStore.setState({
    queue: [],
    index: 0,
    isPlaying: false,
    isLoading: false,
    loadingPhase: 'idle',
    loadingStalled: false,
    playbackError: null,
    currentTime: 0,
    resumeTime: 0,
    resumePending: false,
    duration: 0,
    bufferedRatio: 0,
    shuffle: false,
    shuffleOrder: [],
    repeat: 'off',
    ...overrides,
  })
}

function options() {
  return usePlayerStore.persist.getOptions()
}

describe('playerStore shuffle order', () => {
  beforeEach(() => {
    localStorage.clear()
    reset()
  })

  it('membangun permutasi Fisher-Yates dengan lagu aktif di depan', () => {
    const order = buildShuffleOrder(6, 3)
    expect(order).toHaveLength(6)
    expect(new Set(order).size).toBe(6)
    expect(order[0]).toBe(3)
    expect([...order].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5])
  })

  it('toggleShuffle menyimpan order dan next/previous memakainya tanpa mengacak ulang', () => {
    reset({ queue: queue(5), index: 2 })
    usePlayerStore.getState().toggleShuffle()

    const first = usePlayerStore.getState()
    expect(first.shuffle).toBe(true)
    expect(first.shuffleOrder).toHaveLength(5)
    expect(first.shuffleOrder[0]).toBe(2)

    usePlayerStore.getState().next()
    const afterNext = usePlayerStore.getState()
    expect(afterNext.index).toBe(first.shuffleOrder[1])
    expect(afterNext.shuffleOrder).toEqual(first.shuffleOrder)

    usePlayerStore.getState().previous()
    const afterPrevious = usePlayerStore.getState()
    expect(afterPrevious.index).toBe(2)
    expect(afterPrevious.shuffleOrder).toEqual(first.shuffleOrder)
  })

  it('repeat off berhenti di akhir order shuffle', () => {
    const items = queue(4)
    reset({
      queue: items,
      index: 1,
      isPlaying: true,
      repeat: 'off',
      shuffle: true,
      shuffleOrder: [2, 3, 0, 1],
    })

    usePlayerStore.getState().next(true)

    const state = usePlayerStore.getState()
    expect(state.index).toBe(1)
    expect(state.isPlaying).toBe(false)
    expect(state.endedTrackId).toBe('track-1')
  })

  it('repeat all membungkus ke elemen pertama order yang sama', () => {
    reset({
      queue: queue(4),
      index: 1,
      isPlaying: true,
      repeat: 'all',
      shuffle: true,
      shuffleOrder: [3, 0, 2, 1],
    })

    usePlayerStore.getState().next(true)

    const state = usePlayerStore.getState()
    expect(state.index).toBe(3)
    expect(state.shuffleOrder).toEqual([3, 0, 2, 1])
    expect(state.isPlaying).toBe(true)
  })

  it('repeat one hanya mengulang saat otomatis, tombol next tetap maju', () => {
    reset({
      queue: queue(4),
      index: 0,
      isPlaying: true,
      repeat: 'one',
      shuffle: true,
      shuffleOrder: [0, 2, 1, 3],
    })

    usePlayerStore.getState().next(true)
    expect(usePlayerStore.getState().index).toBe(0)
    expect(usePlayerStore.getState().shuffleOrder).toEqual([0, 2, 1, 3])

    usePlayerStore.getState().next(false)
    expect(usePlayerStore.getState().index).toBe(2)
  })

  it('previous membungkus saat repeat all dan mengulang posisi awal saat repeat off', () => {
    reset({
      queue: queue(4),
      index: 2,
      currentTime: 1,
      repeat: 'all',
      shuffle: true,
      shuffleOrder: [2, 0, 3, 1],
    })

    usePlayerStore.getState().previous()
    expect(usePlayerStore.getState().index).toBe(1)

    usePlayerStore.getState().previous()
    usePlayerStore.getState().previous()
    usePlayerStore.getState().previous()
    expect(usePlayerStore.getState().index).toBe(2)

    usePlayerStore.setState({ repeat: 'off', currentTime: 1 })
    usePlayerStore.getState().previous()
    const state = usePlayerStore.getState()
    expect(state.index).toBe(2)
    expect(state.currentTime).toBe(0)
  })

  it('playQueue dan playTrack menaruh lagu terpilih di posisi pertama order', () => {
    const items = queue(5)
    reset({ queue: items, index: 0, shuffle: true })

    usePlayerStore.getState().playQueue(items, 3)
    let state = usePlayerStore.getState()
    expect(state.index).toBe(3)
    expect(state.shuffleOrder[0]).toBe(3)

    reset({ queue: items, index: 0, shuffle: true })
    usePlayerStore.getState().playTrack(items[4], items)
    state = usePlayerStore.getState()
    expect(state.index).toBe(4)
    expect(state.shuffleOrder[0]).toBe(4)
  })

  it('playQueue saat shuffle mati tidak menyimpan order lama', () => {
    reset({ queue: queue(3), shuffle: false, shuffleOrder: [2, 1, 0] })
    usePlayerStore.getState().playQueue(queue(4), 1)
    expect(usePlayerStore.getState().shuffleOrder).toEqual([])
  })

  it('addToQueue menambahkan indeks baru ke akhir order', () => {
    reset({
      queue: queue(3),
      index: 0,
      shuffle: true,
      shuffleOrder: [1, 0, 2],
    })

    usePlayerStore.getState().addToQueue(track(3))
    let state = usePlayerStore.getState()
    expect(state.queue).toHaveLength(4)
    expect(state.shuffleOrder).toEqual([1, 0, 2, 3])

    usePlayerStore.getState().addToQueue(track(3))
    state = usePlayerStore.getState()
    expect(state.queue).toHaveLength(4)
    expect(state.shuffleOrder).toEqual([1, 0, 2, 3])
  })

  it('removeFromQueue sebelum lagu aktif menurunkan index dan meremap order', () => {
    reset({
      queue: queue(4),
      index: 2,
      shuffle: true,
      shuffleOrder: [2, 0, 3, 1],
    })
    const currentId = usePlayerStore.getState().queue[2].id

    usePlayerStore.getState().removeFromQueue(0)

    const state = usePlayerStore.getState()
    expect(state.queue).toHaveLength(3)
    expect(state.index).toBe(1)
    expect(state.queue[state.index].id).toBe(currentId)
    expect(state.shuffleOrder).toEqual([1, 2, 0])
    expect(new Set(state.shuffleOrder)).toEqual(new Set([0, 1, 2]))
  })

  it('removeFromQueue setelah lagu aktif tidak menggeser index', () => {
    reset({
      queue: queue(4),
      index: 1,
      shuffle: true,
      shuffleOrder: [1, 3, 0, 2],
    })

    usePlayerStore.getState().removeFromQueue(3)

    const state = usePlayerStore.getState()
    expect(state.index).toBe(1)
    expect(state.queue[state.index].id).toBe('track-1')
    expect(state.shuffleOrder).toEqual([1, 0, 2])
  })

  it('removeFromQueue tidak menghapus lagu aktif', () => {
    reset({ queue: queue(3), index: 1, shuffle: true, shuffleOrder: [1, 0, 2] })
    usePlayerStore.getState().removeFromQueue(1)
    expect(usePlayerStore.getState().queue).toHaveLength(3)
    expect(usePlayerStore.getState().shuffleOrder).toEqual([1, 0, 2])
  })

  it('reorderQueue memetakan order sehingga lagu aktif tetap sama', () => {
    reset({
      queue: queue(4),
      index: 0,
      shuffle: true,
      shuffleOrder: [0, 1, 2, 3],
    })
    const currentId = usePlayerStore.getState().queue[0].id

    usePlayerStore.getState().reorderQueue(0, 2)

    const state = usePlayerStore.getState()
    expect(state.index).toBe(2)
    expect(state.queue[state.index].id).toBe(currentId)
    expect(state.shuffleOrder).toEqual([2, 0, 1, 3])
  })

  it('advanceForCrossfade memakai indeks eksplisit dan menolak lagu yang sama', () => {
    reset({
      queue: queue(4),
      index: 0,
      shuffle: true,
      shuffleOrder: [0, 2, 1, 3],
    })

    usePlayerStore.getState().advanceForCrossfade(5, 1)
    expect(usePlayerStore.getState().index).toBe(1)
    expect(usePlayerStore.getState().currentTime).toBe(5)

    usePlayerStore.getState().advanceForCrossfade(3, 1)
    expect(usePlayerStore.getState().index).toBe(1)
  })

  it('selector next/previous konsisten untuk antrean satu lagu', () => {
    reset({ queue: queue(1), index: 0, repeat: 'all', shuffle: true, shuffleOrder: [0] })
    const state = usePlayerStore.getState()
    expect(selectNextIndex(state)).toBe(0)
    expect(selectPreviousIndex(state)).toBe(0)
    expect(selectNextIndex(state, { auto: true })).toBe(0)
  })

  it('normalizeShuffleOrder membangun ulang order yang rusak', () => {
    expect(normalizeShuffleOrder([0, 0, 2], 3, 1, true)).toHaveLength(3)
    expect(normalizeShuffleOrder([0, 5, 2], 3, 1, true)).toHaveLength(3)
    expect(normalizeShuffleOrder([0, 1, 2], 3, 1, false)).toEqual([])
    expect(normalizeShuffleOrder([2, 0, 1], 3, 1, true)).toEqual([2, 0, 1])
  })
})

describe('playerStore shuffle persistence', () => {
  beforeEach(() => {
    localStorage.clear()
    reset()
  })

  it('menyimpan versi 8 dan mengikutkan shuffleOrder di partialize', () => {
    expect(options().version).toBe(8)
    const partialize = options().partialize as unknown as (
      state: StoreState,
      version: number,
    ) => Record<string, unknown>
    const partial = partialize({ ...usePlayerStore.getState(), shuffleOrder: [2, 0, 1] }, 8)
    expect(partial.shuffleOrder).toEqual([2, 0, 1])
  })

  it('migrate membangun order untuk data lama yang belum memilikinya', () => {
    const migrated = (options().migrate as unknown as (value: unknown, version: number) => StoreState)({
      queue: queue(4),
      index: 2,
      shuffle: true,
    }, 7)

    expect(migrated.shuffle).toBe(true)
    expect(migrated.shuffleOrder).toHaveLength(4)
    expect(migrated.shuffleOrder[0]).toBe(2)
    expect(new Set(migrated.shuffleOrder)).toEqual(new Set([0, 1, 2, 3]))
  })

  it('merge mempertahankan order valid dan memperbaiki order rusak', () => {
    const merge = options().merge as unknown as (value: unknown, current: unknown) => StoreState
    const valid = merge({ queue: queue(3), index: 1, shuffle: true, shuffleOrder: [2, 0, 1] }, usePlayerStore.getState())
    expect(valid.shuffleOrder).toEqual([2, 0, 1])

    const broken = merge({ queue: queue(3), index: 1, shuffle: true, shuffleOrder: [0, 0, 1] }, usePlayerStore.getState())
    expect(broken.shuffleOrder).toHaveLength(3)
    expect(new Set(broken.shuffleOrder)).toEqual(new Set([0, 1, 2]))
  })

  it('merge tidak memakai order saat shuffle mati', () => {
    const merge = options().merge as unknown as (value: unknown, current: unknown) => StoreState
    const merged = merge({ queue: queue(3), index: 1, shuffle: false, shuffleOrder: [2, 0, 1] }, usePlayerStore.getState())
    expect(merged.shuffleOrder).toEqual([])
  })
})
