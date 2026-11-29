# DESIGN_RULES — Dengerin Web

Aturan ini mengikat seluruh komponen di `src/`. Targetnya: halaman terasa satu keluarga dengan aplikasi Android **Dengerin v1.3.0**, bukan template generik.

## 1. Palet warna

Token didefinisikan sekali di `src/index.css` melalui `@theme`.

| Peran | Token Tailwind | Hex |
| --- | --- | --- |
| Kanvas utama | `bg-canvas` | `#121212` |
| Permukaan kartu | `bg-panel` | `#181818` |
| Permukaan elevated | `bg-elevated` / `bg-elevated-2` | `#222222` / `#282828` |
| Hover | `bg-hover` | `#2A2A2A` |
| Teks utama | `text-ink` | `#FFFFFF` |
| Teks sekunder | `text-secondary` | `#A7A7A7` |
| Teks redup | `text-muted` | `#727272` |
| Aksen | `bg-accent` / `text-accent` | `#24D065` |

Aksen hijau **hanya** untuk: tombol aksi utama, indikator aktif, dan pendaran halus. Tidak untuk seluruh judul, tidak untuk dekorasi berlebihan.

## 2. Permukaan, bukan garis

- Dilarang `border: 1px solid` pada kartu, tombol sekunder, dan kotak fitur.
- Pemisahan memakai kontras permukaan (`#121212` → `#181818` → `#242424`) dan ruang napas yang lega.
- Kartu memakai `rounded-3xl`, padding `p-6` sampai `p-8`, jarak antar kartu `gap-4` ke atas.
- Tombol sekunder memakai `bg-elevated` dan hover `bg-hover`, tanpa garis tepi.

## 3. Tipografi

- Font: `Plus Jakarta Sans`, dimuat dari Google Fonts di `index.html`.
- Judul utama: `clamp(2.35rem, 5.2vw, 4.25rem)`, `font-extrabold`, `tracking-[-0.045em]`, `leading-[1.05]`.
- Judul seksi: `text-3xl` sampai `text-4xl`, `font-bold`, tracking negatif.
- Body: `text-sm` sampai `text-base`, `leading-relaxed`, warna `text-secondary`.
- Label kecil/eyebrow: `text-[11px]`, `font-bold`, `uppercase`, `tracking-[0.18em]`, warna `text-muted`.

## 4. Bahasa dan isi

- Bahasa Indonesia yang singkat, lugas, langsung ke manfaat nyata.
- Dilarang: istilah komersial apa pun, istilah akses terbatas, ajakan pergantian paket, klaim biaya rekaan, dan materi promosi rekaan — dalam bentuk apa pun, termasuk di nama kelas dan komentar kode.
- Kata yang dilarang sengaja **tidak dituliskan** di dokumen ini supaya pemeriksaan grep di seluruh repo tetap menghasilkan 0 temuan.
- Tidak ada angka atau klaim teknis yang tidak bisa dijelaskan di kode (misalnya `0 MB` merujuk pada perilaku prefetch).

## 5. Animasi

- Hanya `transform` dan `opacity` yang dianimasikan (GPU-friendly).
- Easing: `cubic-bezier(0.22, 1, 0.36, 1)` lewat utilitas `ease-soft`.
- Durasi: `200–500ms` untuk interaksi, `1.2–2s` untuk simulasi ritmis (lirik/progress).
- Efek glow memakai blur radial bertint hijau dengan opacity rendah.
- Wajib menghormati `prefers-reduced-motion: reduce`: semua animasi dan transisi dimatikan.

## 6. Responsivitas

- Rentang wajib: `360px` → `1440px+`.
- Mobile: satu kolom, padding `px-5`, tombol ditumpuk.
- `md` (768px): grid fitur dua kolom, navbar menampilkan tautan tengah.
- `lg` (1024px): hero dua kolom, grid rilis dua kolom.
- Desktop lebar: kontainer `max-w-7xl` terpusat, tidak melebar tak terbatas.

## 7. Komponen kustom

- Logo memakai mark vektor asli Dengerin: `pathData` dan viewport `108×108` disalin langsung dari `ic_dengerin_mark.xml` di proyek Android. Tidak boleh di-tracing, di-generate ulang, atau diganti ikon pihak ketiga. Salinan transparan ada di `public/dengerin-logo.svg` untuk favicon.
- Mockup HP menampilkan screenshot asli aplikasi. Ilustrasi mini lain (gradien sampul, lockscreen, meter data) dibangun dari elemen DOM + CSS, bukan aset stok.
- Halaman dipisah per rute (`/`, `/pembaruan`, `/cara-pasang`) dengan `<Navbar />` dan `<Footer />` bersama. Rute `/app` disiapkan untuk tahap berikutnya.

## 8. Checklist sebelum commit

- [ ] `npm run build` sukses, 0 error TypeScript.
- [ ] Grep terma terlarang di seluruh repo: 0 hasil.
- [ ] Tidak ada `border` 1px pada kartu/tombol sekunder/kotak fitur.
- [ ] Cek lebar 360px, 768px, dan 1440px di browser.
- [ ] Semua konfigurasi rilis hanya ada di `src/config/release.ts`.
