/**
 * Latar mesh lembut yang membaca variabel palet dari sampul aktif. Hanya
 * `transform` yang dianimasikan, dan seluruh animasi berhenti saat pengguna
 * meminta gerak minimal.
 */
export default function MeshBackdrop({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`soniv-mesh pointer-events-none absolute inset-0 ${className}`} />
}
