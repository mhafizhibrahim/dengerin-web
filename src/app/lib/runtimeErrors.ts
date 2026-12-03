import { apiUrl, isDesktopApp } from './api'

export type RuntimeErrorSource = 'error' | 'unhandledrejection' | 'react'

export interface RuntimeErrorEntry {
  id: number
  at: string
  source: RuntimeErrorSource
  message: string
  stack: string
  context: string
}

interface RuntimeErrorInput {
  source: RuntimeErrorSource
  error?: unknown
  message?: string
  stack?: string
  context?: string
}

const MAX_ENTRIES = 30
const MAX_MESSAGE = 600
const MAX_STACK = 4000
const MAX_CONTEXT = 1200

const entries: RuntimeErrorEntry[] = []
const listeners = new Set<(items: RuntimeErrorEntry[]) => void>()

let sequence = 0
let installed = false
let forwarding = false

const REDACTIONS: Array<[RegExp, string]> = [
  [/((?:access_token|id_token|refresh_token|token|api_key|apikey|secret|password|authorization|code)=)[^&\s"'<>]+/gi, '$1[redacted]'],
  [/(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi, '$1[redacted]'],
  [/("(?:access_token|id_token|refresh_token|token|apiKey|password|secret|authorization)"\s*:\s*")[^"]*(")/gi, '$1[redacted]$2'],
  [/(X-Soniv-Token\s*[:=]\s*)[^\s,;]+/gi, '$1[redacted]'],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[redacted-email]'],
]

function clip(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max)}…` : value
}

/** Buang token/kredensial sebelum ringkasan disimpan di memori atau dikirim. */
export function sanitizeRuntimeText(value: string): string {
  let next = value
  for (const [pattern, replacement] of REDACTIONS) next = next.replace(pattern, replacement)
  return next
}

export function describeRuntimeError(error: unknown): string {
  if (error instanceof Error) return error.message || error.name || 'Kesalahan tanpa pesan'
  if (typeof error === 'string') return error
  if (error && typeof error === 'object') {
    try {
      const record = error as Record<string, unknown>
      const message = record.message ?? record.reason ?? record.error
      if (typeof message === 'string' && message) return message
      return JSON.stringify(error)
    } catch {
      return 'Kesalahan objek tidak dapat dibaca'
    }
  }
  return String(error ?? 'Kesalahan tidak diketahui')
}

function errorStack(error: unknown): string {
  if (error instanceof Error && typeof error.stack === 'string') return error.stack
  if (error && typeof error === 'object') {
    const stack = (error as { stack?: unknown }).stack
    if (typeof stack === 'string') return stack
  }
  return ''
}

function notify(): void {
  const snapshot = [...entries]
  for (const listener of listeners) {
    try { listener(snapshot) } catch { /* listener rusak tidak boleh memicu error baru */ }
  }
}

function forwardToBackend(entry: RuntimeErrorEntry): void {
  if (!isDesktopApp || forwarding) return
  const configured = (import.meta.env as Record<string, unknown>).VITE_RUNTIME_ERROR_ENDPOINT
  const endpoint = typeof configured === 'string' ? configured.trim() : ''
  if (!endpoint) return
  forwarding = true
  try {
    const url = /^https?:\/\//i.test(endpoint) ? endpoint : apiUrl(endpoint)
    void fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        at: entry.at,
        source: entry.source,
        message: entry.message,
        stack: entry.stack,
        context: entry.context,
      }),
      keepalive: true,
    }).catch(() => undefined).finally(() => { forwarding = false })
  } catch {
    forwarding = false
  }
}

/** Simpan satu error tersanitasi di ring buffer memori (maksimal 30 entri). */
export function recordRuntimeError(input: RuntimeErrorInput): RuntimeErrorEntry {
  const message = clip(
    sanitizeRuntimeText(input.message?.trim() || describeRuntimeError(input.error)),
    MAX_MESSAGE,
  )
  const stack = clip(
    sanitizeRuntimeText(input.stack?.trim() || errorStack(input.error)),
    MAX_STACK,
  )
  const context = clip(sanitizeRuntimeText(input.context?.trim() ?? ''), MAX_CONTEXT)
  const entry: RuntimeErrorEntry = {
    id: ++sequence,
    at: new Date().toISOString(),
    source: input.source,
    message,
    stack,
    context,
  }
  entries.push(entry)
  if (entries.length > MAX_ENTRIES) entries.splice(0, entries.length - MAX_ENTRIES)
  notify()
  try {
    console.error(`[soniv][${entry.source}] ${entry.message}`, entry.stack || '')
  } catch {
    // Console dapat dibungkus oleh lingkungan yang tidak ramah; logging tidak wajib berhasil.
  }
  forwardToBackend(entry)
  return entry
}

export function getRuntimeErrors(): RuntimeErrorEntry[] {
  return [...entries]
}

export function clearRuntimeErrors(): void {
  entries.length = 0
  notify()
}

export function subscribeRuntimeErrors(listener: (items: RuntimeErrorEntry[]) => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Pasang penangkap global sekali; aman dipanggil berulang. */
export function installRuntimeErrorHandlers(): void {
  if (installed || typeof window === 'undefined') return
  installed = true

  window.addEventListener('error', (event) => {
    const message = event.message || describeRuntimeError(event.error)
    const target = event.target as { tagName?: string; src?: string; href?: string } | null
    const context = target && (target.tagName === 'IMG' || target.tagName === 'SCRIPT' || target.tagName === 'LINK')
      ? `resource:${target.tagName.toLowerCase()} ${target.src || target.href || ''}`
      : ''
    recordRuntimeError({
      source: 'error',
      error: event.error,
      message,
      stack: errorStack(event.error),
      context: [event.filename ? `file:${event.filename}:${event.lineno}:${event.colno}` : '', context]
        .filter(Boolean)
        .join(' '),
    })
  })

  window.addEventListener('unhandledrejection', (event) => {
    recordRuntimeError({
      source: 'unhandledrejection',
      error: event.reason,
      message: describeRuntimeError(event.reason),
    })
  })
}
