import { useEffect, useRef } from 'react'
import { audioEngine } from '../player/audioEngine'
import { usePlayerStore } from '../store/playerStore'

const BAR_COUNT = 56

function accentColor(): string {
  if (typeof window === 'undefined') return '#25F16B'
  const value = getComputedStyle(document.documentElement).getPropertyValue('--soniv-accent').trim()
  return value || '#25F16B'
}

/**
 * Visualizer ringan: satu canvas, satu loop rAF, tanpa state React per frame.
 * Analyser di-cache sekali dan loop berhenti saat pause/tab tersembunyi, jadi
 * tidak ada `ensureContext`/`resume` yang dipanggil 60 kali per detik.
 */
export default function AudioVisualizer({ className = '' }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const enabled = usePlayerStore((state) => state.visualizerEnabled)
  const isPlaying = usePlayerStore((state) => state.isPlaying)

  useEffect(() => {
    if (!enabled) return
    if (typeof window === 'undefined') return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (reduce?.matches) return

    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const frequency = new Uint8Array(1024)
    const smoothed = new Float32Array(BAR_COUNT)
    const color = accentColor()
    let raf = 0
    let analyser: AnalyserNode | null = null

    const render = (silent: boolean) => {
      const width = canvas.width
      const height = canvas.height
      ctx.clearRect(0, 0, width, height)
      if (!silent && analyser) analyser.getByteFrequencyData(frequency)

      const gap = 2
      const barWidth = (width - gap * (BAR_COUNT - 1)) / BAR_COUNT
      for (let index = 0; index < BAR_COUNT; index += 1) {
        const sourceIndex = Math.floor((index / BAR_COUNT) * 160) + 2
        const target = silent || !analyser ? 0 : frequency[sourceIndex] / 255
        smoothed[index] += (target - smoothed[index]) * 0.28
        const value = Math.max(0.02, Math.min(1, smoothed[index]))
        const barHeight = value * height
        const x = index * (barWidth + gap)
        ctx.globalAlpha = 0.35 + value * 0.6
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.roundRect(x, height - barHeight, barWidth, barHeight, barWidth / 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }

    const stop = () => {
      if (raf) window.cancelAnimationFrame(raf)
      raf = 0
    }

    const frame = () => {
      raf = 0
      if (document.hidden || !usePlayerStore.getState().isPlaying) {
        render(true)
        return
      }
      analyser = analyser ?? audioEngine.getAudioAnalyser()
      render(!analyser)
      raf = window.requestAnimationFrame(frame)
    }

    const start = () => {
      stop()
      if (document.hidden || !usePlayerStore.getState().isPlaying) {
        render(true)
        return
      }
      analyser = audioEngine.primeAudioGraph() ?? audioEngine.getAudioAnalyser()
      raf = window.requestAnimationFrame(frame)
    }

    const onVisibility = () => start()
    document.addEventListener('visibilitychange', onVisibility)
    start()
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [enabled, isPlaying])

  if (!enabled) return null

  return (
    <div className={`w-full min-w-0 max-w-full overflow-hidden ${className}`} aria-hidden="true">
      <canvas ref={canvasRef} width={480} height={44} className="block h-11 w-full max-w-full opacity-90" />
    </div>
  )
}
