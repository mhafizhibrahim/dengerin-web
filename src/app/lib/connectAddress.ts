/** Origin kanonik publik untuk halaman penerima ponsel. */
export const CANONICAL_CONNECT_ORIGIN = 'https://soniv.my.id'
export const CONNECT_PATH = '/connect'

/**
 * `VITE_CONNECT_PUBLIC_URL` dipertahankan untuk kompatibilitas, tetapi default
 * sekarang origin kanonik tanpa path. Nilai berakhiran `/connect` dinormalisasi
 * agar tidak pernah menghasilkan `/connect/connect`.
 */
export const DEFAULT_PUBLIC_CONNECT_URL = (import.meta.env.VITE_CONNECT_PUBLIC_URL || CANONICAL_CONNECT_ORIGIN)
  .trim()
  .replace(/\/+$/, '')
  .replace(/\/connect$/i, '')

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

/** Host publik milik soniv yang boleh menjadi alamat halaman penerima. */
export function isCanonicalConnectHost(hostname: string): boolean {
  const host = normalizeHost(hostname)
  return host === 'soniv.my.id'
    || host === 'www.soniv.my.id'
    || host === 'connect.soniv.my.id'
}

export function isConnectBackendHost(hostname: string): boolean {
  const host = normalizeHost(hostname)
  return isPrivateLanHost(host)
    || isCanonicalConnectHost(host)
    || host.endsWith('.trycloudflare.com')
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
    url.pathname = CONNECT_PATH
    url.search = ''
    url.hash = ''
    return url.toString().replace(/\/$/, '')
  } catch {
    return ''
  }
}

/** URL halaman penerima untuk sebuah base, selalu tepat satu `/connect`. */
function connectUrlFor(base: string): URL {
  const normalized = normalizeComputerAddress(base)
  if (normalized) return new URL(normalized)
  const raw = base.trim() || DEFAULT_PUBLIC_CONNECT_URL
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`
  try {
    const url = new URL(withScheme)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('protokol')
    if (url.username || url.password) throw new Error('kredensial')
    url.pathname = CONNECT_PATH
    url.search = ''
    url.hash = ''
    return url
  } catch {
    return new URL(`${CANONICAL_CONNECT_ORIGIN}${CONNECT_PATH}`)
  }
}

export function buildConnectUrl(base: string, code: string, token?: string): string {
  const url = connectUrlFor(base)
  if (/^\d{6}$/.test(code)) url.searchParams.set('code', code)
  const cleanToken = (token ?? '').trim()
  const host = normalizeHost(url.hostname)
  // Token LAN lama hanya relevan untuk jaringan lokal/tunnel. URL cloud kanonik
  // tidak pernah membawa token agar tautan tetap bersih dan aman dibagikan.
  const tokenAllowed = isPrivateLanHost(host) || host.endsWith('.trycloudflare.com')
  if (tokenAllowed && /^[a-f0-9]{32,128}$/i.test(cleanToken)) url.searchParams.set('token', cleanToken)
  return url.toString()
}

/** Tautan kanonik yang dipakai QR/panel Connect pada mode cloud. */
export function canonicalConnectUrl(code: string): string {
  return buildConnectUrl(DEFAULT_PUBLIC_CONNECT_URL, code)
}

/**
 * `connect.soniv.my.id` adalah alias lama. Arahkan ke origin kanonik sambil
 * mempertahankan kode sesi (dan token LAN bila memang ada).
 */
export function connectSubdomainRedirect(href: string): string | null {
  let url: URL
  try {
    url = new URL(href)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  if (normalizeHost(url.hostname) !== 'connect.soniv.my.id') return null
  const code = url.searchParams.get('code')?.replace(/\D/g, '').slice(0, 6) ?? ''
  const token = url.searchParams.get('token')?.trim() ?? ''
  const target = new URL(CONNECT_PATH, CANONICAL_CONNECT_ORIGIN)
  if (/^\d{6}$/.test(code)) target.searchParams.set('code', code)
  if (/^[a-f0-9]{32,128}$/i.test(token)) target.searchParams.set('token', token)
  return target.toString()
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
    const host = normalizeHost(url.hostname)
    // Alias lama selalu menuju kanonik, termasuk QR yang sudah tercetak.
    if (host === 'connect.soniv.my.id') {
      const target = canonicalConnectUrl(code)
      const sameOrigin = new URL(target).origin === currentOrigin
      return { code, redirectUrl: sameOrigin ? null : target }
    }
    if (isCanonicalConnectHost(host)) {
      if (url.origin === currentOrigin) return { code, redirectUrl: null }
      const target = canonicalConnectUrl(code)
      return { code, redirectUrl: new URL(target).origin === currentOrigin ? null : target }
    }
    if (!isConnectBackendHost(host)) return { code: '', redirectUrl: null }
    if (url.origin === currentOrigin) return { code, redirectUrl: null }
    const target = connectUrlFor(url.toString())
    target.searchParams.set('code', code)
    const token = url.searchParams.get('token')?.trim() ?? ''
    if (/^[a-f0-9]{32,128}$/i.test(token)) target.searchParams.set('token', token)
    return { code, redirectUrl: target.toString() }
  }

  const code = raw.replace(/\D/g, '').slice(0, 6)
  return { code: /^\d{6}$/.test(code) ? code : '', redirectUrl: null }
}
