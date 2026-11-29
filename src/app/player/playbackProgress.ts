import { useSyncExternalStore } from 'react'

/**
 * Progres putar dipisahkan dari store Zustand yang dipersistenkan. `timeupdate`
 * hanya menulis dua angka primitif ke penyimpanan di luar React, sehingga
 * pembaruan seekbar tidak menyebabkan pohon komponen bermotion render ulang.
 */

type Listener = () => void

const timeListeners = new Set<Listener>()
const bufferedListeners = new Set<Listener>()

let progressTime = 0
let progressBuffered = 0

function writeTime(value: number): void {
  const next = Number.isFinite(value) ? Math.max(0, value) : 0
  if (next === progressTime) return
  progressTime = next
  for (const listener of timeListeners) listener()
}

function writeBuffered(value: number): void {
  const next = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0
  if (next === progressBuffered) return
  progressBuffered = next
  for (const listener of bufferedListeners) listener()
}

export function publishPlaybackProgress(time: number, buffered: number): void {
  writeTime(time)
  writeBuffered(buffered)
}

export function resetPlaybackProgress(): void {
  writeTime(0)
  writeBuffered(0)
}

function subscribeTime(listener: Listener): () => void {
  timeListeners.add(listener)
  return () => { timeListeners.delete(listener) }
}

function subscribeBuffered(listener: Listener): () => void {
  bufferedListeners.add(listener)
  return () => { bufferedListeners.delete(listener) }
}

export function getProgressTime(): number {
  return progressTime
}

export function getProgressBuffered(): number {
  return progressBuffered
}

export function useProgressTime(): number {
  return useSyncExternalStore(subscribeTime, getProgressTime, getProgressTime)
}

export function useProgressBuffered(): number {
  return useSyncExternalStore(subscribeBuffered, getProgressBuffered, getProgressBuffered)
}
