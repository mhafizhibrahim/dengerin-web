import { Component, type ErrorInfo, type ReactNode } from 'react'
import { describeRuntimeError, recordRuntimeError } from '../app/lib/runtimeErrors'
import { clearSafeUiCache } from '../app/lib/safeUiReset'

interface ErrorBoundaryProps {
  children: ReactNode
  /** Label konteks untuk log, misalnya "root", "app", atau "player". */
  label?: string
}

interface ErrorBoundaryState {
  error: Error | null
  resetStatus: string
}

function readableMessage(error: Error | null): string {
  if (!error) return 'Kesalahan tidak diketahui.'
  return describeRuntimeError(error)
}

export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null, resetStatus: '' }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    recordRuntimeError({
      source: 'react',
      error,
      message: readableMessage(error),
      context: [`boundary:${this.props.label ?? 'root'}`, info.componentStack ?? ''].filter(Boolean).join('\n'),
    })
  }

  private reload = (): void => {
    if (typeof window !== 'undefined') window.location.reload()
  }

  private resetUi = (): void => {
    const removed = clearSafeUiCache()
    this.setState({
      resetStatus: removed.length
        ? `Cache UI dibersihkan (${removed.length} item). Memuat ulang…`
        : 'Tidak ada cache UI yang tersisa. Memuat ulang…',
    })
    if (typeof window !== 'undefined') window.setTimeout(() => window.location.reload(), 350)
  }

  render() {
    const { error, resetStatus } = this.state
    if (!error) return this.props.children

    const message = readableMessage(error)
    const details = error.stack || ''

    return (
      <div className="fixed inset-0 z-[200] flex items-center justify-center overflow-y-auto bg-canvas px-5 py-10 text-ink">
        <section className="w-full max-w-2xl rounded-3xl bg-panel p-7 shadow-[0_24px_80px_rgba(0,0,0,0.5)] sm:p-9">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted">soniv</p>
          <h1 className="mt-3 text-3xl font-extrabold leading-tight tracking-[-0.04em] text-ink sm:text-4xl">
            Terjadi kesalahan tak terduga
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-secondary">
            Tampilan ini berhenti agar kesalahan tidak menyebar ke seluruh aplikasi. Coba muat ulang,
            atau bersihkan cache UI bila masalah muncul lagi.
          </p>

          <div className="mt-6 rounded-2xl bg-elevated p-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">Ringkasan</p>
            <p className="mt-2 break-words text-sm font-semibold text-ink">{message}</p>
            {import.meta.env.DEV && details && (
              <pre className="mt-3 max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-canvas p-3 text-[11px] leading-relaxed text-secondary">
                {details}
              </pre>
            )}
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={this.reload}
              className="rounded-full bg-accent px-5 py-2.5 text-sm font-bold text-canvas transition-transform duration-200 hover:scale-[1.03] active:scale-95"
            >
              Muat Ulang
            </button>
            <button
              type="button"
              onClick={this.resetUi}
              className="rounded-full bg-elevated px-5 py-2.5 text-sm font-bold text-secondary transition-colors duration-200 hover:bg-hover hover:text-ink"
            >
              Reset Cache UI Aman
            </button>
          </div>

          {resetStatus && (
            <p className="mt-4 text-xs font-semibold text-accent" role="status">{resetStatus}</p>
          )}

          <p className="mt-4 text-[11px] leading-relaxed text-muted">
            Playlist, lagu disukai, dan riwayat aktivitas tidak dihapus oleh pemulihan ini.
          </p>
        </section>
      </div>
    )
  }
}
