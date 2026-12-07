export const DEFAULT_PUBLIC_CONNECT_URL = (import.meta.env.VITE_CONNECT_PUBLIC_URL || 'https://connect.soniv.my.id').trim().replace(/\/+$/, '')

function normalizeHost(hostname: string): string {
  return hostname.trim().toLowerCase().replace(/^\[|\]$/g, '')
}

export function isPrivateLanHost(hostname: string): boolean {
  const host = normalizeHost(hostname)
  return host === 'localhost'
    || host === '127.0.0.1'
    || host === '::1'
    || host === '0.0.0.0'
    || host.endsWith('.local')
    || /^10\./.test(host)
    || /^192\.168\./.test(host)
    || /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    || /^169\.254\./.test(host)
    || /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host)
    || /^fc/i.test(host)
    || /^fd/i.test(host)
    || /^fe80:/i.test(host)
}

export function isConnectBackendHost(hostname: string): boolean {
  const host = normalizeHost(hostname)
  return isPrivateLanHost(host) || host === 'connect.soniv.my.id' || host.endsWith('.trycloudflare.com')
}

export function normalizeComputerAddress(input: string): string {
  const raw = input.trim()
  if (!raw) return ''
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `http://${raw}`
  try {
    const url = new URL(withScheme)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return ''
    if (url.username || url.password) return ''
    if (!isConnectBackendHost(url.hostname)) return ''
    url.pathname = '/connect'
    url.search = ''
    url.hash = ''
    return url.toString().replace(/\/$/, '')
  } catch {
    return ''
  }
}

export function buildConnectUrl(base: string, code: string, token?: string): string {
  const normalized = normalizeComputerAddress(base) || `${DEFAULT_PUBLIC_CONNECT_URL}/connect`
  const url = new URL(normalized)
  if (/^\d{6}$/.test(code)) url.searchParams.set('code', code)
  const cleanToken = (token ?? '').trim()
  if (/^[a-f0-9]{32,128}$/i.test(cleanToken)) url.searchParams.set('token', cleanToken)
  return url.toString()
}

export function resolveScannedConnectTarget(value: string, currentOrigin: string): { code: string; redirectUrl: string | null } {
  const raw = value.trim()
  if (!raw) return { code: '', redirectUrl: null }

  let url: URL | null = null
  try {
    url = new URL(raw)
  } catch {
    url = null
  }

  if (url && (url.protocol === 'http:' || url.protocol === 'https:')) {
    const code = url.searchParams.get('code')?.replace(/\D/g, '').slice(0, 6) ?? ''
    if (!/^\d{6}$/.test(code)) return { code: '', redirectUrl: null }
    if (!isConnectBackendHost(url.hostname)) return { code: '', redirectUrl: null }
    if (url.origin === currentOrigin) return { code, redirectUrl: null }
    url.pathname = '/connect'
    url.hash = ''
    const clean = new URL(url.toString())
    clean.search = ''
    clean.searchParams.set('code', code)
    return { code, redirectUrl: clean.toString() }
  }

  const code = raw.replace(/\D/g, '').slice(0, 6)
  return { code: /^\d{6}$/.test(code) ? code : '', redirectUrl: null }
}
