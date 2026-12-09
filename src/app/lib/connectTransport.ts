export type ConnectTransportMode = 'cloud' | 'lan'

/**
 * Connect sekarang memakai LAN/IP secara bawaan. Cloud hanya bisa dipilih
 * eksplisit lewat `VITE_CONNECT_TRANSPORT=cloud`; nilai lain selalu LAN.
 * Parameter kedua tidak dipakai lagi, tetapi dipertahankan agar pemanggil
 * dan test lama tetap kompatibel.
 */
export function resolveConnectTransport(
  env?: string,
  _firebaseReady?: boolean,
): ConnectTransportMode {
  const value = (env ?? import.meta.env.VITE_CONNECT_TRANSPORT ?? '').trim().toLowerCase()
  return value === 'cloud' ? 'cloud' : 'lan'
}
