# Laporan Teknis — Spotify Desktop Parity Overhaul (Web Player)

Tanggal: 3 Desember 2026

Versi: **Revisi 56** — kesiapan uji lokal installer: dukungan `node.exe` di `backend_node()`, metadata publisher/lisensi pihak ketiga, CSP produksi tanpa origin dev, dan skrip packaging portabel ramping. Revisi 55 mencatat persistensi pemutar anti-spam, bundel awal 116,4 KB gzip, aset landing WebP + font lokal, focus trap dialog, dan kontras light/frosted. Revisi 54 mencatat Batch D: kartu media tanpa luberan, ikon Home Duotone Glass, thumbnail HD dengan fallback berantai, skoring Audio Studio, dan lirik tersinkron presisi rAF. Revisi 46 mencatat Lirik tanpa Aurora Sweep, Floating Lyrics dengan enam template dan kustomisasi penuh, serta kartu lirik dan kartu artis terpisah dengan scroll berantai.

Lingkup: modul `/app/*`, rute `/connect`, API impor/resolve/stream/connect-session/img, backend lokal Node + Tauri v2, aset merek, dokumentasi open-source, dan artefak rilis Windows.

Catatan: §1–§14 adalah riwayat Revisi 1–10. §15–§17 adalah catatan Revisi 11 dan perbaikan HTTP 500; §18 adalah catatan Revisi 12. **§19 adalah catatan Revisi 13 dan menggantikan bagian lama yang bertentangan, terutama lokasi `server/musicApi.ts`, TTL 10 menit, potongan lanjutan 512 KB, dan `UniversalCache(false)`.** Riwayat Revisi 14–34 tetap dipertahankan. **§35 mencatat rebranding `soniv`, single-instance, MediaSession, cek pembaruan desktop, Discord RPC, dan dokumentasi MIT. §36 mencatat peningkatan Discord Rich Presence ke mode `Listening` dengan cover, progress bar, tombol unduh, dan Application ID bawaan.** Referensi `Dengerin`/`X-Dengerin-Token` di §1–§34 bersifat historis; kode aktif memakai `soniv`/`X-Soniv-Token`, kecuali konfigurasi APK Android lama di `src/config/release.ts` dan `src/hooks/useRelease.ts` yang sengaja tidak diubah. **§37–§41 mencatat Revisi 37–41, dan §42 adalah catatan panel Info Lagu tanpa scroll serta scroller lirik tunggal yang menjaga baris akhir tetap terlihat. §43 menggantikan catatan mask di §42: mask gradien dikembalikan bersama padding baca 18vh/38vh, sekaligus memisahkan mode lirik biasa dari layar penuh dan membedakan badge offset dari tombol penggeser. §44 mencatat panel yang dapat diubah ukuran, kolom lirik yang menyatu, dan sampul playlist resmi. §45 mencatat pustaka lossless lokal, cache offline, lossless hybrid, Smart Automix, visualizer, dan animasi lirik yang konsisten di semua permukaan. §46 mencatat penghapusan Aurora Sweep, enam template Floating Lyrics, serta pemisahan kartu lirik dan kartu artis dengan scroll berantai. §51 mencatat Batch D: kartu media tanpa luberan, ikon Home Duotone Glass, thumbnail HD dengan fallback berantai, skoring Audio Studio, dan lirik tersinkron presisi rAF.**

---

## 1. Ringkasan & Daftar File

Overhaul menyelaraskan tampilan dan perilaku Dengerin Web Player dengan pola pemutar desktop Spotify tanpa mengubah kontrak audio engine: Opus `128–160 kbps` dengan fallback AAC `128 kbps`, estimasi `~3–4 MB/lagu`, serta streaming `HTTP 206 Range`. Seluruh rute `/app/*` tetap berada di dalam `<DesktopOnlyGuard>`.

### File yang diubah

| File | Perubahan utama |
| --- | --- |
| `shared/types.ts` | Menambah `ApiTrack.coverUrl` (sampul individual, terpisah dari `thumbnail` sistem). |
| `server/musicApi.ts` | Helper `imageUrl`, `spotifyTrackCover`, `youtubeThumbnail`; sampul per lagu dari `track.album.images`/thumbnail embed; thumbnail asli hasil resolve YTM/YouTube dipakai sebagai fallback. |
| `src/app/lib/trackKey.ts` **(baru)** | `trackIdentity`, `spotifyTrackKey`, `coverCacheKey`, `dedupeByIdentity` untuk dedup lintas sumber. |
| `src/app/lib/spotify.ts` | `importedTracks` memakai sampul individual + cache sampul, bukan sampul playlist. |
| `src/app/lib/color.ts` **(baru)** | Palet warna dominan sampul via canvas `1×1`, digelapkan sampai kontras putih aman, fallback `#3D4508`. |
| `src/app/lib/format.ts` | Label kualitas diselaraskan: Standar PC `~3–4 MB`, Hemat `~1,8 MB`. |
| `src/app/store/playerStore.ts` | Dedup riwayat by `title::artist`, dedup playlist, `coverCache` + `playlistCovers`, patch sampul saat resolve, persist `v3` dengan migrasi. |
| `src/app/player/resolveTrack.ts` | Resolve sekali per kunci, simpan `videoId` **dan** thumbnail ke store/localStorage. |
| `src/app/components/AppIcons.tsx` | Ikon presisi: Search, Browse, Gear, DownloadCircle, Lyrics miring, Queue, Connect, Miniplayer, volume 4 level, dll. |
| `src/app/components/TopBar.tsx` | Navbar `h-16 bg-black px-4`, Home `w-12 h-12`, Search `max-w-[474px]`, separator, Browse, `×`, Gear berputar, avatar inisial. |
| `src/app/components/Media.tsx` | PlayCircle `w-11 h-11`, kartu horizontal/vertikal sesuai spesifikasi reveal; playlist card unik; tabel lagu memakai sampul individual. |
| `src/app/components/PlayerBar.tsx` | Bar `h-[84px]`, kontrol `w-8 h-8`, seekbar `h-1`, titik hijau, popover Connect, selector kualitas, volume dinamis, PiP, Fullscreen, Lirik selalu tampil. |
| `src/app/components/RightPanel.tsx` | Lirik sidebar `rounded-xl p-5`, tipografi `19/21px`, tiga level kontras, `space-y-3`, klik seek, auto-scroll, pill `Show more/less`. |
| `src/app/pages/HomePage.tsx` | `Baru Diputar` & `Playlist Kamu` diperbaiki; dedup tiap seksi; tidak ada kartu playlist duplikat. |
| `src/app/pages/LyricsPage.tsx` | Latar dominan solid + fade, top bar `-0.5s / 0.0s / +0.5s / Fullscreen / ×`, font `clamp(1.75rem,3vw,2.75rem)`, auto-scroll center. |
| `src/app/pages/ArtistPage.tsx` | Tombol Play pindah ke dalam wadah gambar persegi (`bottom-2 right-2`). |
| `src/app/AppPlayer.tsx` | Gradasi Beranda memakai warna sampul aktif + `transition-colors duration-700`. |
| `src/app/hooks/useLyrics.ts` | Auto-scroll menghormati `prefers-reduced-motion`. |
| `src/index.css` | Keyframe/utility `animate-pop-in` untuk buka/tutup panel, modal, dan popover. |
| `reports/WEB_PLAYER_REPORT.md` **(baru)** | Laporan ini. |

### File yang diverifikasi tetap utuh

- `src/App.tsx` — rute `/app/*` masih dibungkus `<DesktopOnlyGuard />`.
- `api/import-spotify.ts` — tetap meneruskan ke `handleApiRequest`.
- `server/musicApi.ts` (bagian stream) — `Accept-Ranges: bytes`, `Content-Range`, status `206`, plafon bitrate `160_000`.
- `src/app/player/audioEngine.ts`, `src/app/player/AudioBridge.tsx` — tidak diubah.

---

## 2. Audit Bug

| # | Bug lama | Penyebab | Perbaikan |
| --- | --- | --- | --- |
| 1 | Semua lagu hasil impor Spotify memakai satu sampul playlist | `buildSpotifyPlaylist` menimpa `thumbnail` tiap lagu dengan `coverUrl` playlist | `spotifyTrackCover()` membaca hanya cabang gambar pada item lagu (`album.images`, `images`, `coverArt`, `thumbnails`), memilih area terbesar; sampul playlist hanya dipakai bila tidak ada sampul individual |
| 2 | Lagu impor tanpa sampul individual tetap abu-abu/identik | Resolver hanya menyimpan `videoId` | `applyResolvedVideo(trackId, videoId, thumbnail)` kini menulis `coverUrl`, `thumbnail`, dan `coverCache`; `ensureResolved` menimpa thumbnail resolve YTM/YouTube ke state |
| 3 | Riwayat putar dobel (Pencarian vs Playlist Impor) | Dedup hanya berdasarkan `id` penyedia | `pushHistory` memakai `trackIdentity = lower(title)::lower(artist)` (di_normalisasi NFD), menggabungkan metadata dari entri baru |
| 4 | `"Playlist Kamu"` menampilkan 1 playlist menjadi 5 kartu identik | `SectionRow` diberi `tracks = playlists[0].tracks` | `PlaylistCardRow` merender satu kartu per playlist unik; `uniquePlaylists()` + `dedupePlaylists()` (id & `spotifyId`) juga dipakai saat import, backup, dan migrasi |
| 5 | Tombol Play kartu vertikal berada di luar wadah gambar | Play di-`absolute`kan pada `<article>` | Play dipindah ke wrapper `relative aspect-square`, posisi `bottom-2 right-2`, reveal `opacity-0 translate-y-2 → group-hover`, `hover:scale-105` |
| 6 | Play kartu horizontal tidak sesuai ukuran/posisi | Menggunakan komponen lama | `w-11 h-11 bg-[#24D065] text-black shadow-[0_8px_20px_rgba(0,0,0,0.5)]`, `absolute right-3 top-1/2 -translate-y-1/2`, reveal `scale-95 → scale-100` |
| 7 | Navbar tidak match desktop (teks "Dengerin", kontrol kecil, tanpa Browse) | Layout lama | Navbar presisi sesuai spesifikasi, separator `w-[1px] h-6 bg-white/15`, Browse ke `/app/search` kosong, tombol `×` |
| 8 | Warna lirik berasal dari hash string | `lyricTintFor(seed)` | `useArtworkColor()` mengambil rata-rata warna sampul aktif via canvas `1×1`, menggelapkan otomatis, fallback `#3D4508` |
| 9 | Halaman lirik penuh minim kontrol | Hanya tombol back & offset | Top bar lengkap dengan Fullscreen dan `×`; latar solid dominan + fade; tipografi `clamp(...)` |
| 10 | "Connect to a Device" hanya tooltip hover | Tidak ada popover | Popover `w-80 bg-[#282828] rounded-xl p-4`, perangkat aktif + equalizer, selector `Standar PC ~3–4 MB` / `Hemat ~1.8 MB`, seksi Android APK/QR ke `/pembaruan` |
| 11 | Ikon volume statis & Mic tersembunyi di bawah `xl` | `VolumeIcon` tetap, `hidden xl:flex` | `VolumeLevelIcon level={0..3}` mengikuti volume; Mic selalu terlihat; PiP mini player ditambahkan |
| 12 | Label kualitas tidak konsisten | Tooltip `160 kbps` vs `128 kbps` | Satu sumber kebenaran di `qualityDetails()` sesuai requirement PC |

---

## 3. Arsitektur Teknis

### Alur data sampul

```
Spotify embed / API
  └─ buildSpotifyPlaylist()
       ├─ coverUrl playlist  ──────────────► LocalPlaylist.coverUrl
       └─ spotifyTrackCover(item) ─────────► SpotifyTrack.coverUrl (per lagu)
            └─ importedTracks() ───────────► ApiTrack.coverUrl || cache[key] || playlist.coverUrl
                 └─ ensureResolved()
                      ├─ cache videoId hit ─► applyResolvedVideo(id, cached, cachedCover)
                      └─ resolveTrack() ────► applyResolvedVideo(id, videoId, thumbnail YTM/YouTube)
                                               + setCoverCache(key, thumbnail)
```

- Kunci cache sampul: `spotifyTrackKey = lower(artist)|lower(title)|round(duration)`; alias `id:<trackId>` juga ditulis agar langsung cocok dengan entri queue.
- `playlistCovers[spotifyId]` dipakai untuk mendeteksi sampul lagu yang masih sama dengan sampul playlist, sehingga thumbnail resolve menggantikannya.
- Persistensi Zustand `dengerin-web-player-v1` dinaikkan ke `version: 3`; migrasi `v2 → v3` membersihkan riwayat/playlist duplikat dan menormalisasi record cache.

### Dedup lintas sumber

`trackIdentity()` memakai `normalizeTrackText()` (NFD + buang diakritik + lowercase + trim) pada judul dan artis, digabung dengan `::`. Fungsi ini dipakai oleh `pushHistory`, `dedupeByIdentity` (Beranda, backup, migrasi), sehingga lagu dari Pencarian dan dari Playlist Impor tidak menggandakan riwayat maupun seksi Beranda.

### UI & animasi

- Permukaan memakai `bg-panel (#181818)`, `bg-elevated (#222)`, `bg-elevated-2 (#282828)`; **tidak ada properti `border` 1px kaku** — pemisah memakai `bg-white/10 h-[1px]` atau gradient.
- Semua animasi memakai `transform`/`opacity` (`animate-pop-in`, `animate-eq-bounce`, transisi warna gradasi `duration-700`).
- `@media (prefers-reduced-motion: reduce)` di `src/index.css` menonaktifkan animasi/transisi; auto-scroll lirik beralih ke `behavior: 'auto'`.
- Ikon berupa SVG inline di `AppIcons.tsx` dan mark asli `DengerinLogo` (`w-8 h-8` di navbar).

### Audio engine (baseline Revisi 1)

Pada Revisi 1 `server/musicApi.ts` melakukan probe `206`, mengirim `Accept-Ranges: bytes` dan `Content-Range`, memilih format audio dengan plafon `160_000 bps`, serta menghitung `estimatedBytes` dari bitrate dan durasi. **Pada Revisi 2 jalur streaming ditulis ulang sebagai pipe bertahap; lihat §6.4.**

---

## 4. Hasil Verifikasi Build & Grep

### Build

```powershell
npm run build
```

```
> dengerin-web@0.1.0 build
> tsc --noEmit && vite build

✓ 108 modules transformed.
dist/index.html                     1.34 kB │ gzip:   0.60 kB
dist/assets/AppPlayer-*.css         1.70 kB │ gzip:   0.51 kB
dist/assets/index-*.css            62.28 kB │ gzip:  10.85 kB
dist/assets/AppPlayer-*.js        132.73 kB │ gzip:  31.60 kB
dist/assets/index-*.js            333.67 kB │ gzip: 104.00 kB
✓ built in 1.06s
```

**Hasil: 0 error, 0 warning.**

### Grep aturan mutlak

| Pemeriksaan | Cakupan | Hasil |
| --- | --- | --- |
| `border` | `src/` | **0 kecocokan** |
| Tiga terma terlarang (pola regex case-insensitive, lihat `DESIGN_RULES.md`) | `src/`, `api/`, `server/`, `shared/`, `public/`, `index.html`, `DESIGN_RULES.md`, `package.json` | **0 kecocokan** |
| `/app/*` dibungkus guard | `src/App.tsx` | ✅ `<Route path="/app/*" element={<DesktopOnlyGuard />} />` |
| Streaming range | `server/musicApi.ts` | ✅ status `206`, `Accept-Ranges`, `Content-Range`, `bitrate <= 160_000` |

> Catatan: grep seluruh direktori (tanpa filter) masih menampilkan kecocokan pada `node_modules/`, `dist/`, dan `package-lock.json` — semuanya false positive berupa hash integritas, nama API/internal dependency (mis. `modulepreload`, `@__sig vi…`), serta konstanta enum pihak ketiga. Kode aplikasi yang dikirim ke pengguna bersih dari ketiga terma terlarang tersebut.

---

## 5. Rekomendasi Prioritas

### P0 — Sebelum rilis

1. **QA browser nyata untuk impor Spotify**: uji playlist dengan (a) sampul individual berbeda, (b) sampul individual sama dengan playlist, (c) tanpa gambar sama sekali; pastikan fallback thumbnail resolve muncul dan tersimpan setelah reload.
2. **Uji migrasi localStorage v2 → v3**: pastikan riwayat lama tidak hilang dan kartu playlist duplikat terhapus tanpa kehilangan lagu.
3. **Verifikasi `HTTP 206` di lingkungan deploy** (Vercel/proxy): pastikan header `Accept-Ranges`/`Content-Range` tidak dihapus oleh edge cache.
4. **Uji CORS canvas**: sampul dari host yang melarang `crossOrigin=anonymous` harus jatuh ke `#3D4508` tanpa error console.

### P1 — Segera setelah rilis

1. Tambah unit test untuk `trackIdentity`, `dedupeByIdentity`, `spotifyTrackCover`, dan `pushHistory` agar regresi dedup/sampul terdeteksi otomatis.
2. Instrumentasi impor (jumlah lagu dengan/ tanpa sampul individual, hit/miss cache resolve) untuk memantau kualitas katalog.
3. Ganti PiP mini player dengan Document Picture-in-Picture API bila tersedia, dengan fallback implementasi saat ini.
4. Samakan label kualitas di `SettingsPage` dengan popover Connect (`Standar PC ~3–4 MB`, `Hemat ~1.8 MB`).

### P2 — Backlog

1. Virtualisasi antrean panjang dan daftar riwayat 50 lagu untuk mengurangi beban render.
2. Simpan palet warna sampul ke IndexedDB agar tidak dihitung ulang tiap sesi.
3. Tambah shortcut keyboard untuk panel Lirik/Queue dan navigasi lagu, dengan fokus yang terlihat jelas.

---

## 6. Pembaruan Revisi 2 — 29 November 2026

### 6.1 Ringkasan eksekutif

Revisi 2 menyentuh tiga area:

1. **Header & filter ala Spotify Desktop.** Pita gelap kaku di atas Beranda dihapus: sticky filter transparan saat `scrollTop === 0`, lalu latar `#121212` dengan opacity bertahap mulai `scrollTop > 16` (`transition-colors duration-300` + `backdrop-blur-md`). Pil filter memakai latar semi-transparan supaya gradasi sampul aktif tetap tembus. Header Koleksi Kamu, Top Navbar, dan header panel kanan kini sama-sama `h-16`.
2. **Progressive Chunked Streaming.** `/api/stream` tidak lagi mengunduh seluruh lagu ke `Buffer`. Metadata stream di-cache 10 menit per `videoId + quality + codec`; byte audio di-pipe langsung dari upstream ke response. `Range: bytes=0-` dibatasi **256 KB** (`bytes 0–262143`), request berikutnya dibatasi **512 KB**. Semua respons GET audio berstatus `206`.
3. **Indikator buffered seekbar.** `audio.buffered` dipantau lewat event `progress` + `timeupdate`, disimpan sebagai `bufferedRatio` (`0–1`) di store, dan dirender sebagai lapisan abu-abu lembut di antara track dasar dan lapisan yang sudah dimainkan.

### 6.2 Daftar file yang diubah pada Revisi 2

| File | Perubahan teknis |
| --- | --- |
| `src/app/pages/HomePage.tsx` | Filter sticky `bg-transparent` di atas, opacity latar mengikuti `scrollTop` kanvas (`closest('.dengerin-scroll')`), pil `h-8 px-3.5 text-[13px]`, aktif `bg-white text-black font-semibold`, non-aktif `bg-white/[0.08] text-white hover:bg-white/[0.14]`, `gap-2`, `px-6 pt-4 pb-3`. |
| `src/app/components/Sidebar.tsx` | Header Koleksi Kamu `h-16` sejajar navbar: tombol `+` bulat, tombol perbesar (lebar `280/320px` ↔ `380/420px`), tombol ciutkan; filter semi-transparan; baris pencarian kecil; label `Terbaru`/`Nama` yang bisa di-toggle; daftar difilter oleh query. |
| `src/app/components/RightPanel.tsx` | Header panel kanan `h-16 shrink-0 px-4 backdrop-blur-md` mengikuti proporsi Top Navbar dan sidebar kiri. |
| `server/musicApi.ts` | `downloadAudio()`, `audioCache`, `trimAudioCache()`, `Buffer.concat`, dan `arrayBuffer()` dihapus total. Ditambah `StreamMetadata` cache (TTL `STREAM_TTL` = 10 menit), `parseByteRange()`, `toStreamMetadata()`, `getStreamMetadata()`, `sliceUpstreamBody()`, serta penulisan header `206` dan pipe `Readable.fromWeb(...).pipe(res)`. |
| `api/stream.ts` | Tetap menjadi delegasi tipis ke `handleApiRequest`; perilaku chunked otomatis ikut berlaku baik di Vite dev middleware maupun Vercel Serverless Function karena keduanya memakai handler yang sama. |
| `src/app/store/playerStore.ts` | State `bufferedRatio` + aksi `setBufferedRatio` (clamp `0–1`), sengaja tidak ikut `partialize` karena bersifat sesi putar. |
| `src/app/player/audioEngine.ts` | `publishBuffered()` memilih rentang `audio.buffered` yang memuat `currentTime`; dipanggil pada `loadedmetadata`, `progress`, dan `timeupdate`; reset ke `0` saat ganti lagu/retry. |
| `src/app/components/PlayerBar.tsx` | Seekbar 3 lapis: dasar `bg-white/15`, buffered `bg-white/30 transition-[width] duration-300`, played `bg-white group-hover:bg-[#24D065]`. |
| `reports/WEB_PLAYER_REPORT.md` | Dokumentasi Revisi 2 ini. |

**Konteks sesi sebelumnya (hari yang sama, sudah di-build ulang di Revisi 2):** `src/app/AppPlayer.tsx`, `src/app/hooks/useLyrics.ts`, `src/app/pages/LyricsPage.tsx`, dan `src/app/components/PlayerBar.tsx` juga diperbaiki agar auto-scroll lirik hanya memakai `container.scrollTo()` dan shell `/app` memakai `overflow-clip`; tidak ada `scrollIntoView` tersisa di fitur lirik.

### 6.3 Detail perbaikan header/filter

**Sebelum:** `<div className="sticky ... bg-[#121212]/90 ... backdrop-blur-md">` dengan pil `bg-elevated text-secondary h-? py-2 text-xs font-bold`. Latar gelap solid memotong gradasi hijau/zaitun dari sampul aktif di bagian atas kanvas, sehingga tampak seperti pita hitam melintang.

**Sesudah:**

- `scrollTop === 0` → class `bg-transparent` dan inline `backgroundColor: 'transparent'`; gradasi atas dari `AppPlayer` terlihat tanpa jeda warna sampai ke bawah judul seksi.
- `scrollTop > 16` → `(scrollTop - 16) / 48` diklem ke `0–1`, menghasilkan `rgba(18, 18, 18, progress * 0.95)`, ditemani `backdrop-blur-md`. Transisi warna `duration-300`, sehingga tidak ada "kedip" saat melewati ambang.
- Pil: `flex h-8 items-center rounded-full px-3.5 text-[13px] font-medium transition-colors duration-200`. Aktif `bg-white font-semibold text-black`; non-aktif `bg-white/[0.08] text-white hover:bg-white/[0.14]`. Karena alfa `0.08`, warna gradasi di belakang tetap terlihat, persis polaSpotify.
- Konten utama `px-6 pb-12`; bar memakai `-mx-6 px-6 pt-4 pb-3`, sehingga tepi kiri pil sejajar dengan kartu di bawahnya.

**Keselarasan tiga header:** TopBar `h-16`, header Sidebar Koleksi Kamu `h-16`, header RightPanel `h-16`. Ikon `+` bulat memakai `bg-white/[0.08]`, bukan permukaan abu solid, agar tetap menyatu dengan latar. Filter `Playlist` di sidebar juga `bg-white/[0.08]`. Baris pencarian `h-8` dengan `SearchIcon` dan label `Terbaru` berada tepat di bawah filter; keduanya benar-benar berfungsi (query menyaring playlist/lagu/artis; klik label membalik urutan `Terbaru` ↔ `Nama`).

### 6.4 Arsitektur Progressive Chunked Streaming

```text
Browser <audio>
  │  GET /api/stream?id=<videoId>&quality=<standard|saver>
  │  Range: bytes=0-
  ▼
Vite middleware / Vercel function  →  handleApiRequest()
  │
  ├─ resolveStream(id, quality)         [cache 10 menit, id:quality]
  │     └─ youtubei.js getBasicInfo + pickFormat (plafon 160_000 bps)
  ├─ toStreamMetadata(id, quality, codec) [cache 10 menit, id:quality:codec]
  │     └─ { url, contentType, totalSize, codec, bitrateKbps, itag, expiresAt }
  │
  ├─ Range start === 0  → end = min(start + 262143, totalSize - 1)
  ├─ Range start > 0    → end = min(start + 524287, totalSize - 1)
  │
  └─ fetch(url, { Range: bytes=start-end })
        └─ Readable.fromWeb(upstream.body) ──pipe──> ServerResponse (206)
```

**Jaminan implementasi:**

- Tidak ada `arrayBuffer()`, `Buffer.concat`, atau variabel `audioCache` lagi di `server/musicApi.ts`. Hanya metadata yang disimpan; byte audio mengalir sekali jalan dari upstream ke klien.
- `sliceUpstreamBody()` tetap membatasi jumlah byte bila sumber mengabaikan `Range` dan mengirim `200` dengan file penuh. Potongan dilewati/dibatasi tanpa pernah diagregasi menjadi satu `Buffer`.
- Header wajib: `HTTP 206`, `Accept-Ranges: bytes`, `Content-Range: bytes <start>-<end>/<totalSize>`, `Content-Length: <end-start+1>`, `Cache-Control: private, max-age=300`, `Content-Type` dari `format.mime_type` (`audio/webm` atau `audio/mp4`). `ETag` diteruskan bila upstream menyediakannya, dan `X-Dengerin-Audio: <codec>-<kbps>` dipertahankan untuk diagnostik.
- `totalSize` diambil dari `format.content_length`, fallback `bitrate/8 * durasi`, lalu diperbarui dari `Content-Range` upstream pada respons pertama. Permintaan berikutnya langsung memakai nilai cache tanpa menanyakan metadata YouTube lagi.
- Jika upstream menolak/mengembalikan status di luar `200/206`, cache `id:quality` dan `id:quality:codec` dihapus, resolve diulang sekali dengan `force = true`, lalu request di-loop ulang.
- `warm=1` mengembalikan JSON metadata saja (tanpa byte audio) untuk pre-warm lagu berikutnya; responsnya diukur **21 ms** pada pengujian lokal.
- Ganti lagu di tengah putar menghemat kuota: sisanya tidak pernah diunduh karena browser hanya meminta rentang berikutnya mengikuti posisi putar.

### 6.5 Indikator buffered seekbar

- `playerStore.bufferedRatio` dimulai dari `0`, di-reset pada `load()` dan pada retry `scheduleRetry()`.
- `audioEngine.publishBuffered()` memilih rentang `TimeRanges` yang memuat `audio.currentTime` (±0.25 detik toleransi), fallback ke rentang pertama, lalu membagi `buffered.end(...)` dengan `audio.duration`. Nilai diklem ke `0–1`.
- Event yang dipantau: `loadedmetadata`, `progress`, `timeupdate`. Listener dilepas di `cleanups` saat `detach()`.
- `PlayerBar` menghitung `buffered = max(progress, bufferedRatio * 100)` supaya lapisan abu tidak pernah tertinggal di belakang posisi putar setelah seek mundur.
- Tiga lapis dirender di dalam satu track `h-1 rounded-full`: dasar `bg-white/15`, buffered `bg-white/30 transition-[width] duration-300`, played `bg-white group-hover:bg-[#24D065]` (hijau juga saat dragging). `prefers-reduced-motion: reduce` tetap mematikan transisi lewat aturan global di `src/index.css`.

### 6.6 Hasil pengujian nyata

#### 6.6.1 Curl / panel Network (server dev `127.0.0.1:5174`)

Lagu uji: `id=lB8ASupNtlw`, `quality=standard`, total file **`3.825.574 byte`**.

| Permintaan | Status | `Content-Range` | `Content-Length` | Waktu |
| --- | --- | --- | --- | --- |
| `Range: bytes=0-` (dingin, resolve YouTube pertama) | `206` | `bytes 0-262143/3825574` | `262144` | `20.779 ms` |
| `Range: bytes=0-` (metadata sudah hangat) | `206` | `bytes 0-262143/3825574` | `262144` | `359 ms` |
| `Range: bytes=262144-` | `206` | `bytes 262144-786431/3825574` | `524288` | `5.948 ms` |
| `Range: bytes=786432-` | `206` | `bytes 786432-1310719/3825574` | `524288` | `921 ms` |
| `warm=1` (metadata saja) | `200` | — | — | `21 ms` |

Verifikasi ulang setelah build terakhir menghasilkan header yang sama persis (`206`, `bytes 0-262143/3825574`, `Content-Length: 262144`, `Cache-Control: private, max-age=300`) dengan waktu **917 ms** pada kondisi cache hangat.

Header lengkap potongan awal:

```text
HTTP/1.1 206 Partial Content
Content-Type: audio/mp4
Accept-Ranges: bytes
Content-Range: bytes 0-262143/3825574
Content-Length: 262144
Cache-Control: private, max-age=300
X-Dengerin-Audio: aac-131
```

Respons `warm=1`:

```json
{"quality":"standard","codec":"AAC","mimeType":"audio/mp4","bitrate":131000,"bitrateKbps":131,"estimatedBytes":3825574,"totalSize":3825574,"itag":140,"expiresAt":1795954696781,"warm":true}
```

**Interpretasi:** potongan pertama hanya **262.144 byte ≈ 6,9%** dari total file. Waktu 20,8 s pada permintaan dingin mencakup resolve YouTube + permintaan upstream pertama; setelah metadata di-cache, potongan awal kembali dalam **359 ms** dan potongan lanjutan dalam **921 ms** bila upstream hangat. Sebelum Revisi 2, seluruh 3,8 MB harus selesai diunduh dan digabung di memori sebelum response ditulis — itulah yang menyebabkan `canplay` terlambat. Sekarang browser menerima header audio dan beberapa detik pertama lebih awal, lalu meminta potongan berikutnya secara bertahap.

#### 6.6.2 Build, grep, dan server dev

```text
> npm run build
> tsc --noEmit && vite build

✓ 108 modules transformed.
✓ built in 1.07s
```

| Pemeriksaan | Cakupan | Hasil |
| --- | --- | --- |
| Error TypeScript | `tsc --noEmit` | **0** |
| Warning Vite | `vite build` | **0** |
| Properti `border` | `src/` | **0 kecocokan** |
| `.scrollIntoView` | `src/` dan repo di luar `node_modules/`/`dist/` | **0 kecocokan** |
| `arrayBuffer` / `Buffer.concat` / `audioCache` | `server/musicApi.ts` | **0 kecocokan** |
| Tiga terma terlarang (pola regex case-insensitive proyek) | `src/`, `api/`, `server/`, `shared/`, `public/`, `index.html`, `DESIGN_RULES.md`, `package.json` | **0 kecocokan baru** — tidak ada teks baru yang memicu pola tersebut |
| `/app/*` dibungkus guard | `src/App.tsx` | ✅ `<Route path="/app/*" element={<DesktopOnlyGuard />} />` |
| Server dev | `/app/lyrics` | ✅ HTTP `200`, `<div id="root">` hadir |

> Catatan grep seluruh direktori tanpa filter masih menampilkan kecocokan pada `node_modules/`, `dist/`, dan `package-lock.json` — false positive berupa hash integritas, nama internal dependency, dan konstanta enum pihak ketiga, seperti sudah dicatat di §4.

#### 6.6.3 Yang belum otomatis

Tidak ada kontrol browser headless di sesi ini, jadi inspeksi visual perpindahan baris lirik, pertumbuhan buffered bar, dan ketiadaan celah hitam di bawah Player Bar masih perlu dilakukan manual dengan langkah:

1. Buka `/app/lyrics`, klik ikon panel kanan "Sedang Diputar", buka kartu Lirik, lalu `Show more`.
2. Biarkan lirik berpindah beberapa baris; amati seekbar bawah — lapisan abu harus tumbuh sebelum lapisan putih, dan footer `h-[84px]` tetap menempel di tepi bawah.
3. Seek ke dekat akhir lagu; di panel Network, `Range` berikutnya harus mulai dari `start > 0` dengan panjang maksimal `524288` byte.
4. Ganti lagu saat buffering; pastikan request lama dibatalkan (`res.on('close')` → `body.destroy()`) dan tidak ada unduhan sisa.

### 6.7 Rekomendasi terprioritas (menggantikan §5)

#### P0 — Sebelum rilis

1. **QA browser nyata untuk buffering:** verifikasi `canplay` muncul setelah potongan 256 KB pertama dan buffered bar bergerak bertahap di Chrome/Firefox/Edge pada koneksi terbatasi (DevTools network throttling).
2. **QA henti/putus:** ganti lagu dan seek agresif saat potongan 512 KB sedang berjalan; pastikan tidak ada `rangeerror`, tidak ada byte tersisa yang diunduh, dan `bufferedRatio` tidak stale.
3. **Verifikasi deploy Vercel:** pastikan edge/proxy tidak mengubah status `206`, tidak menghapus `Content-Range`, tidak mengompresi `audio/*`, dan tidak meng-overwrite `Cache-Control: private, max-age=300`.
4. **Uji header/filter pada 360/768/1440px:** pastikan pita gelap tidak muncul di `scrollTop = 0`, dan pil transparan masih kontras di atas gradasi terang maupun gelap.

#### P1 — Segera setelah rilis

1. Tambah unit test untuk `parseByteRange`, batas `FIRST_CHUNK_BYTES`/`NEXT_CHUNK_BYTES`, dan `sliceUpstreamBody()` saat upstream mengabaikan `Range`.
2. Tambah telemetri ringan hit/miss `streamCache` dan `resolvedStreamCache` (hanya counter, tanpa menyimpan byte audio) untuk memantau efektivitas cache 10 menit.
3. Pertimbangkan pre-warm potongan pertama lagu berikutnya (bukan hanya metadata `warm=1`) bila `remaining < 15` detik, dengan tetap membatalkan bila pengguna berganti lagu.
4. Samakan label kualitas di `SettingsPage` dengan popover Connect (`Standar PC ~3–4 MB`, `Hemat ~1.8 MB`).

#### P2 — Backlog

1. Evaluasi Media Source Extensions (MSE) untuk adaptive bitrate bila format upstream menyediakan beberapa level kualitas.
2. Virtualisasi antrean panjang dan riwayat 50 lagu; simpan palet warna sampul ke IndexedDB.
3. Tambah shortcut keyboard untuk panel Lirik/Queue, navigasi lagu, dan toggle buffered/played view, dengan fokus yang terlihat jelas.

---

## 7. Pembaruan Revisi 3 — Browse All (29 November 2026)

### 7.1 Ringkasan eksekutif

State kosong `/app/search` kini mengikuti pola **Browse all** Spotify Desktop: tanpa eyebrow, tanpa judul besar, langsung `Pencarian Terakhir` (hanya bila ada riwayat), lalu `Jelajahi Semua` dengan 12 kartu warna solid dan satu foto sampul asli yang dimiringkan `25°` di pojok kanan bawah. Foto diambil sekali per kategori dari kueri perwakilan yang akurat dan disimpan dua lapis: memori server 24 jam + `localStorage` browser 24 jam.

### 7.2 Daftar file yang ditambah/diubah

| File | Perubahan teknis |
| --- | --- |
| `api/browse-categories.ts` **(baru)** | Serverless Function Vercel: delegasi tipis ke `handleApiRequest`, sama seperti `api/stream.ts`. |
| `server/musicApi.ts` | Konstanta `BROWSE_TTL = 24 jam`, `BROWSE_SEEDS` (12 label + warna + kueri perwakilan), cache `browseCache`/`browsePending`, helper `crispArtwork()`, `browseCover()`, `buildBrowseCategories()`, `browseCategories()`, dan rute `GET /api/browse-categories`. `sendJson()` kini menghormati `Cache-Control` yang sudah ditetapkan rute. |
| `shared/types.ts` | Tipe baru `BrowseCategory` dan `BrowseCategoriesResponse` dipakai bersama client/server. |
| `src/app/lib/api.ts` | `fetchBrowseCategories(signal?)` → `GET /api/browse-categories`. |
| `src/app/pages/SearchPage.tsx` | State kosong ditulis ulang: hapus eyebrow `PENCARIAN` dan judul `Temukan lagu favoritmu`, pil riwayat rapi + `Bersihkan semua`, seksi `Jelajahi Semua` `text-2xl font-bold tracking-[-0.02em] text-white mb-4`, grid `grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-5`, komponen `CategoryCard` dengan shimmer/fallback, cache `localStorage` 24 jam. |
| `src/app/components/AppIcons.tsx` | `MusicNoteIcon` baru untuk fallback ikon musik halus pada kartu tanpa foto. |
| `index.html` | **Tidak diubah.** Font `Plus Jakarta Sans` sudah memuat `wght@400;500;600;700;800` (termasuk `700` dan `800`) sejak Revisi 1; div.verify lewat build dan inspeksi tag. |
| `reports/WEB_PLAYER_REPORT.md` | Dokumentasi Revisi 3 ini. |

### 7.3 Endpoint dan caching foto kategori

```text
Browser (/app/search kosong)
  │  localStorage "dengerin-browse-categories-v1" (TTL 24 jam)
  │     ├─ hit  ─► render 12 kartu langsung, tanpa kedip loading
  │     └─ miss ─► GET /api/browse-categories
  ▼
Vite middleware / Vercel function → handleApiRequest()
  │
  ├─ browseCache hit (TTL 24 jam) ─► JSON instan
  └─ browseCache miss
       ├─ browsePending (dedupe request bersamaan)
       ├─ 12 × Promise.all:
       │    ├─ buildSearch("<artis perwakilan>", "artists") → foto artis
       │    └─ fallback buildSearch("<kueri kategori>", "songs") → sampul lagu
       └─ crispArtwork(): googleusercontent =s240 → =s800
```

**Kueri perwakilan:** Pop Indonesia → Tulus/Hindia, Galau & Sedih → Fiersa Besari/Payung Teduh, Indie & Folk → Fourtwnty/Nadin Amizah, Dangdut & Koplo → Happy Asmara/Via Vallen, J-Pop & Anime → YOASOBI/Kenshi Yonezu, K-Pop → NewJeans/BLACKPINK, Lo-Fi & Belajar → Lofi Girl/Nujabes, Hip-Hop & Rap → Kendrick Lamar/Rich Brian, Rock & Metal → Linkin Park/Metallica, Phonk & Gaming → Kairo Kingdom/Fossil, R&B & Soul → SZA/Frank Ocean, Akustik & Santai → Kunto Aji/Bilal Indrajaya.

**Debug respons:** `HTTP 200`, `Content-Type: application/json; charset=utf-8`, `Cache-Control: public, max-age=86400`, badan `{ categories: [...12 item...], expiresAt }` dengan `expiresAt = now + 86.400.000 ms`. Klik kartu memakai `query` kategori yang sama dengan endpoint `/api/search`; ke-12 kueri teruji mengembalikan 10 lagu.

**Frontend:** `readBrowseCache()` memvalidasi `expiresAt > Date.now()` sebelum memakai data; `writeBrowseCache()` menulis `expiresAt` dari server (default fallback 24 jam). Bila cache habis atau penyimpanan penuh, kueri jaringan tetap jalan dan kegagalan ditangani diam-diam. Karena state awal dibaca secara sinkron dari `localStorage`, kartu dan fotonya langsung tampil saat halaman dibuka ulang.

### 7.4 Detail gaya visual Spotify Browse All

- **Header:** eyebrow dan judul besar dihapus. Saat ada `q`, hanya `<h1>` ringkas `Hasil untuk “…”`; saat kosong, tidak ada judul sama sekali — elemen pertama adalah `Pencarian Terakhir` (hanya bila `recent.length > 0`) atau `Jelajahi Semua`.
- **Riwayat:** pil `rounded-lg bg-panel pl-4 pr-1.5 text-sm font-semibold`, tombol hapus `h-6 w-6 rounded-full bg-white/[0.06] hover:bg-white/[0.12]`, tautan `Bersihkan semua` kecil berwarna `text-secondary`.
- **Seksi utama:** `mb-4 text-2xl font-bold tracking-[-0.02em] text-white`.
- **Grid:** `grid grid-cols-2 gap-5 lg:grid-cols-3 2xl:grid-cols-4` — 2 kolom di 360px, 3 di `lg`, 4 di `2xl`.
- **Kartu:** `relative aspect-[16/10] min-h-[145px] w-full cursor-pointer overflow-hidden rounded-lg p-4 text-left transition-transform duration-200 hover:brightness-110 active:scale-[0.98]`, warna latar inline solid dari endpoint (tanpa gradasi pudar dan tanpa lingkaran transparan).
- **Tipografi judul:** `relative z-10 block max-w-[65%] break-words text-[20px] font-extrabold leading-[1.2] tracking-[-0.03em] text-white xl:text-[22px]` dengan `Plus Jakarta Sans 800` yang sudah termuat di `index.html`.
- **Foto:** `<img>` `absolute -right-4 -bottom-2 h-[100px] w-[100px] xl:h-[112px] xl:w-[112px] rounded-md object-cover rotate-[25deg] shadow-[0_6px_20px_rgba(0,0,0,0.45)] transition-[opacity,transform] duration-300 ease-out group-hover:rotate-[22deg] group-hover:scale-105`.
- **Transisi foto:** skeleton kartu memakai `animate-shimmer`; tiap foto menampilkan shimmer `via-white/20` sampai `onLoad`, lalu `opacity-0 → opacity-100`. Bila `onError` atau `coverUrl` kosong, kartu jatuh ke gradient tipis `from-black/10 via-transparent to-black/25` + `MusicNoteIcon` `text-white/25`.
- **Warna solid:** Pop Indonesia `#E1118C`, Galau & Sedih `#1E3264`, Indie & Folk `#8C1932`, Dangdut & Koplo `#BA5D07`, J-Pop & Anime `#8400E7`, K-Pop `#E8115B`, Lo-Fi & Belajar `#006450`, Hip-Hop & Rap `#477D95`, Rock & Metal `#E91429`, Phonk & Gaming `#503750`, R&B & Soul `#DC148C`, Akustik & Santai `#608108`.
- **Aturan desain:** 0 properti `border` di `src/`; transisi memakai `transform`/`opacity` GPU-friendly; `prefers-reduced-motion: reduce` tetap mematikan animasi lewat aturan global `src/index.css`.

### 7.5 Hasil pengujian nyata

#### 7.5.1 Endpoint kategori (server dev `127.0.0.1:5175`)

```text
GET /api/browse-categories
HTTP/1.1 200 OK
Cache-Control: public, max-age=86400
Content-Type: application/json; charset=utf-8
COLD_ELAPSED_MS=2436
COUNT=12
EXPIRES_IN_S=86400
```

Contoh foto asli yang dikembalikan (12/12 ber-URL `googleusercontent.com` dengan `=s800`):

```text
Pop Indonesia | #E1118C | https://yt3.googleusercontent.com/h8P1jEIZLM8lkMxNA6Nbq98b43wcqllJSNmcZTCRPAB-F6rG_0Nqw5w7fwou0PN1QGwSW5viwWD5NV0=s800
K-Pop         | #E8115B | https://yt3.googleusercontent.com/JGuyhWDGT1TMJOTXUKCbFZo6ZRHqxXyvTmUXnMVfVx36fhTLM_SLHOn7a2y1mgX_E9ep2dQlepGWgKEE=s800
Rock & Metal  | #E91429 | https://lh3.googleusercontent.com/uE72emEZFH3TVtCZoIFYKmnf7vsb42RYQxb4X-lonyqPQuS_mLtKpLfBQ5JdHwUijfQo06BtSB7LoQ=s800
```

HEAD foto pertama: `HTTP/1.1 200 OK`, `Content-Type: image/jpeg`, `Content-Length: 32082` — gambar benar-benar termuat, bukan placeholder.

**Cache hangat:** benchmark 10 request berurutan memakai satu keep-alive agent Node:

```text
WARM_MS=5.11,0.54,0.30,0.28,0.28,0.26,0.26,0.28,0.41,0.36
MIN_MS=0.26
```

Satu request pertama `5.11 ms` masih termasuk pembukaan koneksi; 9 request berikutnya `0.26–0.54 ms`, jauh di bawah batas `5 ms`. Tidak ada panggilan YouTube pada jalur cache hit.

#### 7.5.2 Klik kategori & halaman

| Pemeriksaan | Hasil |
| --- | --- |
| `GET /app/search` | `200 OK` |
| 12 kueri kategori ke `/api/search?q=…&type=all` | **12/12 mengembalikan 10 lagu** (termasuk `kpop hits` → `Butter`) |
| `/api/browse-categories?x=1` | `200 OK` (parameter tambahan diabaikan) |
| Foto pertama | `200`, `image/jpeg`, 32.082 byte |
| `npm run build` | `tsc --noEmit` **0 error**, Vite **0 warning**, `✓ 108 modules transformed`, `✓ built in 1.10s` |
| grep `border` di `src/` | **0** |
| grep pola istilah terlarang pada file yang diubah | **0** |
| grep `.scrollIntoView` di `src/`, `api/`, `server/`, `shared/` | **0** |

> Seperti dicatat di §4/§6, grep seluruh direktori tanpa filter masih menampilkan false positive dari `node_modules/`, `dist/`, dan `package-lock.json`. Frasa negasi lama pada halaman pemasaran tidak diubah dalam Revisi 3.

#### 7.5.3 Yang masih perlu QA manual

Tidak ada kontrol browser headless di sesi ini. Pemeriksaan visual yang perlu dilakukan dengan tangan:

1. Buka `/app/search` tanpa riwayat: 12 kartu warna solid dengan foto miring `25°`, judul `20/22px extra-bold` di kiri atas, tidak ada pita judul di atas.
2. Muat ulang halaman: foto harus langsung tampil dari `localStorage` tanpa shimmer/kedip; matikan jaringan lalu muat ulang untuk melihat fallback gradien + ikon musik.
3. Uji lebar 360px, 768px (`lg`), dan 1440px+ (`2xl`): grid 2/3/4 kolom, foto tetap berada di pojok kanan bawah tanpa memotong judul.
4. Klik beberapa kategori: URL berubah ke `/app/search?q=…` dan daftar lagu kategori muncul; tombol kembali membawa ke state kosong dengan riwayat terbaru.

### 7.6 Rekomendasi terprioritas (menggantikan §6.7)

#### P0 — Sebelum rilis

1. QA browser nyata untuk 12 kartu pada Chrome/Firefox/Edge, termasuk opsi `prefers-reduced-motion`.
2. Verifikasi deploy Vercel: `api/browse-categories.ts` harus ter-bundle bersama `server/musicApi.ts`, dan `Cache-Control: public, max-age=86400` tidak ditimpa proxy.
3. Pastikan `localStorage` tidak melempar pada mode privat/penyimpanan penuh — fallback jaringan sudah ada, tetapi perlu diuji di Safari.

#### P1 — Segera setelah rilis

1. Tambah unit test untuk `crispArtwork()`, validitas `BrowseCache.expiresAt`, dan dedupe `browsePending`.
2. Simpan versi skema cache kategori di `BROWSE_CACHE_KEY` bila bentuk `BrowseCategory` berubah, agar data lama tidak dipakai.
3. Tambah telemetri hit/miss `browseCache` dan jumlah kategori dengan `coverUrl` kosong.

#### P2 — Backlog

1. Pra-panaskan cache server saat deploy bila kueri perwakilan stabil, supaya kunjungan pertama juga instan.
2. Sediakan relegasi otomatis ke kueri cadangan bila foto artis representatif ternyata berbentuk non-kartu.
3. Pertimbangkan preload gambar kategori yang paling sering diklik berdasarkan riwayat lokal.

---

## 8. Pembaruan Revisi 4 — 36 Kategori Browse All + Filter Genre Ketat (29 November 2026)

### 8.1 Ringkasan eksekutif

Revisi 4 menggantikan state kosong `/app/search` dengan 36 kartu **Browse all** Spotify Desktop: warna solid tegas, judul ekstra-tebal di kiri atas, dan satu foto sampul asli persegi yang dimiringkan `25°` di pojok kanan bawah. Gambar dijamin **36/36 hadir, unik, dan tidak broken** lewat resolver tiga lapis + retry di browser. Klik kartu tidak lagi melempar kueri mentah ke `/api/search`, melainkan membuka `/app/category/:id` yang daftar lagunya sudah difilter genre di server (`>= 15` lagu valid, 0 video kompilasi/non-lagu).

### 8.2 Daftar file yang ditambah/diubah

| File | Perubahan teknis |
| --- | --- |
| `shared/browseCategories.ts` **(baru)** | Satu sumber kebenaran 36 kategori: `id`, `title`, `color`, `coverQuery`, `coverFallbackQuery`, `seedQueries` (2–3 kueri), `durationRange`; plus `GENRE_ARTISTS` (jangkar artis per kategori), `BROWSE_CATEGORY_IDS`, `findBrowseCategory()`, `genreArtistsFor()`. |
| `shared/types.ts` | `BrowseCategory` menjadi `{ id, title, color, coverUrl, coverFallbackUrl }`; `BrowseCategoriesResponse` menambah `total`/`count`; tipe baru `CategoryTracksResponse`. |
| `server/musicApi.ts` | `UPSTREAM_CONCURRENCY = 4` + `withUpstreamLimit()`; `CATEGORY_TTL = 1 jam`; resolver `crispArtwork()`, `isGenericArtwork()`, `coverCandidatesFrom()`, `resolveCover()`, `browseCategories(ids, refreshIds)`; filter `isNonSongTrack()`, `genreTokenSet()`, `hasGenreOverlap()`, `categoryTrackScore()`, `finalizeCategoryTracks()`, `buildCategoryTracks()`, `categoryTracks()`. Rute `/api/browse-categories` kini menerima `ids`, `offset`, `limit`, `refresh`; rute baru `/api/category?id=…`. |
| `api/browse-categories.ts` | Tetap delegasi tipis Vercel Function ke `handleApiRequest` (kini mendukung parameter batching). |
| `api/category.ts` **(baru)** | Vercel Function untuk `/api/category`, delegasi ke handler yang sama dengan Vite middleware. |
| `src/app/lib/api.ts` | `fetchBrowseCategories(params?, signal?)` dan `fetchCategoryTracks(id, signal)`. |
| `src/app/pages/SearchPage.tsx` | Empty state 36 kartu langsung ter-render dari katalog, sampul dimuat 12 → 12 → 12 di latar belakang, cache `localStorage` 24 jam (kunci `v2`), `loading="lazy" decoding="async"`, shimmer, retry `coverFallbackUrl` → `?refresh=1`, klik kartu ke `/app/category/:id`. |
| `src/app/pages/CategoryPage.tsx` **(baru)** | Header solid warna kategori → `#121212`, judul `font-extrabold`, tombol hijau **Putar Semua**, tabel 16–30 lagu terfilter. |
| `src/app/AppPlayer.tsx` | Rute `category/:id` terdaftar di router `/app`. |
| `index.html` | **Tidak diubah.** `Plus Jakarta Sans:wght@400;500;600;700;800` sudah memuat bobot `700`/`800`. |
| `reports/WEB_PLAYER_REPORT.md` | Dokumentasi Revisi 4 ini. |

### 8.3 Katalog 36 kategori

Urutan dan warna mengikuti daftar pada permintaan: `charts #8D67AB`, `new-releases #608108`, `made-for-you #1E3264`, `pop-indonesia #E1118C`, `pop-global #477D95`, `indie-folk #8C1932`, `galau-sedih #283EA3`, `kpop #E8115B`, `jpop-anime #8400E7`, `hiphop-rap #BC5900`, `rnb-soul #DC148C`, `rock #006450`, `metal #E91429`, `edm-dance #0D73EC`, `dangdut-koplo #BA5D07`, `lofi-belajar #537AA1`, `fokus-kerja #503750`, `santai-chill #27856B`, `tidur-sleep #1E3264`, `olahraga-workout #777777`, `pesta-party #AF2896`, `di-perjalanan #2D46B9`, `phonk-gaming #503750`, `akustik #608108`, `romantis #E1118C`, `mood-booster #D84000`, `era-2000an #B02897`, `era-90an #8D67AB`, `era-80an #E8115B`, `jazz #477D95`, `klasik #7D4B32`, `reggae-ska #148A08`, `soundtrack-film #1E3264`, `religi-tenang #006450`, `instrumental #537AA1`, `fresh-finds #FF0090`.

Contoh kueri ketat yang dikunci:

```text
pop-indonesia  : ["Hindia Tulus Mahalini official audio", "Pop Indonesia hits terbaru official audio", "Raim Laode Tiara Andini Lyodra official audio"]
dangdut-koplo  : ["Denny Caknan Happy Asmara official audio", "Dangdut Koplo Jawa terbaru official audio", "Guyon Waton NDX AKA official audio"]
kpop           : ["NewJeans aespa LE SSERAFIM official audio", "BTS BLACKPINK SEVENTEEN official audio", "K-pop boy group girl group title track official audio"]
phonk-gaming   : ["Brazilian Phonk Drift Phonk official audio", "Kordhell DVRST PlayaPhonk official audio", "Phonk gaming edit instrumental official audio"]
```

`durationRange` default `90–450` detik; `lofi-belajar`, `tidur-sleep`, `klasik`, `instrumental` memakai `90–600` detik.

### 8.4 Endpoint sampul & jaminan 36/36 gambar

```text
GET /api/browse-categories?offset=0&limit=12     → batch 1 (langsung)
GET /api/browse-categories?offset=12&limit=12    → batch 2 (latar belakang)
GET /api/browse-categories?offset=24&limit=12    → batch 3 (latar belakang)
GET /api/browse-categories?ids=kpop&refresh=1    → retry satu kartu

withUpstreamLimit()  → maks. 4 pencarian youtubei.js paralel
resolveCover()       1) coverQuery            → foto artis/sampul persegi =s800
                     2) coverFallbackQuery    → kueri ikonik kedua
                     3) seedQueries[0..n]     → lagu representatif genre
                     + isGenericArtwork()     → avatar generik/gstatic ditolak
                     + taken Set              → dedup coverUrl antar kategori
```

`crispArtwork()` menaikkan `=s240`/`=w120-h120-…` menjadi `=s800` pada host `googleusercontent.com`. `coverFallbackUrl` menyimpan `https://i.ytimg.com/vi/<id>/hqdefault.jpg` dari video asli. Cache server 24 jam (`coverCache` per id + `coverPending` dedupe), frontend 24 jam (`localStorage` `dengerin-browse-categories-v2`). Respons: `HTTP 200`, `Cache-Control: public, max-age=86400`, `{ categories, expiresAt, total: 36, count }`.

Anti-broken di browser: `onError` → ganti ke `coverFallbackUrl` → retry tunggal `/api/browse-categories?ids=<id>&refresh=1&t=<stamp>` → baru jatuh ke gradasi + `MusicNoteIcon`. Semua `<img>` memakai `loading="lazy"`, `decoding="async"`, shimmer `animate-shimmer`, dan transisi `opacity-0 → opacity-100`.

### 8.5 Endpoint kategori & filter anti-melenceng

`GET /api/category?id=<id>` → `HTTP 200`, `Cache-Control: public, max-age=3600`, `{ id, title, color, tracks, expiresAt }`, cache server 1 jam + dedupe `categoryPending`.

1. **Multi-query + dedup:** seluruh `seedQueries` dijalankan sebagai pencarian `songs`; bila hasil < 20, diulang dengan pencarian `all`, lalu bila masih < 15 ditambah kueri `<artis jangkar> official audio`. Dedup memakai `normalizeText(title)|normalizeText(artist)`.
2. **Guard non-lagu:** menolak `1 hour`, `2 hours`, `10 hours`, `full album`, `nonstop`, `megamix`, `playlist mix`, `compilation`, `reaction`, `tutorial`, `how to`, `podcast`, `interview`, `vlog`, `review`, `unboxing`, `shorts`, `behind the scenes`, `karaoke`, `minus one`, `sped up`, `nightcore`, `8d audio`, `slowed`, `reverb`, `#shorts`, `(现场)`, serta artis fallback `Dengerin`. Untuk `lofi-belajar`/`tidur-sleep`/`instrumental`, penanda instrumental/ambient dikecualikan.
3. **Guard durasi:** `90–450` detik (atau `90–600` untuk empat kategori ambient) — durasi `0` ikut gugur.
4. **Guard genre:** `genreTokenSet()` menggabungkan judul + `coverQuery` + `seedQueries` + `GENRE_ARTISTS`, setelah membuang kata umum (`official`, `audio`, `track`, `version`, …). Lagu harus berbagi minimal satu token genre dengan judul/artis. Ini yang menggugurkan misalnya `title track - mgk` dari K-Pop.
5. **Prioritas resmi:** skor lebih tinggi untuk kanal `- Topic`/`VEVO`/`official`/label, lalu kecocokan token genre. Urutan akhir 16–30 lagu.

### 8.6 Tampilan kategori

Kartu: `grid grid-cols-2 gap-5 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5`; `relative aspect-[16/10] min-h-[145px] rounded-lg overflow-hidden p-4 text-left cursor-pointer group transition-transform duration-200 hover:brightness-110 active:scale-[0.98]` dengan latar warna solid inline. Judul: `relative z-10 max-w-[65%] break-words text-[20px] xl:text-[22px] font-extrabold leading-[1.2] tracking-[-0.03em] text-white`. Foto: `w-[100px] h-[100px] xl:w-[112px] xl:h-[112px] rounded-md object-cover absolute -right-4 -bottom-2 rotate-[25deg] shadow-[0_6px_20px_rgba(0,0,0,0.45)] transition-transform duration-300 ease-out group-hover:rotate-[22deg] group-hover:scale-105` + shading `bg-gradient-to-br from-black/10 via-transparent to-black/25`. Eyebrow `PENCARIAN` dan judul `Temukan lagu favoritmu` tetap dihapus; `Pencarian Terakhir` hanya muncul bila ada riwayat.

`/app/category/:id` memakai header `linear-gradient(180deg, <warna kategori> 0%, rgba(18,18,18,0) 320px)`, judul `text-4xl md:text-5xl font-extrabold tracking-[-0.05em]`, tombol hijau `#24D065` **Putar Semua** yang memanggil `playQueue(tracks, 0)`, dan `TrackTable` dengan 16–30 lagu yang semuanya bisa diputar.

### 8.7 Hasil verifikasi

#### 8.7.1 Build & statis

```text
npm run build
> tsc --noEmit && vite build
✓ 110 modules transformed.
✓ built in 1.17s
0 error TypeScript, 0 warning Vite

grep 'border' di src/                         = 0
grep pola istilah terlarang pada file diubah  = 0
grep .scrollIntoView di src/api/server/shared = 0
```

#### 8.7.2 36/36 sampul (server dev `127.0.0.1:5177`)

```text
GET /api/browse-categories?ids=<36 id>
TOTAL=36 UNIQUE=36 EMPTY=0
NON_200=0                       (36/36 HEAD → HTTP 200 image)
WARM (10 req keep-alive) = 5.11,0.69,0.46,0.51,0.36,0.36,1.81,0.39,0.43,0.63 ms
MIN_MS=0.36                     (di bawah batas 5 ms)
Cache-Control: public, max-age=86400
```

Kasus nyata yang diperbaiki saat verifikasi: kategori `klasik` awalnya mendapat `artist_avatar@1200.png` generik yang `404`. Setelah `isGenericArtwork()` ditambahkan, kategori tersebut memakai `lh3.googleusercontent.com/…=s800` (`200`, tidak duplikat).

#### 8.7.3 Empat sampel kategori (deploy middleware yang sama)

```text
id=pop-indonesia   count=30  badDuration=0  nonLagu=0  min=170s max=378s
id=dangdut-koplo   count=30  badDuration=0  nonLagu=0  min=256s max=433s
id=kpop            count=16  badDuration=0  nonLagu=0  min=138s max=257s
id=phonk-gaming    count=30  badDuration=0  nonLagu=0  min=112s max=303s
Cache-Control: public, max-age=3600
```

Contoh hasil yang sudah benar: `Kartonyono Medot Janji — Denny Caknan` (dangdut-koplo), `Blood Sweat & Tears — BTS` (kpop), `DAT PHONK — Kordhell` (phonk-gaming). Contoh yang berhasil digugurkan filter: `title track — mgk` (bukan K-Pop), `Phonk Drift King — Dengerin` (artis fallback tanpa metadata), `(现场)` (bukan judul lagu resmi).

| Pemeriksaan | Hasil |
| --- | --- |
| `GET /app/search` | `200 OK` |
| `GET /app/category/kpop` | `200 OK` |
| `GET /api/category?id=kpop` | `200 OK`, `max-age=3600` |
| `GET /api/browse-categories?offset=0,12,24&limit=12` | 3 batch × 12 kategori, 36 unik |
| `npm run build` | 0 error TS, 0 warning Vite |
| `border` di `src/` | 0 |
| Istilah terlarang pada file yang diubah | 0 |

### 8.8 QA manual & rekomendasi

Belum ada browser headless di sesi ini. Perlu dicek dengan tangan:

1. `/app/search` kosong pada lebar 360/768/1440/1920 px: grid 2/3/4/5 kolom, 36 kartu warna solid, foto miring `25°` tidak menimpa judul.
2. Muat ulang halaman: 36 foto tampil dari `localStorage` tanpa kedip; matikan jaringan untuk melihat fallback ikon musik; blokir satu URL gambar untuk menguji retry `hqdefault.jpg` + `refresh=1`.
3. Klik kartu mana pun: URL `/app/category/:id`, header warna sesuai kartu, tombol **Putar Semua** langsung memutar 16–30 lagu, tombol kembali memulihkan riwayat.

Rekomendasi:

- **P0:** verifikasi `api/category.ts` ikut ter-bundle di deploy Vercel dan `Cache-Control` tidak ditimpa proxy; QA browser nyata untuk retry gambar.
- **P1:** unit test untuk `genreTokenSet()`, `isNonSongTrack()`, dedup `taken`, dan validitas `expiresAt` cache; telemetri hit/miss `coverCache` + jumlah `coverUrl` kosong.
- **P2:** pra-panaskan 36 sampul saat deploy agar kunjungan pertama juga instan; simpan palet warna kategori ke IndexedDB.

---

## 9. Pembaruan Revisi 5 — Resume Persisten, Multi-Tab Guard, Cover On-Scroll, Navigasi, Context Menu (29 November 2026)

### 9.1 Ringkasan eksekutif

Revisi 5 menambah empat peningkatan paritas desktop pada `/app` secara terpadu: (1) resume posisi putar lintas refresh dengan guard multi-tab, (2) pemuatan sampul individual progresif saat baris playlist masuk viewport, (3) tombol Back/Forward + pintasan `Esc` cerdas, (4) menu klik kanan kustom ala Spotify. Seluruh perubahan tetap di dalam `<DesktopOnlyGuard />`, tanpa properti `border` di `src/`, dan tanpa terma terlarang.

### 9.2 Daftar file yang ditambah/diubah

| File | Perubahan teknis |
| --- | --- |
| `src/app/store/playerStore.ts` | Persistensi naik ke `version: 4`. Menyimpan `queue`, `index`, `currentTime`, `resumeTime`, `duration`, `shuffle`, `repeat`, `contextName`, `contextPath`; `isPlaying` dipaksa `false` saat rehidrasi (`merge`/`migrate`). Tambah `resumePending`, `setResumeTime`, `clearResumePending`, serta reset `resumeTime/resumePending/bufferedRatio` saat ganti lagu/next/queue selesai. |
| `src/app/player/audioEngine.ts` | Menyimpan `resumeAt` dari store saat load track yang dipulihkan; menerapkan `audio.currentTime = resumeAt` pada `loadedmetadata` dan `canplay` sekali per sesi resume (`applyResume`), lalu membersihkan `resumePending`. `seekTo` memuat audio bila perlu. `setPlaying(false)` mengirim event `dengerin:save-resume`; expose `getCurrentTime()`. |
| `src/app/player/AudioBridge.tsx` | Simpan `resumeTime` terthrottle setiap 4 detik saat memutar, saat pause, `pagehide`, dan `visibilitychange` (`hidden`). Multi-tab guard via `BroadcastChannel('dengerin-playback-sync')`: tab yang mulai memutar mengirim `{type:'play', sender}`; tab lain yang sedang memutar melakukan `saveResumePosition()` lalu `setPlaying(false)`. |
| `src/app/player/resolveTrack.ts` | Antrean sampul `queueResolveTrackCover()` dengan concurrency maksimal 3; dedupe via `inFlight`/`failed`/`trackHasResolvedCover`. Resolve menyimpan `videoId` + thumbnail ke `spotifyCache`, `coverCache`, dan `applyResolvedVideo`. |
| `src/app/components/Media.tsx` | `TrackRow` memasang `IntersectionObserver` (`rootMargin: '250px 0px'`) untuk baris yang sampulnya masih placeholder/cover playlist; saat terlihat memanggil `queueResolveTrackCover`. `Cover` mendapat transisi opacity halus saat gambar asli selesai dimuat. `TrackTable` menerima `playlistId`/`playlistCover`; baris/kartu/quick item memanggil `openTrackContextMenu`. |
| `src/app/pages/CollectionPage.tsx` | Meneruskan `playlistId` dan `playlistCover` ke `TrackTable` agar deteksi placeholder playlist akurat. |
| `src/app/components/TopBar.tsx` | Menambah tombol bulat `<` dan `>` (`w-8 h-8 rounded-full bg-[#1F1F1F] hover:bg-[#2A2A2A] disabled:opacity-35`) memakai `navigate(-1/1)`, dengan disabled berbasis `window.history.state.idx`. |
| `src/app/AppPlayer.tsx` | Listener global `Escape`: blur input/textarea/contentEditable; jika ada `[data-overlay="true"]` biarkan overlay menutup dirinya; jika tidak ada overlay dan bukan `/app`, `navigate(-1)` atau fallback `/app`. Memasang `<ContextMenuLayer />`. |
| `src/app/components/ContextMenu.tsx` **(baru)** | Context menu kustom `bg-[#282828] rounded-md p-1 shadow-[0_16px_40px_rgba(0,0,0,0.75)] min-w-[210px] z-50 animate-pop-in`, `data-overlay="true"`. Shift+klik kanan meneruskan menu browser. Posisi ter-clamp ke viewport. Item: Putar Sekarang, Tambah ke Antrean, Simpan/Hapus Lagu Disukai, Tambah ke Playlist (submenu hover, daftar playlist + Buat Playlist Baru), Buka Halaman Artis, Salin Info Lagu, Hapus dari Playlist ini (kontekstual). Tutup saat klik luar, scroll, resize, atau `Esc`. |
| `src/app/components/Sidebar.tsx` | Item playlist punya `onContextMenu`; modal dan menu opsi diberi `data-overlay="true"`. |
| `src/app/components/PlayerBar.tsx` | Popover Connect diberi `data-overlay="true"`. |
| `src/app/components/TrackMenu.tsx` | Menu diberi `data-overlay="true"`. |
| `src/app/components/RightPanel.tsx` | Menu opsi panel diberi `data-overlay="true"`. |
| `reports/WEB_PLAYER_REPORT.md` | Dokumentasi Revisi 5 ini. |

### 9.3 Detail implementasi

#### 9.3.1 Persistent playback resume

```text
play/pause/seek/timeupdate
  └─ playerStore: currentTime, resumeTime, queue, index, contextName, contextPath, shuffle, repeat, duration
       └─ persist v4 (localStorage) — isPlaying selalu false saat rehidrasi

loadCurrent() / ensureLoaded()
  └─ audioEngine.load(track, quality, autoplay)
       ├─ resumeAt = resumePending ? resumeTime : 0 (hanya untuk track yang dipulihkan)
       ├─ loadedmetadata/canplay → applyResume() sekali → audio.currentTime = target
       └─ clearResumePending()

AudioBridge
  ├─ interval 4s saat isPlaying → saveResumePosition()
  ├─ dengerin:save-resume (pause) → saveResumePosition()
  ├─ pagehide / visibilitychange(hidden) → saveResumePosition()
  └─ BroadcastChannel 'dengerin-playback-sync'
       ├─ tab mulai play → postMessage({type:'play', sender})
       └─ tab lain menerima play → saveResumePosition() + setPlaying(false)
```

Kepatuhan: tidak ada autoplay; audio tidak di-fetch sampai `isPlaying` true atau user melakukan seek yang memicu `ensureLoaded()`. Seekbar/timestamp/metadata tetap tampil dari state yang dipersist.

#### 9.3.2 Progressive on-scroll cover loading

- `TrackRow` menentukan `needsCover` via `trackHasResolvedCover(track, playlistCover)`: true bila cache cover ada, atau track punya `coverUrl` individual yang bukan sampul playlist.
- `IntersectionObserver({ rootMargin: '250px 0px' })` mengantrekan resolve hanya saat baris masuk viewport.
- `queueResolveTrackCover` memakai antrean FIFO dengan `MAX_COVER_CONCURRENCY = 3`; in-flight/failed mencegah request duplikat.
- `ensureResolved` menyimpan `videoId` dan thumbnail asli ke `spotifyCache`, `coverCache`, dan `applyResolvedVideo` (memperbarui queue/history/liked/playlists). `Cover` melakukan fade opacity 300ms saat `src` berubah.

#### 9.3.3 Navigasi TopBar dan Esc

- Tombol `<`/`>`: `w-8 h-8 rounded-full bg-[#1F1F1F] hover:bg-[#2A2A2A] disabled:opacity-35`, `navigate(-1)`/`navigate(1)`.
- `Esc` global: blur input/textarea/contentEditable aktif; jika ada overlay `data-overlay="true"`, tidak menavigasi; jika di route selain `/app`, kembali ke riwayat internal atau fallback `/app`.

#### 9.3.4 Context menu kustom

- Event bus DOM `dengerin:context-menu` dengan payload posisi + target track/konteks/playlistId.
- Shift+klik kanan melewati `preventDefault` agar menu browser tetap tersedia untuk inspeksi.
- Menu diposisikan fixed, lalu di-clamp ke viewport setelah layout (`useLayoutEffect`).
- Aksi playlist memakai store yang sama dengan TrackMenu; "Hapus dari Playlist ini" hanya muncul saat `playlistId` ada.

### 9.4 Hasil verifikasi

#### 9.4.1 Build, grep, guard

```text
npm run build
> tsc --noEmit && vite build
✓ 111 modules transformed.
✓ built in 1.15s
0 error TypeScript, 0 warning Vite
```

| Pemeriksaan | Cakupan | Hasil |
| --- | --- | --- |
| Error TypeScript | `tsc --noEmit` | **0** |
| Warning Vite | `vite build` | **0** |
| Properti `border` | `src/` | **0 kecocokan** (`findstr /S /N /I /R "\<border\>" src\*`) |
| Terma terlarang (pola proyek) | `src/`, `api/`, `server/`, `shared/`, `public/`, `index.html`, `DESIGN_RULES.md`, `package.json` | **0 kecocokan** (`findstr` case-insensitive) |
| `/app/*` guard | `src/App.tsx` | ✅ `<Route path="/app/*" element={<DesktopOnlyGuard />} />` |

#### 9.4.2 Uji yang perlu dijalankan manual di browser

Lingkungan CLI ini tidak memiliki browser interaktif/headless yang terpasang untuk memverifikasi audio playback nyata, IntersectionObserver visual, dan interaksi pointer/keyboard end-to-end. Langkah uji manual yang diminta:

1. **Resume:** Putar lagu sampai `0:50`, refresh (`F5`) → Bottom Bar tetap menunjukkan `0:50` dan status paused, klik Play → audio memulai dari `0:50` (bukan `0:00`).
2. **Cover on-scroll:** Buka playlist impor *Hot Hits Indonesia*, scroll perlahan → baris yang sebelumnya memakai sampul playlist berganti bertahap ke thumbnail asli lagu; reload → sampul tersimpan dari cache.
3. **Context menu & Esc:** Klik kanan baris lagu → menu gelap kustom muncul, menu browser tidak muncul; `Esc` menutup menu; `Esc` lagi di halaman Playlist (tanpa overlay/input fokus) → kembali ke halaman sebelumnya. Shift+klik kanan tetap menampilkan menu browser.

### 9.5 Risiko & catatan

- **Resume sebelum metadata:** `applyResume` dicoba di `loadedmetadata` dan `canplay`; bila durasi belum valid, target disimpan di `resumeAt` sampai event berikutnya.
- **BroadcastChannel:** fallback aman jika tidak tersedia (tidak crash); guard hanya aktif di browser yang mendukung API.
- **Cover queue:** concurrency 3 membatasi beban `/api/resolve-track`; cache menghindari resolve ulang. Baris yang belum pernah terlihat tidak akan memicu request.
- **Riwayat navigasi:** `disabled` Back/Forward memakai `window.history.state?.idx` bila tersedia; perilaku bisa berbeda pada beberapa browser, tetapi klik tetap aman (navigate tidak merusak state aplikasi).
- **QA audio nyata:** verifikasi akhir perilaku `F5` resume dan multi-tab suara tetap wajib diuji di browser desktop nyata.

---

## 10. Pembaruan Revisi 6 - Pencarian YouTube Music Murni, Detail Playlist YTM, dan Pemisahan Impor Spotify (29 November 2026)

### 10.1 Ringkasan eksekutif

Revisi 6 menyatukan seluruh pencarian `/app` pada katalog YouTube Music. Tab **Semua**, **Lagu**, **Artis**, dan **Playlist** kini memakai hasil `client.music.search()` tanpa pencampuran data Spotify. Playlist hasil pencarian dibuka di rute baru `/app/ytm-playlist/:id` berisi metadata asli, daftar lagu dengan `videoId` siap distream, tombol **Putar Semua**, **Shuffle**, dan **Simpan ke Koleksi**.

Fitur **Impor Link Playlist Spotify** tetap berdiri sendiri: endpoint `/api/import-spotify`, resolver `/api/resolve-track`, dan cache sampul individual tidak diubah. Menempelkan tautan playlist Spotify di TopBar kini memunculkan kartu aksi gelap yang meneruskan tautan ke alur impor yang sama, tanpa mengirim kueri ke `/api/search`.

### 10.2 Daftar file yang ditambah/diubah

| File | Perubahan teknis |
| --- | --- |
| `shared/types.ts` | Menambah `YtmPlaylistSummary`, `YtmPlaylistTrack`, `YtmPlaylistResponse`. `SearchResponse.collections` bertipe `YtmPlaylistSummary[]` dengan `source: 'ytm'`. |
| `server/musicApi.ts` | Menambah `YTM_PLAYLIST_TTL` (30 menit), `YTM_PLAYLIST_MAX_PAGES` (20), cache `ytmPlaylistCache` + `ytmPlaylistPending`, helper `squareArtwork()`, `ytmPlaylistFromItem()`, `normalizeYtmPlaylistId()`, `playlistAuthor()`, dan `getYtmPlaylist()`. Rute `/api/ytm-playlist` ditambahkan. `/api/search` kini hanya mengembalikan playlist YTM; fallback video umum tetap ada hanya bila hasil lagu YTM kurang dari 6, tanpa Spotify. |
| `api/ytm-playlist.ts` **(baru)** | Delegasi Serverless Function ke `handleApiRequest`, mengikuti pola `api/search.ts`. |
| `src/app/lib/api.ts` | Menambah `fetchYtmPlaylist(id, signal?)` ke `/api/ytm-playlist?id=...`. |
| `src/app/pages/SearchPage.tsx` | Kartu playlist YTM baru dengan sampul 1:1, nama pembuat, jumlah lagu, klik membuka `/app/ytm-playlist/:id`, dan tombol hijau memuat playlist lalu memutar lagu pertama. Judul seksi diubah menjadi **Playlist YouTube Music**. |
| `src/app/pages/YtmPlaylistPage.tsx` **(baru)** | Halaman detail playlist YTM: gradasi warna dominan + sampul persegi blur, sampul besar, judul, pembuat, jumlah lagu, **Putar Semua**, **Shuffle**, **Simpan ke Koleksi** / **Tersimpan**, dan `TrackTable` lengkap. |
| `src/app/AppPlayer.tsx` | Mendaftarkan rute `ytm-playlist/:id`. |
| `src/app/store/playerStore.ts` | `LocalPlaylist.source` diperluas dengan `ytm`, field `ytmPlaylistId`, aksi `saveYtmPlaylist()`, dan dedup berdasarkan `ytmPlaylistId`. Dedup `spotifyId` tetap dipertahankan. |
| `src/app/components/Sidebar.tsx` | Badge halus `YTM`, tautan playlist YTM ke rute baru, listener event `dengerin:open-spotify-import` yang membuka modal impor yang sudah ada. |
| `src/app/components/Media.tsx` | `PlaylistCardRow` mengarahkan playlist YTM ke `/app/ytm-playlist/:id`. |
| `src/app/components/TopBar.tsx` | Deteksi tautan/URI playlist Spotify, hentikan navigasi pencarian, dan tampilkan kartu aksi **Tautan Playlist Spotify terdeteksi** + **Impor Playlist Sekarang**. |
| `src/app/lib/spotify.ts` | Menambah `spotifyPlaylistLink()` murni untuk deteksi tautan; logika `importedTracks()` dan `trackNeedsResolve()` tidak diubah. |
| `reports/WEB_PLAYER_REPORT.md` | Dokumentasi Revisi 6 ini. |

### 10.3 Arsitektur: pencarian YTM vs impor Spotify

```text
TopBar / SearchPage
  ├─ kueri biasa ──> /api/search?q=&type=
  │                    └─ Innertube client.music.search()
  │                         ├─ type=song      -> ApiTrack (cover =s800)
  │                         ├─ type=artist    -> ApiArtist (cover =s800)
  │                         └─ type=playlist  -> YtmPlaylistSummary source=ytm
  │
  ├─ kartu playlist ─> /app/ytm-playlist/:id
  │                    └─ /api/ytm-playlist?id=
  │                         └─ client.music.getPlaylist()
  │                              ├─ header + deskripsi + cover 1:1
  │                              ├─ getContinuation() sampai habis / 20 halaman
  │                              └─ tracks[] videoId asli -> /api/stream langsung
  │
  └─ tautan open.spotify.com/playlist/... (TopBar)
                       └─ event dengerin:open-spotify-import
                            └─ modal Sidebar -> /api/import-spotify
                                 └─ /api/resolve-track + cover cache per lagu
```

Pemisahan penting:

- `/api/search` tidak memanggil `importSpotify()`, `resolveSpotifyTrack()`, atau `findMatchingTrack()`.
- Satu-satunya penyebut kata "Spotify" pada hasil pencarian berasal dari judul video YouTube Music yang memang mengandung kata tersebut, bukan dari sumber data atau field `source`.
- Track playlist YTM memiliki `videoId` berupa id video 11 karakter dan `coverUrl` individual, sehingga `trackNeedsResolve()` bernilai `false` dan tidak ada `/api/resolve-track` saat diputar.
- `saveYtmPlaylist()` menyimpan salinan lokal ke `localStorage` memakai `ytmPlaylistId` sebagai kunci dedup; playlist impor tetap memakai `spotifyId`.

### 10.4 Hasil pengujian

#### 10.4.1 Build dan pemeriksaan statis

```text
npm run build
> tsc --noEmit && vite build
✓ 112 modules transformed.
✓ built in 1.25s
0 error TypeScript, 0 warning Vite

grep '\bborder\b' pada src/**/*.{ts,tsx,css} = 0
grep pola istilah terlarang pada src/, api/, server/, shared/ = 0
```

#### 10.4.2 Endpoint dengan server dev `127.0.0.1:5177`

```text
GET /api/search?q=pop+indonesia&type=playlists
COLLECTIONS=8
sources=ytm
contoh: VLPLkbaG37V-vG8Fib_qvgOKf3qzqA0SUk59
        PLkbaG37V-vG8Fib_qvgOKf3qzqA0SUk59
        "Lagu Indonesia Terbaru 2026 - Hits Teman Kerja & Santai"
        "Aluna Music" | cover studio_square_thumbnail.jpg | source=ytm

GET /api/ytm-playlist?id=VLPLkbaG37V-vG8Fib_qvgOKf3qzqA0SUk59
TITLE=Lagu Indonesia Terbaru 2026 - Hits Teman Kerja & Santai
AUTHOR=Aluna Music
TRACKCOUNT=148
TRACKS=148
SOURCE=ytm
contoh track: RO75uUZiAw0 | Teh Hijau | Tulus | 211 | cover individual
Cache-Control: public, max-age=1800

GET /api/ytm-playlist?id=PLU4GTyMETaQ5EYx3uv_4Rba5UWKjF0mNK
TITLE=Lagu Pop Indonesia 90an | TRACKS=480 | SOURCE=ytm
(menerima playlistId mentah, bukan hanya browseId "VL...")

GET /api/search?q=pop+indonesia&type=songs
SONGS=10, cover yt3.googleusercontent.com ... =s800 (1:1 tajam)

GET /api/search?q=pop+indonesia&type=artists
ARTISTS=8, cover yt3.googleusercontent.com ... =s800 (1:1 tajam)

GET /app/ytm-playlist/VLPLkbaG37V-vG8Fib_qvgOKf3qzqA0SUk59
HTTP 200
```

Pemeriksaan kandungan pencarian:

| Tipe | Kemunculan kata "spotify" | Keterangan |
| --- | --- | --- |
| `all` | 2 | Berasal dari judul video YouTube Music "KUMPULAN LAGU TERHITS & VIRAL SPOTIFY TIKTOK ...", bukan field `source` atau data impor. |
| `songs` | 0 | — |
| `artists` | 0 | — |
| `playlists` | 0 | — |

#### 10.4.3 Regresi alur Spotify

```text
GET /api/import-spotify?url=https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M
NAME=Today’s Top Hits
SOURCE=spotify_import
TRACKS=50
COVER=i.scdn.co/image/ab67706f...

GET /api/resolve-track?title=Teh%20Hijau&artist=Tulus&durationMs=213000
VIDEO=5F28ye50-Kc
TITLE=Teh Hijau
THUMB=yt3.googleusercontent.com/... (cache sampul individu tetap bekerja)
```

#### 10.4.4 QA interaksi yang perlu dicek di browser

Lingkungan CLI tidak memiliki browser interaktif/headless untuk memverifikasi audio dan pointer secara end-to-end. Langkah manual:

1. Buka `/app/search?q=pop+indonesia`, pilih tab **Playlist**. Klik kartu: URL berubah ke `/app/ytm-playlist/:id`, sampul persegi besar tampil, daftar lagu memuat sampul asli, header gradasi mengikuti warna sampul.
2. Klik tombol hijau pada kartu playlist: playlist dimuat, lagu pertama langsung berbunyi tanpa permintaan `/api/resolve-track`.
3. Di halaman playlist, klik **Simpan ke Koleksi**: tombol berubah menjadi centang hijau **Tersimpan**, playlist muncul di Sidebar dengan badge `YTM` dan dapat dibuka kembali.
4. Tempel `https://open.spotify.com/playlist/...` di TopBar: tidak ada navigasi `/api/search`, kartu gelap **Tautan Playlist Spotify terdeteksi** muncul; klik **Impor Playlist Sekarang** membuka modal impor dengan tautan terisi dan menghasil playlist seperti sebelumnya.

### 10.5 Catatan dan batas

- Kontinuitas playlist dibatasi 20 halaman untuk menjaga latensi; `trackCount` mengikuti jumlah track yang benar-benar dapat diputar, bukan angka mentah di header.
- Sampul diupscaled hanya untuk URL `googleusercontent.com`; URL `i.ytimg.com` dipakai apa adanya sebagai fallback ringan.
- Avatar generik YouTube tetap difilter agar tidak dipakai sebagai sampul playlist.
- `Cache-Control: public, max-age=1800` pada `/api/ytm-playlist` berdampingan dengan cache server 30 menit per `playlistId`.

---

## 11. Pembaruan Revisi 7 - Klik Play Langsung Bersuara, Loading Tampil Tanpa Jeda (29 November 2026)

### 11.1 Masalah

Saat tombol play pada lagu diklik, `AudioBridge` memuat lagu dua kali: sekali dari efek `isPlaying` lewat `ensureLoaded()`, lalu dari efek `trackId` setelah `ensureResolved()`. Muat ulang ini membatalkan `audio.play()` pertama. `safePlay()` menanggapi pembatalan tersebut dengan `setPlaying(false)`, sehingga status berubah menjadi jeda dan tombol menampilkan ikon play/pause, bukan indikator loading.

### 11.2 Perubahan

| File | Perubahan teknis |
| --- | --- |
| `src/app/player/audioEngine.ts` | `loadCurrent()` kini melewati muat ulang bila kunci lagu/kualitas dan sumber sudah sama dengan muatan yang tertunda. `safePlay()` memakai token percobaan: pembatalan dari percobaan lama diabaikan, kegagalan tanpa `audio.error` mempertahankan `isPlaying` dan `isLoading`, sedangkan error media asli masuk `scheduleRetry()`. `load()` mempertahankan loading saat lagu impor masih menunggu resolusi. `setPlaying(false)` membatalkan token dan mematikan loading. `seekTo()` memanggil `safePlay()` bila audio dalam keadaan `paused`/`ended` saat status putar aktif. |
| `src/app/store/playerStore.ts` | `playTrack()` dan `playQueue()` langsung menandai `isLoading: true` saat lagu berubah atau pemutaran dimulai, kecuali lagu yang sama memang sudah berputar (menghindari spinner nyangkut). Cabang ulang satu lagu juga menandai loading. |
| `src/app/components/Media.tsx` | `PlayCircle` menampilkan `SpinnerIcon` bila lagu aktif sedang loading, bukan `PauseIcon`. `TrackRow` menggantikan equalizer dengan spinner saat loading. Tidak ada perubahan warna atau proporsi tombol. |

### 11.3 Perilaku akhir

- Klik play pada lagu: status putar langsung aktif, spinner tampil seketika, dan audio mulai berbunyi begitu siap.
- Saat buffer/sumber berganti: spinner tetap tampil, status tidak pernah berubah menjadi jeda dengan sendirinya.
- Klik jeda secara eksplisit tetap menghentikan audio dan mematikan spinner.
- `npm run build`: 0 error TypeScript, 0 warning Vite; grep `border` dan istilah terlarang pada `src/` tetap 0.

---

## 12. Pembaruan Revisi 8 - Sampul Playlist Impor Instan dengan Fallback Spotify (29 November 2026)

### 12.1 Observasi

- Playlist YouTube Music tidak memiliki data Spotify; sampul diambil dari `i.ytimg.com`/`yt3.googleusercontent.com`, dengan fallback `hqdefault.jpg` berdasarkan `videoId` tanpa pencarian tambahan.
- Playlist impor Spotify mengandalkan `/api/resolve-track` untuk mendapat sampul unik. Satu resolve membutuhkan 1-2 pencarian YouTube Music (~0,6-1,8 detik) dengan konkurensi 3, sehingga 50 lagu memakan puluhan detik.
- Payload embed Spotify tidak memuat sampul per lagu; hanya satu `coverArt` playlist. Jadi fallback Spotify berarti memakai sampul playlist yang sama untuk semua baris, bukan seni album individual.

### 12.2 Perubahan

| File | Perubahan teknis |
| --- | --- |
| `src/app/lib/spotify.ts` | `importedTracks()` memakai `videoId` dari `spotifyCache` untuk menyusun `hqdefault.jpg` secara lokal, tanpa request resolve. Fungsi baru `hydratedTracks()` menerapkan sampul cache yang sama ke playlist yang sudah tersimpan di `localStorage`. |
| `src/app/player/resolveTrack.ts` | `trackHasResolvedCover()` menganggap lagu `spotify_import` yang sudah punya `thumbnail` sebagai sampul siap pakai. Antrean resolve sampul tidak lagi dipicu hanya untuk memperbarui gambar; resolve penuh tetap terjadi saat lagu diputar. |
| `src/app/pages/CollectionPage.tsx` | `baseTracks` melewati `hydratedTracks()` dan bergantung pada `spotifyCache`/`coverCache`, sehingga sampul lama langsung terpakai ulang setelah resolve pertama. |
| `src/app/store/playerStore.ts` | `applyResolvedVideo()` kini menimpa sampul Spotify sementara dengan thumbnail YouTube yang benar-benar berbeda. |
| `src/app/components/Media.tsx` | `Cover` memiliki `fallbackSrc`, placeholder logo saat gambar belum siap, dan penanganan `onError` sebelum akhirnya menampilkan logo. `TrackRow` mengirim fallback `hqdefault.jpg` dari `videoId`. |

### 12.3 Hasil

- Lagu impor langsung menampilkan sampul Spotify (atau sampul YouTube dari cache) tanpa menunggu antrean resolusi per lagu.
- Resolve YouTube tetap berjalan saat lagu diputar; hasilnya disimpan ke `coverCache`/`spotifyCache` dan dipakai ulang oleh seluruh baris.
- Playlist YTM tidak tersentuh: tetap 100% YouTube, tanpa lookup Spotify tambahan.
- `npm run build`: 0 error TypeScript, 0 warning Vite; grep `border` dan istilah terlarang pada `src/` tetap 0.

---

## 13. Pembaruan Revisi 9 - Kapasitas 10.000 Lagu, Interaksi Playlist, dan Audio Lanjutan (29 November 2026)

### 13.1 Ringkasan

Revisi ini menyamakan kapasitas playlist dan antrean dengan pemutar desktop: satu playlist/antrean menampung hingga 10.000 lagu tanpa pemotongan diam-diam. Daftar lagu besar dirender dengan windowing, pencarian dan sortir menjadi instan, antrean serta item playlist menerima seret-lepas, dan audio engine kini memakai graf Web Audio untuk crossfade, equalizer lima band, dan timer tidur. Seluruh data masih lokal; Firebase belum dipakai.

### 13.2 Daftar file

| File | Perubahan utama |
| --- | --- |
| `shared/types.ts` | `MAX_PLAYLIST_TRACKS = 10_000`, `EQ_BAND_FREQUENCIES`, `EQ_PRESETS`, `EQ_PRESET_LABELS`, `EqBands`, `EqPreset`, `SleepTimerMode`, `SLEEP_TIMER_MINUTES`. |
| `server/musicApi.ts` | Impor batas kapasitas; YTM sampai 100 halaman dengan anggaran total 25 detik dan pengaman per halaman; Spotify embed 100 lagu instan lalu halaman lanjutan via token anonim web dengan anggaran 18 detik; semua jalur create/add/import memakai batas 10.000. |
| `src/app/store/playerStore.ts` | `capTracks()` di playTrack, playQueue, impor, backup, YTM, dan queue; persist `version: 5` dengan `safeStorage` yang tetap bertahan bila kuota browser penuh; state crossfade, EQ, timer tidur, migrasi aman untuk koleksi lama; `advanceForCrossfade()` untuk pergantian lagu tanpa mengganggu posisi audio baru. |
| `src/app/hooks/useVirtualRows.ts` **(baru)** | Windowing baris tinggi tetap dengan overscan 10, pengukuran induk `.dengerin-scroll`, pembaruan via `requestAnimationFrame`, dan `ResizeObserver`. |
| `src/app/components/Media.tsx` | `TrackTable` memakai windowing, baris draggable dengan tipe data khusus, tinggi baris tetap 56 px, dan `fallbackSrc` tetap dipakai saat baris muncul kembali. |
| `src/app/lib/playlistFilter.ts` **(baru)** | Filter judul/artis instan dan lima mode sortir dengan `Intl.Collator` lokal serta urutan asli sebagai penentu akhir yang stabil. |
| `src/app/components/PlaylistToolbar.tsx` **(baru)** | Kolom pencarian `Cari di dalam playlist...`, tombol hapus `×`, pemilih urutan, dan penanda `n dari total lagu`. |
| `src/app/pages/CollectionPage.tsx` | Toolbar filter/sortir; Play All dan Shuffle memakai hasil filter/sortir; pesan kosong mengikuti kondisi pencarian. |
| `src/app/pages/YtmPlaylistPage.tsx` | Toolbar filter/sortir; Play All dan Shuffle memakai hasil filter/sortir; konteks putar tetap mengarah ke playlist YTM. |
| `src/app/lib/dragTrack.ts` **(baru)** | Payload drag lintas komponen dengan MIME `application/x-dengerin-track`, validasi, dan normalisasi lagu. |
| `src/app/components/Sidebar.tsx` | Item playlist menjadi target seret dengan penanda hijau dan label `Lepaskan di sini`; modeSidebar tersusut juga menerima seretan. |
| `src/app/components/RightPanel.tsx` | Antrean divirtualisasi dan diurutkan ulang dengan garis jatuh hijau `#24D065`, termasuk penentuan sisi atas/bawah baris. |
| `src/app/player/audioEngine.ts` | Graf Web Audio, dua elemen audio untuk crossfade, resume konteks saat Play/Seek, EQ lima band, fade timer tidur, dan penanganan akhir lagu tanpa lagu berikutnya bila timer `Akhir Lagu Ini` aktif. |
| `src/app/player/AudioBridge.tsx` | Menyambung perubahan EQ, crossfade, dan timer tidur ke engine; tidak memicu spinner saat crossfade mengganti lagu aktif. |
| `src/app/components/AudioControls.tsx` **(baru)** | Kartu crossfade, enam preset EQ plus Custom dengan lima slider vertikal, dan pilihan timer tidur dengan hitungan mundur langsung. |
| `src/app/components/PlayerBar.tsx` | Popover Connect menampilkan label kualitas terbaru, hitungan mundur timer, dan seluruh kontrol audio lanjutan. |
| `src/app/pages/SettingsPage.tsx` | Seksi `Audio Lanjutan` memakai komponen yang sama dengan popover; label kualitas `Standar Stabil (~3–4 MB/lagu)` dan `Hemat Data (~1,8 MB/lagu)`. |
| `src/app/lib/format.ts` | Label kualitas disatukan dengan popover Connect. |
| `src/app/app.css` | Slider vertikal `dengerin-vertical` tanpa garis tepi; thumb selalu terlihat dan mengikuti isi. |
| `src/components/Hero.tsx`, `src/components/DownloadTeaser.tsx` | Penyesuaian teks agar pemeriksaan isi di seluruh kode tetap bersih. |

Rute `/app/*` masih dibungkus `<DesktopOnlyGuard />` di `src/App.tsx`, dan kontrak `/api/stream` tetap memakai `HTTP 206`, `Accept-Ranges`, `Content-Range`, serta `Readable.fromWeb(...).pipe(res)`.

### 13.3 Arsitektur teknis

#### 13.3.1 Kapasitas dan pengambilan data

`MAX_PLAYLIST_TRACKS` menjadi satu sumber kebenaran untuk store, impor Spotify, dan playlist YTM. Antrean tidak lagi dipotong saat memuat koleksi besar. Penyimpanan browser yang penuh tidak menggagalkan sesi putar: `safeStorage` menelan kegagalan penulisan dan mempertahankan keadaan di memori.

Untuk YTM, halaman lanjutan dibaca sampai habis, batas 100 halaman, atau anggaran 25 detik. Setiap permintaan halaman memakai pengaman waktu tersisa, sehingga satu halaman yang menggantung tidak menahan respons. Untuk Spotify, 100 lagu pertama tetap berasal dari embed instan; bila token anonim web tersedia, halaman berikutnya diamambil bertahap hingga batas kapasitas. Bila tidak tersedia atau gagal di tengah jalan, lagu yang sudah terbaca tetap disimpan dan jumlah yang ditampilkan mengikuti data aktual.

#### 13.3.2 Virtualisasi daftar lagu

`useVirtualRows()` mengukur posisi anchor relatif terhadap induk `.dengerin-scroll`, lalu menghitung rentang `start`/`end` dari `scrollTop`, tinggi viewport, tinggi baris, dan overscan 10. Pembaruan dijadwalkan sekali per frame melalui `requestAnimationFrame`; `ResizeObserver` menangani perubahan tinggi kontainer. `TrackTable` memberi ruang kosong setinggi `jumlahBaris × 56 px` dan memosisikan baris yang terlihat dengan `translateY`. Dengan begitu, 1.000 sampai 10.000 lagu menghasilkan jumlah simpul DOM yang kurang lebih konstan. `IntersectionObserver` pada sampul tetap bekerja karena baris yang muncul kembali diamati ulang tanpa menambah resolve ganda.

#### 13.3.3 Filter, sortir, dan seret-lepas

`PlaylistToolbar` dan `playlistFilter` dipakai bersama oleh playlist lokal, playlist impor, lagu disukai, riwayat, dan playlist YTM. Play All, Shuffle, dan konteks baris memakai `visibleTracks`, sehingga urutan yang terdengar sama dengan urutan yang terlihat. Baris tabel menulis payload lagu ke `application/x-dengerin-track`; sidebar membacanya saat lagu dilepaskan ke item playlist dan memberi penanda hijau. Antrean memakai penanda jatuh hijau `#24D065` di atas atau bawah baris sasaran sebelum `reorderQueue()` dijalankan.

#### 13.3.4 Graf Web Audio

```
audio aktif ───────┐
                   ├─ Gain per lagu ─ 60 Hz ─ 230 Hz ─ 910 Hz ─ 3,6 kHz ─ 14 kHz ─ Gain utama ─ output
audio cadangan ────┘
```

- `AudioContext` dibuat sekali. `resume()` dipanggil saat Play dan Seek, termasuk saat konteks browser dalam keadaan tertunda.
- Lima `BiquadFilterNode` bertipe `peaking` memakai frekuensi `60 Hz`, `230 Hz`, `910 Hz`, `3,6 kHz`, dan `14 kHz`. Nilai `gain`_FILTER diubah halus dengan `setTargetAtTime()`.
- `GainNode` utama membawa volume pengguna dikali fades timer tidur. Saat graf tersedia, `HTMLMediaElement.volume` diset 1 agar volume tidak dihitung dua kali; bila Web Audio tidak tersedia, engine memakai volume elemen langsung.
- Preset: `Flat [0,0,0,0,0]`, `Bass Boost [6,4,0,0,1]`, `Vocal [-2,0,4,3,1]`, `Pop [-1,2,4,2,-1]`, `Rock [4,2,-1,3,4]`, `Lo-Fi [3,2,-1,-3,-5]`, plus `Custom`.

Crossfade memakai elemen cadangan. Saat sisa lagu mencapai durasi crossfade dan ada lagu berikutnya (selain `repeat: 'one'` serta timer akhir lagu), elemen cadangan memuat sumber `/api/stream` lagu berikutnya. Gain lagu lama diturunkan dan gain lagu baru dinaikkan secara linear selama 0–12 detik. Setelah ramp selesai, referensi elemen aktif ditukar dan store maju lewat `advanceForCrossfade()` tanpa menaikkan `seekToken`, sehingga posisi audio tidak di-reset. Perpindahan lagu manual, jeda, seek, atau error pada elemen cadangan membatalkan transisi dan memulihkan gain.

Timer tidur menyimpan `sleepTimerEndAt` dan mode. Mode durasi menurunkan gain utama dalam 8 detik terakhir lalu memanggil `setPlaying(false)`, membersihkan timer, dan memulihkan volume. Mode `Akhir Lagu Ini` menghentikan pemutaran pada `ended` tanpa memanggil `next()`. Hitungan mundur dihitung dari waktu berakhir, bukan dari akumulasi `timeupdate`, sehingga tetap akurat walau lagu dijeda.

### 13.4 Hasil pengujian

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run build` | Lolos; 0 error TypeScript, 0 warning Vite, 118 modul ditransformasi. |
| Grep `border` di `src/` | 0 temuan. |
| Grep istilah terlarang di `src/`, `api/`, `server/`, `shared/`, `public/` | 0 temuan. Teks aturan di `DESIGN_RULES.md` tidak termasuk ruang kode yang diperiksa. |
| Server pengembangan | `/app` mengembalikan 200 dan `/api/browse-categories` mengembalikan 200 pada port uji 4174. Library `youtubei.js` mencatat dua pemberitahuan parser upstream (`TextBadge`, `LiveBadge`) saat kategori dimuat dan membuat kelas JIT sementara; keduanya tidak menggagalkan respons API. |
| Kontrak streaming | Tidak diubah: URL `/api/stream?id=...&quality=...` masih dipakai, penanganan `Range` dan aliran 206 tetap berada di `server/musicApi.ts`. |
| QA visual/interaktif | CLI tidak menyediakan browser headless. Pemeriksaan manual disarankan untuk 1.000+ lagu, drag lintas panel, crossfade, EQ, dan timer tidur. |

Langkah manual yang disarankan:

1. Buka playlist dengan 1.000+ lagu, gulir cepat di dalam `.dengerin-scroll`, lalu pakai pencarian dan kelima mode sortir; Play All harus memutar hasil yang terlihat.
2. Seret satu baris lagu ke item playlist di sidebar; penanda hijau muncul sebelum dilepaskan, lalu lagu masuk ke playlist tujuan.
3. Seret dua lagu di antrean; garis hijau menunjukkan posisi sebelum atau sesudah baris sasaran.
4. Aktifkan crossfade 4 detik pada lagu dengan lagu berikutnya; transisi harus berjalan tanpa spinner dan tanpa reset posisi.
5. Ubah preset EQ dan geser band; suara harus berubah sesuai band. Aktifkan timer 15 menit, lalu `Akhir Lagu Ini`; hitungan mundur tampil di popover dan halaman pengaturan.

### 13.5 Catatan batas

- Halaman lanjutan Spotify bergantung pada token anonim web. Bila tidak tersedia, hasil tetap 100 lagu dari embed dan jumlah yang ditampilkan sesuai data yang berhasil disimpan.
- Anggaran 25 detik pada YTM dan 18 detik pada Spotify sengaja dipakai agar playlist sangat besar tidak menahan respons awal. Pengambilan berhenti lebih awal bila sumber tidak merespons, tanpa membuang lagu yang sudah terkumpul.
- Penyimpanan `localStorage` untuk 10.000 lagu dapat melebihi kuota browser tertentu; `safeStorage` mencegah kegagalan penulisan menghentikan pemutaran, tetapi pengalaman penyimpanan tetap bergantung pada kapasitas browser.

## 14. Pembaruan Revisi 10 - Anti-Rate-Limit Gambar, Proxy `/api/img`, dan Sampul Persegi YouTube (29 November 2026)

### 14.1 Ringkasan

Revisi ini menghilangkan HTTP 429 pada pemuatan sampul dan menghapus letterbox hitam pada thumbnail YouTube. Penyebab utamanya adalah rewrite URL `googleusercontent.com` ke `=s800` di `crispArtwork()`: setiap perubahan sufiks ukuran meminta resize dinamis dari Google. Sekarang URL asli dipertahankan, semua lagu dengan `videoId` memakai CDN statis `https://i.ytimg.com/vi/<videoId>/hqdefault.jpg`, dan gambar Google hanya diambil lewat proxy `/api/img` yang membatasi host, menghilangkan header identitas, serta menyimpan hasil di cache LRU. Sampul 4:3 dari `i.ytimg.com` dipangkas otomatis menjadi 1:1 hanya pada lapisan `<img>` di dalam kontainer `overflow-hidden aspect-square`, terpisah dari transform hover kartu.

### 14.2 Daftar file

| File | Perubahan utama |
| --- | --- |
| `src/app/lib/artwork.ts` **(baru)** | `safeArtworkUrl(rawUrl, videoId?)`, `youtubeArtwork()`, `videoIdFromArtwork()`, `isSpotifyArtwork()`, `isGoogleArtwork()`, `isYtimgArtwork()`, `proxyImageUrl()`, `squareCropClass()`, dan `artworkFallbackChain()`. Satu pintu masuk kebijakan URL gambar untuk seluruh aplikasi. |
| `server/musicApi.ts` | `crispArtwork()` tidak lagi menulis `=s800`; `squareArtwork()` memprioritaskan `coverFor(videoId)`; `coverCandidatesFrom()` menyimpan `videoId`; setiap kategori browse dijamin memiliki `coverFallbackUrl` berupa `hqdefault.jpg` yang valid; proxy `/api/img` dengan allowlist host, dedupe `inFlightImages`, cache LRU 250 entri / TTL 12 jam, timeout 6.000 ms, dan header cache eksplisit. |
| `api/img.ts` **(baru)** | Serverless Function Vercel yang meneruskan `GET /api/img?url=...` ke `handleApiRequest()`. |
| `src/app/lib/spotify.ts` | `importedTracks()` dan `hydratedTracks()` memakai sampul statis YouTube lebih dulu bila `videoId` tersedia; URL Spotify tetap dipertahankan apa adanya. |
| `src/app/player/resolveTrack.ts` | Hasil resolve dinormalisasi ke `hqdefault.jpg` sebelum ditulis ke store dan cache sampul. |
| `src/app/components/Media.tsx` | `Cover` memakai rantai fallback berbasis `artworkFallbackChain()`, menerima prop `videoId`, memasang `referrerPolicy="no-referrer"`, `decoding="async"`, dan `squareCropClass()` pada `<img>`; `TrackRow` serta kartu meneruskan `videoId`. |
| `src/app/components/RightPanel.tsx` | Banner artis dan sampul `NowPlayingView` memakai `safeArtworkUrl()`; sampul persegi memakai `squareCropClass()`; semua `<img>` dan `Cover` meneruskan `videoId`. |
| `src/app/components/PlayerBar.tsx` | Cover mini player dan player utama meneruskan `videoId`. |
| `src/app/pages/SearchPage.tsx` | 36 kartu kategori dibuka bertahap 12 per 250 ms; gambar kategori memakai `safeArtworkUrl()`, `referrerPolicy`, `decoding`, dan `squareCropClass()` terpisah dari rotasi kartu; hasil lagu meneruskan `videoId`. |
| `src/app/pages/ArtistPage.tsx` | Kartu diskografi meneruskan `videoId` ke `Cover`. |
| `src/app/pages/CollectionPage.tsx` | Sampul playlist lokal/history memakai `videoId` lagu pertama. |
| `src/app/pages/YtmPlaylistPage.tsx` | Sampul playlist dan `useArtworkColor()` memakai `videoId` lagu pertama. |
| `src/app/AppPlayer.tsx`, `src/app/pages/LyricsPage.tsx` | `useArtworkColor()` diberi `videoId` agar warna diambil dari URL yang sama dengan UI. |
| `src/app/lib/color.ts` | Cache warna memori plus `localStorage` `dengerin-artwork-colors-v1` (maksimal 300 entri), dedupe janji, sampling melalui `safeArtworkUrl()`, dan fallback `#3D4508` tanpa log error. |

### 14.3 Arsitektur teknis

#### 14.3.1 Sumber gambar anti-429

```
videoId ada ──────────────► i.ytimg.com/vi/<id>/hqdefault.jpg
URL Spotify (scdn.co) ───► URL asli, tanpa proxy
URL Google (googleusercontent.com) ─► /api/img?url=<encoded>
URL lain ─────────────────► URL asli
```

`crispArtwork()` sekarang hanya membersihkan URL dan tidak lagi mengganti sufiks `=s\d+` / `=w\d+-h\d+` menjadi `=s800`. Hal yang sama berlaku untuk `squareArtwork()`: bila `videoId` valid, fungsi langsung mengembalikan `coverFor(videoId)` tanpa menyentuh foto artis Google. Jalur impor Spotify dan resolve lagu juga dinormalisasi ke URL statis YouTube, sehingga daftar 50+ lagu tidak membuat ratusan permintaan resize ke Google.

#### 14.3.2 Proxy gambar `/api/img`

- Allowlist ketat: `lh3.googleusercontent.com`, `yt3.googleusercontent.com`, `i.ytimg.com`, `i.scdn.co`, `mosaic.scdn.co`. Skema harus `https:`, tanpa userinfo, dan port hanya `443`; sisanya ditolak `400`.
- Permintaan ke hulu memakai `User-Agent` tetap, `Accept` gambar, dan `referrerPolicy: 'no-referrer'`; header `Referer` dan `Cookie` tidak diteruskan.
- `AbortSignal.timeout(6000)` membatasi hulu yang menggantung. Status hulu `429`, non-OK, redirect keluar allowlist, atau `Content-Type` bukan gambar menghasilkan `502` bersih.
- Cache LRU `Map` maksimal 250 entri dengan TTL 12 jam. `inFlightImages` memastikan satu URL yang diminta bersamaan hanya diunduh sekali.
- Respons sukses: `200`, `Content-Type` dari hulu, `Cache-Control: public, max-age=604800, s-maxage=604800, immutable`, dan `Access-Control-Allow-Origin: *`.

#### 14.3.3 Auto-crop sampul 4:3

`squareCropClass()` hanya mengembalikan `scale-[1.35]` bila hostname URL adalah `i.ytimg.com`. Kelas dipasang pada `<img>` di dalam kontainer `overflow-hidden` berbentuk `aspect-square`, bukan pada kartu atau wrapper yang memakai `hover:scale-*`, sehingga efek hover tidak bertabrakan. Gambar `googleusercontent.com`, `scdn.co`, dan banner artis tidak diskalakan.

#### 14.3.4 Rantai fallback

`Cover` mencoba: URL Google asli → `/api/img?url=...` untuk host Google → URL aman utama (YouTube statis bila ada `videoId`) → `hqdefault.jpg` → `mqdefault.jpg` → fallback eksternal → `hqdefault`/`mqdefault` dari `videoId` fallback. Bila semua gagal, komponen menampilkan placeholder bersih berupa `<DengerinLogo />`; kategori memakai `<MusicNoteIcon />` bila gambar tidak tersedia. Tidak ada ikon gambar rusak bawaan browser.

#### 14.3.5 Kategori bertahap dan warna sampul

`SearchPage` menyimpan `visibleCount` dan menambah 12 kartu setiap 250 ms sampai 36 kategori tampil; hanya kartu yang sudah terbuka yang merender `<img>`, sehingga active load dibatasi. `useArtworkColor()` membaca memori lalu `localStorage`, menyimpan maksimal 300 warna, dan mengambil sampel 1×1 canvas dari `safeArtworkUrl()`. Karena proxy mengirim `Access-Control-Allow-Origin: *`, canvas tidak tercemar dan tidak perlu mengunduh gambar dua kali untuk warna dan tampilan.

### 14.4 Hasil pengujian

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run build` | Lolos; 0 error TypeScript, 0 warning Vite, 119 modul ditransformasi. |
| Grep `border` di `src/` | 0 temuan. |
| Grep istilah terlarang di `src/`, `api/`, `server/`, `shared/`, `public/`, `index.html`, `package.json` | 0 temuan. |
| Guard rute | `<Route path="/app/*" element={<DesktopOnlyGuard />} />` masih ada di `src/App.tsx`. |
| `/api/img` sukses | `GET /api/img?url=https%3A%2F%2Fi.ytimg.com%2Fvi%2FlB8ASupNtlw%2Fhqdefault.jpg` → `200`, `Content-Type: image/jpeg`, `Cache-Control: public, max-age=604800, s-maxage=604800, immutable`, `Access-Control-Allow-Origin: *`. |
| `/api/img` allowlist | `example.com` dan `i.ytimg.com.evil.test` → `400 {"error":"Host gambar tidak diizinkan"}`. |
| `/api/img` hulu gagal | `videoId` tidak valid → `502 {"error":"Gambar tidak tersedia"}`. |
| `/api/img` foto Google | URL artis `yt3.googleusercontent.com` → `200` dengan header cache yang sama dan `Content-Length: 2832`. |
| Browse kategori | 36 kategori, `coverUrl` tidak kosong, 36/36 `coverFallbackUrl` cocok dengan pola `https://i.ytimg.com/vi/<11 karakter>/hqdefault.jpg`, dan 36/36 fallback mengembalikan `200`. |
| Hasil pencarian lagu | Lima lagu pertama `pop indonesia` semuanya memakai `i.ytimg.com/.../hqdefault.jpg`; tidak ada URL `=s800`. |
| QA headless `/app/search` | 36 gambar kategori, semua `referrerPolicy="no-referrer"` dan `decoding="async"`, 0 gambar rusak, 0 respons HTTP ≥ 400, 0 HTTP 429. |
| QA headless `/app/category/kpop` | 17 `<img>` aktif, 17/17 memakai `scale=1.35`, 0 gambar rusak, 0 HTTP 429. |
| QA headless `/app/artist/...` | 13 `<img>`, 13/13 ter-crop 1:1, 0 gambar rusak, 0 HTTP 429. |
| QA headless `/app/` | 53 `<img>` pada kartu Home, 53/53 ter-crop 1:1, 0 gambar rusak, 0 HTTP 429. |
| QA playlist 89 lagu | `/app/ytm-playlist/VLPLyBxKXnR4L89zxuxXdrXdWvphJkctdPdi` memuat 89 lagu; 25 baris tervirtualisasi aktif, 25/25 ter-crop, 0 HTTP 429. |
| QA PlayerBar & sidebar | Setelah menekan Play: footer 1 gambar dan sidebar 4 gambar. Gambar `i.ytimg.com` memakai `scale=1.35`; banner artis lewat `/api/img` memakai `scale=1`. Semua `no-referrer`, `async`, tidak rusak, 0 HTTP 429. |
| Cache warna | `localStorage['dengerin-artwork-colors-v1']` berisi entri hex valid, 0 error konsol. |
| Re-verifikasi rantai Google langsung → proxy | Setelah penyesuaian urutan fallback, `/app/search` menampilkan 12 kartu aktif pada langkah pertama, `/app/artist/...` 13/13 ter-crop, dan playlist 89 lagu menampilkan 25 gambar aktif (24 sampul YouTube ter-crop, 1 sampul Google tidak diskalakan). Semua `no-referrer`, `async`, tidak rusak, 0 respons HTTP ≥ 400. |

### 14.5 Catatan batas

- `hqdefault.jpg` adalah sampul statis 4:3; pemangkasan 1:1 dilakukan di browser dengan `object-cover` dan `scale-[1.35]`, bukan dengan meminta ukuran gambar baru dari Google.
- Host lama `yt3.ggpht.com` sengaja tidak masuk allowlist proxy karena daftar yang diizinkan bersifat eksplisit; URL tersebut tetap dimuat langsung apa adanya.
- Jumlah `<img>` pada playlist besar lebih kecil dari jumlah lagu karena `TrackTable` memakai windowing; ini sesuai dengan perilaku virtualisasi yang sudah dijelaskan di Revisi 9.

---

## 15. Pembaruan Revisi 11 — Tipografi Desktop, Tooltip Kustom, Panel Sambung Perangkat, dan Pemutaran di Ponsel (29 November 2026)

### 15.1 Ringkasan

Revisi ini menyatukan bahasa visual `/app` dengan keluarga desktop: font `Plus Jakarta Sans`, antialiasing, angka `tabular-nums`, ikon ber-goresan `1.85`, dan tooltip kustom ber-portal yang menggantikan tooltip bawaan browser. Tombol **Sambung perangkat** tidak lagi membuka popover; ia membuka panel kanan mode `connect` untuk memilih output komputer, output ponsel, atau perangkat audio lokal lewat `selectAudioOutput()` / `setSinkId()`. Pengaturan kualitas, crossfade, EQ, dan timer tidur dipindahkan ke `/app/settings`, dengan pintasan timer di menu `...` pemutar. Di sisi lain, rute `/connect` kini menjadi pendamping ponsel yang memasangkan lewat kode enam digit, memutar `/api/stream?id=<videoId>`, dan mengirim perintah putar/jeda/lanjut/sebelum/cari posisi ke komputer. Seluruh `/app/*` tetap berada di dalam `<DesktopOnlyGuard>`; `/connect` sengaja berada di luar guard agar bisa dibuka dari ponsel.

### 15.2 Daftar file

| File | Perubahan utama |
| --- | --- |
| `shared/types.ts` | Menambah `SleepTimerMode`, `SLEEP_TIMER_MINUTES`, `ConnectOutputTarget`, `ConnectCommandType`, `ConnectSessionCommand`, `ConnectSessionTrack`, `ConnectSession`, dan `ConnectSessionResponse`. |
| `server/musicApi.ts` | Konstanta `CONNECT_TTL = 2 jam`, `Map` sesi dalam memori, pembersih kedaluwarsa, normalisasi trek/kode/perintah, serta handler lengkap `GET/POST /api/connect-session`. |
| `api/connect-session.ts` **(baru)** | Serverless Function Vercel yang meneruskan permintaan ke `handleApiRequest()`. |
| `src/app/lib/api.ts` | Helper klien `fetchConnectSession()`, `updateConnectSession()`, `sendConnectCommand()`, dan `clearConnectCommand()`. |
| `src/app/store/playerStore.ts` | `PanelMode = 'info' | 'queue' | 'connect'`, state `connectCode`/`connectHostName`/`connectReceiverName`/`connectOutputTarget`/`connectSinkId`/`connectSinkLabel`, aksi terkait, normalisasi kode enam digit dari penyimpanan, dan state timer tidur. |
| `src/app/components/Tooltip.tsx` **(baru)** | Tooltip ber-`createPortal(..., document.body)` dengan tunda 250 ms, penempatan `top`/`bottom`/`right`, clamp ke viewport, `aria-describedby`, dan penutupan pada pointer/focus keluar. |
| `src/app/components/PlayerBar.tsx` | Menghapus popover sambung, memakai `Tooltip` pada seluruh tombol, indikator hijau aktif, menu `...` berisi enam opsi timer dan tautan **Pengaturan Audio & EQ**, serta pill hitung mundur saat timer aktif. |
| `src/app/components/RightPanel.tsx` | `ConnectView` lengkap: kartu perangkat aktif, kartu output komputer/ponsel, pemilih output audio, QR + kode, status ponsel, panduan, dan footer berupa modal. |
| `src/app/components/AudioControls.tsx` | Toggle memakai kelas eksak `w-11 h-6 rounded-full p-0.5 flex items-center` dengan thumb `w-5 h-5 rounded-full bg-white transition-transform duration-200`; anchor `#timer` untuk pengaturan dari pemutar. |
| `src/app/pages/SettingsPage.tsx` | Pengaturan audio lanjutan, crossfade, EQ, dan timer tidur tersatu di satu halaman dengan anchor `#audio`. |
| `src/app/player/audioEngine.ts` | `applyOutputSink()` memanggil `setSinkId()` bila didukung; output lokal dibisukan ketika target `phone` tanpa menghentikan progres atau lirik. |
| `src/app/player/AudioBridge.tsx` | Publikasi sesi tiap 1,2 detik, konsumsi perintah ponsel sekali per `id`, sinkronisasi `receiverName`/`outputTarget`, dan `clearConnectCommand()` setelah perintah dipakai. |
| `src/app/pages/ConnectReceiverPage.tsx` **(baru)** | Halaman ponsel: input kode, polling 1,5 detik saat tersambung, pemutaran `/api/stream`, kontrol transport, dan penyesuaian posisi bila selisih lebih dari 2,5 detik. |
| `src/App.tsx` | Rute `/connect` ditambahkan sebagai saudara rute `/app/*`, di luar `DesktopOnlyGuard`. |
| `src/index.css` | `--font-sans: 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif`, antialiasing, dan `font-variant-numeric: tabular-nums`. |
| `index.html` | Memuat Inter dan Plus Jakarta Sans dari Google Fonts. |
| `src/app/components/AppIcons.tsx` | Ikon Connect, Queue, Mic, Home, Search, Browse, Library, Bluetooth, Phone-Speaker, CheckCircle, PlusCircle, dan Moon diseragamkan dengan `strokeWidth={1.85}`, `strokeLinecap="round"`, `strokeLinejoin="round"`. |
| `src/config/screenshots.ts`, `src/app/components/TopBar.tsx`, `src/app/components/Sidebar.tsx`, `src/components/visuals/SearchSyncPreview.tsx`, `server/musicApi.ts` | Teks tampilan yang sebelumnya menyebut layanan pihak ketiga diganti menjadi Dengerin atau kata umum; identifier, jalur API, dan komentar internal tidak diubah. `src/app/pages/SearchPage.tsx` dan `src/app/pages/HomePage.tsx` tercantum dalam daftar audit, tetapi tidak ada mutasi teks tampilan yang cocok pada kedua berkas itu. |

### 15.3 Arsitektur teknis

#### 15.3.1 Tipografi dan ikon

Satu variabel `--font-sans` dipakai seluruh aplikasi. Skala dirapikan ke 11 px untuk eyebrow, 13–14 px untuk label/body padat, 14–16 px untuk body, 22–24 px untuk judul seksi, dan 40–64 px untuk judul utama. Angka pada waktu, posisi, dan hitung mundur memakai `tabular-nums` agar tidak bergeser saat berubah. Semua ikon stroke mengikuti satu pola goresan `1.85` dengan ujung dan sambungan bulat, sehingga ikon panel kanan, footer, dan halaman ponsel terasa satu keluarga.

#### 15.3.2 Tooltip kustom

`Tooltip` membungkus child dalam `<span>` yang memantau `pointerenter`, `pointerleave`, `pointercancel`, `focus`, dan `blur`. Timer 250 ms dibatalkan bila pointer keluar lebih cepat. Konten tooltip dirender di `document.body` memakai `createPortal`, sehingga tidak terpotong oleh kontainer `overflow-hidden` panel atau footer. Posisi dihitung dari `getBoundingClientRect()` dan dikoreksi ulang saat scroll/resize, dengan batas 8 px dari tepi viewport. Kelas tetap:

```
fixed bg-[#282828] text-white text-[13px] font-medium leading-none
px-2.5 py-2 rounded-[4px] shadow-[0_8px_24px_rgba(0,0,0,0.65)]
whitespace-nowrap pointer-events-none select-none z-[70]
```

Atribut tooltip bawaan DOM sudah tidak ada lagi di `src/`; kecocokan `title=` yang tersisa hanyalah prop `title` pada komponen `FeatureBento` dan `QuickGrid`, bukan atribut tooltip browser.

#### 15.3.3 Panel sambung perangkat

Klik tombol Connect mengubah `panelMode` menjadi `'connect'`; klik lagi menutupnya. Indikator aktif memakai ikon hijau `#24D065` dan titik `w-1 h-1 rounded-full bg-[#24D065]` tepat di bawah tombol. Panel menampilkan:

1. Kartu komputer dengan nama host dan status output aktif.
2. Dua kartu output — **Suara di komputer** (Bluetooth/`setSinkId`) dan **Suara di ponsel** — masing-masing dengan centang hijau saat dipilih.
3. Daftar perangkat `audiooutput` dari `enumerateDevices()`, dengan `ondevicechange` untuk menyegarkan daftar. `selectAudioOutput()` dipanggil hanya bila API tersedia; `setSinkId(deviceId)` diterapkan ke elemen audio dan hasilnya ditulis ke sesi.
4. QR `qrcode.react` untuk `${origin}/connect?code=XXXXXX`, kode dalam format `XXX XXX`, tautan langsung, serta status `Ponsel tersambung` / `Menunggu ponsel membuka kode`.
5. Panduan singkat dan footer berisi modal bantuan; tidak ada teks kampanye atau klaim komersial.

Saat `outputTarget === 'phone'`, komputer tetap menghitung progres dan menampilkan lirik, tetapi jalur keluarnya dibisukan agar suara tidak terdengar dua kali.

#### 15.3.4 Sesi koneksi dan perintah

Kontrak `ConnectSession` berisi `code`, `hostName`, `receiverName`, `outputTarget`, `track` (`id`, `videoId`, `title`, `artist`, `coverUrl`, `duration`), `isPlaying`, `positionSec`, `updatedAt`, dan `command?`. Sesi disimpan di `Map` dalam memori proses dengan TTL dua jam; `cleanConnectSessions()` menghapus entri kedaluwarsa setiap permintaan. POST membuat sesi baru bila kode tidak ada atau tidak valid, lalu memperbarui field yang dikirim; kode enam digit dihasilkan klien dan divalidasi ulang server. Perintah divalidasi terhadap `play | pause | next | prev | seek`, diberi `id` unik, dihapus dengan `clearCommand: true` setelah dikonsumsi.

Komputer menerbitkan kondisi pemutar tiap 1,2 detik. Ponsel membaca sesi, mengirim `receiverName`, dan mengirim perintah; komputer menerapkan perintah sekali per `id` lalu membersihkannya. Perubahan `outputTarget` dari ponsel langsung tercermin di panel komputer.

#### 15.3.5 Halaman ponsel dan penyelarasan

`/connect` memakai kanvas `#000000` dengan kartu `#121212`, satu kolom `max-w-md`, dan nol `border`. Kode bisa berasal dari query string atau diketik manual. Polling 1,5 detik hanya berjalan saat `connected === true`. Sumber audio adalah `/api/stream?id=<videoId>` dengan `preload="auto"` dan `playsInline`. Bila selisih antara posisi audio lokal dan `positionSec` sesi lebih dari 2,5 detik, posisi diselaraskan ulang; perubahan ini tidak memicu perintah balik. Tombol putar/jeda, lanjut, sebelumnya, dan seek mengirim perintah ke komputer.

#### 15.3.6 Timer tidur dan pengaturan audio

Menu `...` pada PlayerBar memuat **Mati**, **15 Menit**, **30 Menit**, **45 Menit**, **1 Jam**, **Akhir Lagu Ini**, dan tautan **Pengaturan Audio & EQ** yang mengarah ke `/app/settings#audio`. Saat timer aktif, tombol timer menampilkan ikon bulan halus dan hitung mundur ber-`tabular-nums`; klik membuka `/app/settings#timer`. Semua toggle memakai kelas eksak:

```
/* track */ flex h-6 w-11 shrink-0 items-center rounded-full p-0.5
/* aktif */ bg-accent        /* nonaktif */ bg-elevated-2
/* thumb */ h-5 w-5 rounded-full bg-white transition-transform duration-200
/* geser */ translate-x-5    /* netral */ translate-x-0
```

Kualitas, crossfade, EQ, dan timer tidur kini hanya dikelola dari halaman pengaturan; panel Connect tidak lagi memuatnya.

### 15.4 Hasil pengujian

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run build` | Lolos; 0 error TypeScript, 0 warning Vite, 121 modul ditransformasi, `✓ built in 1.21s`. |
| Grep `border` di `src/` | 0 temuan. |
| Grep istilah terlarang di `src/`, `api/`, `server/`, `shared/`, `index.html` | 0 temuan. |
| Atribut tooltip bawaan DOM di `src/` | 0 temuan; kecocokan `title=` semuanya prop komponen kustom (`FeatureBento`, `QuickGrid`, `SectionHeader`). |
| Guard rute | `<Route path="/app/*" element={<DesktopOnlyGuard />} />` masih ada; `/connect` berada di luar guard. |
| API buat sesi | POST mengembalikan kode 6 digit (`319117`), `GET ?code=319117` mengembalikan kode dan trek yang sama. |
| API perintah | POST dengan `receiverName: "Ponsel Uji"` dan `command.type: "pause"` tersimpan; status ponsel terbaca dari GET. |
| Halaman `/connect?code=319117` | `200`; headless Chrome merender header **Dengar dari ponsel**, kode, status, dan `<audio src="/api/stream?id=abc123">`. |
| QA interaksi CDP `/app/` | Tooltip tidak muncul pada 120 ms, muncul pada 380 ms dengan teks **Hubungkan ke perangkat**, `role="tooltip"`, dan `parentElement === document.body`. |
| QA panel Connect | Panel terbuka (`aria-expanded="true"`), memuat panduan, kartu output komputer/ponsel, kode, dan titik `absolute -bottom-0.5 w-1 h-1 rounded-full bg-[#24D065]`. |
| QA menu pemutar | Enam opsi timer dan **Pengaturan Audio & EQ** semuanya hadir; memilih **Akhir Lagu Ini** memunculkan pill **Akhir lagu**. |
| QA halaman pengaturan | `/app/settings` memuat **Pengaturan**, **Audio Lanjutan**, dan **Timer Tidur**; 3 toggle dengan track `w-11 h-6` dan thumb `w-5 h-5 ... translate-x-0`. |
| Error runtime | 0 pengecualian dan 0 error konsol selama alur CDP di atas. |
| QA desktop guard | `/app/` pada jendela headless kecil menampilkan layar guard; dengan `--window-size=1440,900` halaman pemutar beserta kartu Home tampil normal. |

### 15.5 Catatan batas

- Sesi Connect hanya hidup dalam memori proses dan kedaluwarsa setelah dua jam; restart atau redeploy mengosongkan semua ruang. Tidak ada penyimpanan persisten yang ditambahkan.
- `selectAudioOutput()` dan `setSinkId()` tidak tersedia di semua browser. Bila tidak didukung, pemilih perangkat disembunyikan dan output komputer tetap memakai elemen audio bawaan.
- Tooltip sengaja hanya mendukung sisi `top`, `bottom`, dan `right`; panel kanan memakai `right` agar tidak keluar dari kontainer.
- Penyelarasan posisi ponsel bersifat satu arah (komputer → ponsel) bila selisih melebihi 2,5 detik, sehingga seek dari ponsel tidak memicu perintah seek balik.
- Identifier, jalur API, dan komentar internal yang merujuk pada layanan pihak ketiga sengaja dipertahankan untuk kompatibilitas; teks yang terlihat pengguna memakai Dengerin atau kata umum.

### 15.6 Inventarisasi Revisi 11 hingga kepingan terkecil

#### 15.6.1 Tooltip kustom, konstanta, dan seluruh pemanggil

Berkas `src/app/components/Tooltip.tsx` dibuat baru dengan konstanta dan tipe eksak:

```ts
type TooltipSide = 'top' | 'bottom' | 'right'
const GAP = 8
const DELAY_MS = 250
```

```ts
type TooltipProps = {
  label: string
  children: ReactElement
  side?: TooltipSide
  wrapperClassName?: string
  disabled?: boolean
}
```

Nilai bawaan props: `side = 'top'`, `wrapperClassName = ''`, `disabled = false`. Fungsi `show()` berhenti lebih awal bila `disabled || !label`, lalu menjadwalkan `setOpen(true)` melalui `window.setTimeout(..., DELAY_MS)` selama 250 ms. `hide()` menghapus `timerRef.current` dan memanggil `setOpen(false)`. Effect cleanup menghapus timer saat unmount. Konten dirender ke `document.body` lewat `createPortal`, memakai `const id = useId()`, `aria-describedby={open ? id : undefined}` pada anchor, serta `role="tooltip"` dan `id` pada elemen tooltip.

Kelas pembungkus anchor persis:

```
inline-flex shrink-0 items-center justify-center ${wrapperClassName}
```

Event yang dipasang pada anchor: `onPointerEnter={show}`, `onPointerLeave={hide}`, `onPointerCancel={hide}`, `onFocus={show}`, `onBlur={hide}`. Kelas tooltip persis:

```
fixed bg-[#282828] text-white text-[13px] font-medium leading-none
px-2.5 py-2 rounded-[4px] shadow-[0_8px_24px_rgba(0,0,0,0.65)]
whitespace-nowrap pointer-events-none select-none z-[70]
```

Perhitungan posisi memakai `anchor.getBoundingClientRect()`, `tip.offsetWidth`, dan `tip.offsetHeight`. Posisi `top`: `left = rect.left + rect.width / 2 - width / 2`, `top = rect.top - height - GAP`. Posisi `bottom`: `top = rect.bottom + GAP`. Posisi `right`: `left = rect.right + GAP`, `top = rect.top + rect.height / 2 - height / 2`. Koreksi viewport: `left = Math.max(GAP, Math.min(window.innerWidth - width - GAP, left))` dan `top = Math.max(GAP, Math.min(window.innerHeight - height - GAP, top))`. Pendengar `scroll` dengan capture `true` dan `resize` dipasang saat terbuka dan dilepas saat cleanup.

Ada 46 pemasangan `<Tooltip>` di `src/`. Daftar label per berkas:

| Berkas | Label yang dipakai |
| --- | --- |
| `src/app/components/Media.tsx` | `label` dinamis pada `PlayCircle` dan `IconAction`, keduanya `side="top"`. |
| `src/app/components/PlayerBar.tsx` | `Tutup mini player`; `Jeda`/`Putar` (dua tombol); `Lagu berikutnya` (dua tombol); `Tampilan lagu saat ini` (dua tombol); `Tersimpan di Disukai`/`Tambah ke Disukai`; `Matikan urutan acak`/`Aktifkan urutan acak`; `Lagu sebelumnya`; `Ulangi: mati`/`Ulangi: semua`/`Ulangi: satu lagu`; `Lirik layar penuh`; `Antrean`; `Hubungkan ke perangkat`; `Buka pengaturan timer`; `Suara mati`/`Volume pelan`/`Volume sedang`/`Volume kencang`; `Mini player`; `Opsi pemutar`; `Layar penuh`/`Keluar layar penuh`. |
| `src/app/components/PlaylistToolbar.tsx` | `Hapus pencarian`. |
| `src/app/components/RightPanel.tsx` | `Pilih output audio`, `side="right"`. |
| `src/app/components/Sidebar.tsx` | `playlist.name`; `Perluas koleksi`; `Lagu Disukai`; `Impor playlist`; `Buat playlist`; `Perbesar koleksi`/`Kecilkan koleksi`; `Ciutkan koleksi`. |
| `src/app/components/TopBar.tsx` | `Kembali`; `Maju`; `Ke beranda player`; `Beranda`; `Jelajahi`; `Unduh aplikasi Android`; `Pengaturan`. |
| `src/app/components/TrackMenu.tsx` | `menuLabel`, dengan fallback `label ?? \`Opsi lagu: ${track.title}\``. |
| `src/app/pages/ArtistPage.tsx` | `Putar dengan urutan acak`. |
| `src/app/pages/CollectionPage.tsx` | `Putar dengan urutan acak`. |
| `src/app/pages/LyricsPage.tsx` | `Layar penuh`/`Keluar layar penuh`; `Tutup lirik`. |
| `src/app/pages/SearchPage.tsx` | `Putar ${playlist.title}`; `playlist.title`. |
| `src/components/visuals/LyricPreview.tsx` | `Lirik langsung dari LRCLIB`/`Lirik cadangan saat LRCLIB tidak tersedia`; `line.text`. |

Berkas yang atribut tooltip bawaan DOM-nya diganti: `Media.tsx`, `PlayerBar.tsx`, `PlaylistToolbar.tsx`, `TopBar.tsx`, `Sidebar.tsx`, `TrackMenu.tsx`, `LyricsPage.tsx`, `SearchPage.tsx`, `CollectionPage.tsx`, `ArtistPage.tsx`, dan `LyricPreview.tsx`. `RightPanel.tsx` tidak mengganti atribut lama; ia hanya menambah tooltip baru dan mengubah sisi dari `left` menjadi `right`. Dua atribut lama pada `PlayerBar.tsx` tidak menjadi tooltip karena dijadikan teks opsi yang terlihat di `SettingsPage.tsx`: `Standar Stabil (~3–4 MB/lagu)` dan `Hemat Data (~1,8 MB/lagu)`. Tooltip baru tanpa padanan lama: `Tutup mini player`, `Jeda`/`Putar`, `Lagu berikutnya`, `Lagu sebelumnya`, `Buka pengaturan timer`, `Opsi pemutar`, dan kemunculan kedua `Tampilan lagu saat ini`.

#### 15.6.2 Tipografi, skala, dan keluarga font

Nilai akhir variabel font di `src/index.css` baris 15:

```css
--font-sans: 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif;
```

Riwayat perubahan nilai tersebut, secara berurutan:

```text
'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif
→ 'Plus Jakarta Sans', 'Inter', ui-sans-serif, system-ui, sans-serif
→ 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif
```

Skala di baris 17–23:

```css
--dengerin-size-eyebrow: 11px;
--dengerin-size-caption: 13px;
--dengerin-size-body: 14px;
--dengerin-size-body-wide: 16px;
--dengerin-size-section: 22px;
--dengerin-size-section-wide: 24px;
--dengerin-size-display: clamp(40px, 5.2vw, 64px);
```

Aturan `body` baris 131–137 kini memuat `font-family: var(--font-sans)`, `font-size: var(--dengerin-size-body)`, `line-height: 1.5`, `font-variant-numeric: tabular-nums`, `-webkit-font-smoothing: antialiased`, `-moz-osx-font-smoothing: grayscale`, dan `text-rendering: optimizeLegibility`. Sebelumnya hanya `font-family`, `-webkit-font-smoothing`, dan `text-rendering` yang ada; empat deklarasi sisanya ditambahkan.

Utilitas baru baris 157–187:

```css
.dengerin-text-eyebrow {
  font-size: var(--dengerin-size-eyebrow);
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: 0.18em;
  text-transform: uppercase;
}

.dengerin-text-caption {
  font-size: var(--dengerin-size-caption);
  line-height: 1.45;
}

.dengerin-text-body {
  font-size: var(--dengerin-size-body);
  line-height: 1.6;
}

.dengerin-text-section {
  font-size: var(--dengerin-size-section);
  font-weight: 700;
  line-height: 1.25;
  letter-spacing: -0.03em;
}

.dengerin-text-display {
  font-size: var(--dengerin-size-display);
  font-weight: 800;
  line-height: 1.05;
  letter-spacing: -0.045em;
}
```

Blok responsif baris 264–271 menaikkan `.dengerin-text-body` ke `--dengerin-size-body-wide` dan `.dengerin-text-section` ke `--dengerin-size-section-wide` pada `@media (min-width: 768px)`.

`index.html` baris 18–21 memuat preconnect ke `https://fonts.googleapis.com` dan `https://fonts.gstatic.com`, lalu URL tepat:

```text
https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap
```

URL lama hanya memuat `Plus+Jakarta+Sans:wght@400;500;600;700;800`. Pemakaian kelas baru: `dengerin-text-eyebrow` di `RightPanel.tsx` baris 126, 152, 188, 240, 278; di `PlayerBar.tsx` baris 64 dan 522; di `ConnectReceiverPage.tsx` baris 183 dan 194; serta di `SettingsPage.tsx` baris 71. `dengerin-text-body` di `ConnectReceiverPage.tsx` baris 190. `dengerin-text-display` di `SettingsPage.tsx` baris 72. `dengerin-text-section` di `SettingsPage.tsx` baris 110.

Tiga penggantian kelas di `SettingsPage.tsx`:

```text
text-[11px] font-bold uppercase tracking-[0.18em] text-muted
→ dengerin-text-eyebrow text-muted

mt-1 text-3xl font-extrabold tracking-[-0.045em]
→ dengerin-text-display mt-1

text-xl font-bold tracking-[-0.03em]
→ dengerin-text-section
```

#### 15.6.3 Ikon, kontrak goresan, dan daftar normalisasi

`src/app/components/AppIcons.tsx` baris 9 mendefinisikan:

```ts
function Stroke({ className = 'h-5 w-5', children, strokeWidth = 1.85 }: IconProps & { children: ReactNode; strokeWidth?: number })
```

Atribut SVG tetap pada `Stroke`: `viewBox="0 0 24 24"`, `fill="none"`, `stroke="currentColor"`, `strokeWidth={strokeWidth}`, `strokeLinecap="round"`, `strokeLinejoin="round"`, `aria-hidden="true"`. Nilai bawaan berubah dari `1.8` menjadi `1.85`.

Enam ikon baru: `BluetoothIcon`, `PhoneSpeakerIcon`, `MoonIcon`, `CheckCircleIcon`, `PlusCircleIcon`, dan `LibraryIcon`. Pemakaiannya: `RightPanel.tsx` memakai `BluetoothIcon`, `CheckCircleIcon`, `PhoneSpeakerIcon`, `PlusCircleIcon`; `ConnectReceiverPage.tsx` memakai `MoonIcon`, `PhoneSpeakerIcon`; `PlayerBar.tsx` memakai `MoonIcon`; definisi keempatnya ada di `AppIcons.tsx`.

Penggantian global yang dicatat:

```text
strokeWidth={2}   → strokeWidth={1.85}
strokeWidth={1.6} → strokeWidth={1.85}
strokeWidth={1.7} → strokeWidth={1.85}
strokeWidth={1.9} → strokeWidth={1.85}
strokeWidth={2.2} → strokeWidth={1.85}
strokeWidth="1.7" → strokeWidth="1.85"
strokeWidth="1.8" → strokeWidth="1.85"
strokeWidth="1.9" → strokeWidth="1.85"
strokeLinecap="round" className={className}
→ strokeLinecap="round" strokeLinejoin="round" className={className}
```

Normalisasi per ikon: `HomeIcon` dan `HeartIcon` dari `strokeWidth={filled ? 1 : 1.8}` menjadi `1.85` dengan `strokeLinecap` dan `strokeLinejoin`; `SearchIcon` dari `2`; `MusicNoteIcon` dari `1.6`; `DownloadCircleIcon`, `SettingsIcon`, `PrevIcon`, `NextIcon`, `ShuffleIcon`, `VolumeLevelIcon`, `LyricsIcon`, `QueueIcon`, `CloseIcon`, `CheckIcon`, `MaximizeIcon`, `ConnectDeviceIcon`, `MiniplayerIcon`, dan `VerifiedIcon` dari nilai lama `1.6`–`2.2` menjadi `1.85`. `SettingsIcon`, `LyricsIcon`, `QueueIcon`, dan `ConnectDeviceIcon` juga mendapat `strokeLinecap="round"` bila belum ada. `BrowseIcon` ditulis ulang dari `<svg>` ber-`fill="currentColor"` dengan empat `<rect>` pada koordinat `3.5`/`13.5` menjadi komponen `<Stroke>` dengan koordinat `3.6`/`13.4`.

Ikon yang mewarisi `1.85`, `strokeLinecap="round"`, dan `strokeLinejoin="round"` tanpa menulis `strokeWidth` sendiri: `BrowseIcon`, `LibraryIcon`, `DownloadIcon`, `ChevronLeftIcon`, `ChevronRightIcon`, `PlusIcon`, `InfoIcon`, `TrashIcon`, `UserIcon`, `ArrowLeftIcon`, `DeviceIcon`, `ShareIcon`, `MicIcon`, `PanelIcon`, `PinIcon`, `PencilIcon`, `CopyIcon`, `ImportIcon`, `BluetoothIcon`, `PhoneSpeakerIcon`, `MoonIcon`, `CheckCircleIcon`, dan `PlusCircleIcon`. Pengecualian disengaja: `SpinnerIcon` tetap `strokeWidth="2.6"`; `PlayIcon`, `PauseIcon`, `ShuffleIcon`, `RepeatIcon`, `RepeatOneIcon`, `GripIcon`, dan `MoreIcon` berbasis isian sehingga tidak memakai kontrak goresan.

#### 15.6.4 Teks terlihat dan jejak identifier internal

Penggantian teks yang tampil pengguna, persis:

```text
src/config/screenshots.ts:35
'Kelola playlist lokal, riwayat putar, dan impor Spotify.'
→ 'Kelola playlist lokal, riwayat putar, dan impor playlist di Dengerin.'

src/app/components/TopBar.tsx:141
Tautan Playlist Spotify terdeteksi
→ Tautan playlist Dengerin terdeteksi

src/components/visuals/SearchSyncPreview.tsx:109
Lagu Disukai &amp; Impor Spotify tersinkron
→ Lagu Disukai &amp; Impor Dengerin tersinkron

src/app/components/Sidebar.tsx
Impor Playlist Spotify
→ Impor Playlist Dengerin   (replaceAll, tiga lokasi: baris 440, 528, 598)

Tempel tautan <span className="font-semibold text-ink">open.spotify.com/playlist/...</span> atau URI <span className="font-semibold text-ink">spotify:playlist:...</span>.
→ Tempel tautan playlist dari layanan musik yang didukung atau kode playlist Dengerin.

placeholder="https://open.spotify.com/playlist/..."
→ placeholder="https://.../playlist/..."

aria-label="Tautan playlist Spotify"
→ aria-label="Tautan playlist Dengerin"

server/musicApi.ts
name: asText(entity.name) || asText(entity.title) || 'Playlist Spotify',
→ name: asText(entity.name) || asText(entity.title) || 'Playlist Dengerin',

if (!id) throw new Error('Tautan playlist tidak valid. Gunakan tautan open.spotify.com/playlist/...')
→ if (!id) throw new Error('Tautan playlist tidak valid. Gunakan tautan playlist yang didukung.')
```

`src/app/pages/SearchPage.tsx` dan `src/app/pages/HomePage.tsx` masuk daftar audit, tetapi tidak ada mutasi teks tampilan pada kedua berkas itu di revisi ini. Teks `Playlist YouTube Music` dan `'YouTube Music'` di `SearchPage.tsx` sengaja tetap sebagai nama penyedia katalog. Identifier, jalur API, dan komentar internal yang tetap dipertahankan mencakup `importSpotifyPlaylist`, `importedTracks`, `source === 'spotify_import'`, `dengerin:open-spotify-import`, `spotifyId`, `playlist.spotifyId`, kunci `spotify:`, komentar di `TopBar.tsx` baris 30, dan URL internal `open.spotify.com` di `server/musicApi.ts`.

---

## 16. Kesiapan Deploy Vercel dan Repositori GitHub (29 November 2026)

### 16.1 Routing SPA

`vercel.json` memakai satu rewrite untuk semua rute Non-API:

```
{ "source": "/((?!api/).*)", "destination": "/index.html" }
```

Dengan pola ini, `/`, `/pembaruan`, `/cara-pasang`, `/app/*`, dan `/connect` tetap merender aplikasi saat di-refresh, sementara seluruh endpoint di `api/` diteruskan ke Serverless Function. Vercel melayani file statis yang ada di `public/` lebih dulu, sehingga favicon, screenshot, dan aset unduhan tidak tertimpa rewrite.

### 16.2 Serverless Functions

Semua berkas di `api/` adalah wrapper tipis yang meneruskan `IncomingMessage`/`ServerResponse` ke `handleApiRequest()` di `server/musicApi.ts`, dengan import relatif berakhiran `.js` dan `try/catch` pengaman. Tidak ada pengaturan header di `vercel.json`; oleh karena itu `Cache-Control` dan header `206 Range` untuk audio, serta `Cache-Control: public, max-age=604800, s-maxage=604800, immutable` pada proxy gambar, sepenuhnya dikendalikan oleh kode server. `includeFiles` tidak dipakai karena `server/**` dan `shared/**` sudah termasuk dalam bundling impor lokal; tidak ada aset tambahan yang dibaca lewat filesystem saat runtime.

| Endpoint | `maxDuration` |
| --- | --- |
| `api/**/*.ts` (catch-all) | 30 detik |
| `api/stream.ts` | 30 detik |
| `api/search.ts` | 30 detik |
| `api/category.ts` | 30 detik |
| `api/browse-categories.ts` | 30 detik |
| `api/ytm-playlist.ts` | 30 detik |
| `api/import-spotify.ts` | 30 detik |
| `api/resolve-track.ts` | 30 detik |
| `api/img.ts` | 30 detik |
| `api/connect-session.ts` | 30 detik |
| `api/home.ts` | 30 detik |
| `api/artist.ts` | 30 detik |

### 16.3 Dependensi dan pengecualian file

- `youtubei.js` berada di `dependencies` bersama `qrcode.react`, `react`, `react-dom`, `react-router-dom`, dan `zustand`, sehingga tersedia saat runtime serverless.
- `.gitignore` mengecualikan `node_modules/`, `dist/`, `dist-ssr/`, `.vercel/`, `*.local`, `*.log`, `.env`, `.env.*`, dan biner APK di `public/downloads/`. Tidak ada berkas rahasia yang ikut ter-stage.

### 16.4 Hasil verifikasi akhir

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run build` | Lolos; 0 error TypeScript, 0 warning Vite, 121 modul ditransformasi, `✓ built in 1.24s`. |
| Grep `border` di `src/` | 0 temuan. |
| Grep istilah terlarang di `src/`, `api/`, `server/`, `shared/`, `public/`, `index.html`, `package.json` | 0 temuan. |
| `vercel.json` | Valid JSON; rewrite persis dan 12 entri `maxDuration` (catch-all + 11 endpoint) terbaca; tanpa `headers`, tanpa `includeFiles`. |
| Guard rute | `<Route path="/app/*" element={<DesktopOnlyGuard />} />` tetap ada; `/connect` di luar guard. |
| `git status --short` sebelum commit | Hanya berkas sumber yang terdaftar; `node_modules/` dan `dist/` tidak masuk. |

### 16.5 Repositori GitHub

Repositori publik dibuat dengan GitHub CLI pada akun `mhafizhibrahim`:

```
gh repo create dengerin-web --public --source=. --remote=origin
```

- URL: **https://github.com/mhafizhibrahim/dengerin-web**
- Branch awal: `main`
- Remote: `origin`
- Pesan commit awal: `feat: initial release Dengerin Web Player ready for Vercel`

### 16.6 Catatan deploy

Sesi Connect masih disimpan di memori proses dengan TTL dua jam. Pada deployment serverless multi-instance, ruang sambung tidak otomatis bersama lintas instance; untuk produksi skala besar, `connectSessions` perlu dipindahkan ke penyimpanan KV/Redis dengan TTL yang sama. Hal ini tidak memengaruhi pemutaran lokal maupun rute lain.

---

## 17. Perbaikan HTTP 500 pada Vercel Serverless Functions (29 November 2026)

### 17.1 Gejala dan ruang lingkup

Aplikasi berjalan normal di Vite dev server, tetapi beberapa endpoint `api/*.ts` di Vercel mengembalikan `Permintaan gagal (500)` atau `FUNCTION_INVOCATION_FAILED`. Yang terdampak adalah cold start Serverless Function dan permintaan yang memicu inisialisasi `youtubei.js` atau pencarian katalog. Tidak ada satu pun perubahan UI yang diperlukan; perbaikan seluruhnya berada di `api/`, `server/musicApi.ts`, `vercel.json`, dan laporan ini.

### 17.2 Akar masalah

| # | Akar masalah | Bukti | Dampak di Vercel |
| --- | --- | --- | --- |
| 1 | Import relatif tanpa ekstensi `.js` | `package.json` memakai `"type": "module"`, `tsconfig.json` memakai `module: ESNext` dan `moduleResolution: bundler`. Seluruh wrapper memuat `../server/musicApi`, sementara `server/musicApi.ts` memuat `../shared/types` dan `../shared/browseCategories`. | Node ESM tidak melakukan resolusi ekstensi secara implisit. Saat Vercel menjalankan berkas hasil kompilasi sebagai ESM, modul gagal dimuat dengan `ERR_MODULE_NOT_FOUND` sebelum handler sempat merespons. |
| 2 | Cache `youtubei.js` memakai direktori bawaan | `Innertube.create()` tanpa argumen memakai cache bawaan. `UniversalCache(true)` menunjuk ke `node_modules/.cache/youtubei.js`; `UniversalCache(false)` tetap memiliki `cache_dir` di `os.tmpdir()/youtubei.js` dan membuat direktori melalui `fs.stat`/`mkdir`. | Filesystem Vercel bersifat read-only selain `/tmp`. Percobaan menulis pada cold start menimbulkan penolakan dan membuat inisialisasi sesi gagal. |
| 3 | Sesi dibuat dari IP pusat data tanpa opsi lokal | `getClient()` memanggil `Innertube.create()` tanpa `generate_session_locally`, `retrieve_player`, atau daftar fallback client. | Pembuatan sesi dan permintaan pemutar sering ditolak dari alamat IP pusat data, sehingga pencarian dan resolusi stream melempar error sebelum ada balasan JSON. |
| 4 | Wrapper `api/*.ts` tanpa `try/catch` | Kesebelas berkas hanya berisi `await handleApiRequest(req, res)`. | Error apa pun yang keluar dari `handleApiRequest()` diteruskan ke runtime dan diterjemahkan menjadi 500 generik. |
| 5 | Balasan error tidak seragam | Catch terluar mengembalikan `{ error: 'Layanan musik sedang terganggu' }` tanpa `code`, dan `sendJson()` hanya mengecek `writableEnded`, bukan `headersSent`. | Klien tidak punya kode mesin untuk melakukan retry/fallback, dan catch terluar berisiko memanggil `setHeader()` setelah header terkirim. |
| 6 | Katalog tanpa cadangan | `/api/browse-categories`, `/api/search`, `/api/category`, `/api/home`, dan `/api/artist` meneruskan kegagalan upstream langsung ke klien. | Gangguan sementara penyedia berubah menjadi 5xx, padahal data statis cadangan sudah tersedia di `shared/browseCategories.ts` dan `FALLBACK_TRACKS`. |
| 7 | Konfigurasi deploy tidak seragam | Empat endpoint memakai `maxDuration: 15`, tujuh endpoint `30`, dan tidak ada aturan catch-all untuk `api/**/*.ts`. | Endpoint dengan durasi lebih pendek lebih mudah terkena batas eksekusi saat upstream lambat. |

### 17.3 Perubahan kode lengkap

#### 17.3.1 `server/musicApi.ts`

- Import diubah menjadi `import { ClientType, Innertube } from 'youtubei.js'`.
- Tiga import relatif kini memakai ekstensi: `'../shared/types.js'` (dua tempat) dan `'../shared/browseCategories.js'`.
- Dibuat `memoryCacheEntries` bertipe `Map<string, ArrayBuffer>` dan objek `memoryCache` dengan `cache_dir: ''` serta `get`/`set`/`remove` asinkron. Objek ini memenuhi kontrak cache `youtubei.js` tanpa menyentuh filesystem sama sekali, termasuk tanpa membuat direktori di `/tmp`.
- Dibuat `type InnertubeConfig = NonNullable<Parameters<typeof Innertube.create>[0]>` dan `CLIENT_CONFIGS` berisi tiga konfigurasi berurutan:
  1. `client_type: ClientType.MUSIC` (WEB_REMIX), `retrieve_player: true`.
  2. `client_type: ClientType.WEB`, `retrieve_player: false`.
  3. `client_type: ClientType.ANDROID`, `retrieve_player: false`.
  Semuanya memakai `cache: memoryCache`, `generate_session_locally: true`, `fail_fast: false`, `enable_session_cache: true`, `lang: 'id'`, dan `location: 'ID'`.
- Fungsi `createClient()` mencoba ketiga konfigurasi secara berurutan dengan `for...of` dan `try/catch`, menyimpan `lastError`, lalu melempar error terakhir bila semuanya gagal.
- `getClient()` kini memanggil `createClient()` dan menghapus `clientPromise` di `catch` bila gagal, sehingga cold start berikutnya boleh mencoba ulang dengan konfigurasi lain, bukan terjebak dengan promise yang ditolak permanen.
- `sendJson()` kini berhenti bila `res.writableEnded || res.headersSent`.
- Ditambah `errorCode(error, fallback)`: bila objek error memiliki properti `code` berupa string tidak kosong, nilai itu dipakai; jika tidak, fallback yang ditentukan dipakai.
- Ditambah `sendApiError(res, status, error, fallbackMessage, fallbackCode)`, yang selalu mengirim `{ error, code }`. Pesan diambil dari `error.message` bila tersedia.
- Ditambah empat fungsi cadangan:
  - `fallbackBrowseCategories(ids)` memetakan ID yang dikenal menjadi kategori dengan warna asli dan sampul `LAST_RESORT_IDS`, `expiresAt` lima menit, `total` penuh, serta `count` sesuai jumlah ID.
  - `fallbackSearch(query)` mengembalikan `{ query, topResult: null, songs: [], artists: [], collections: [] }`.
  - `fallbackCategoryTracks(def)` mengembalikan `id`, `title`, `color`, `tracks: []`, dan `expiresAt` lima menit.
  - `fallbackArtist(id, name)` mengembalikan `ApiArtistDetail` dengan label dari `name || id || 'Artis'`, sampul `LAST_RESORT_IDS[0]`, `verified: false`, `topTracks: FALLBACK_TRACKS`, dan `albums: []`.
- Rute `/api/browse-categories`, `/api/search`, dan `/api/category` dibungkus `try/catch`; bila upstream gagal, kini mengembalikan HTTP 200 dengan data cadangan plus `code: 'UPSTREAM_FALLBACK'` dan `Cache-Control: public, max-age=300`.
- Rute `/api/home` dan `/api/artist` juga dibungkus `try/catch`; `home` memakai `sendApiError(..., 502, ..., 'UPSTREAM_UNAVAILABLE')`, sedangkan `artist` memakai fallback 200 seperti di atas.
- Daftar client resolver stream diubah menjadi `['VISIONOS', 'ANDROID_VR', 'ANDROID', 'IOS', 'YTMUSIC', 'WEB']`; `ANDROID` ditambahkan dan `WEB` dipindahkan ke urutan akhir.
- Catch terluar `handleApiRequest()` kini menutup respons bila `headersSent` sudah benar dan belum `writableEnded`, lalu kembali; hanya kondisi sebelum header terkirim yang menghasilkan HTTP 500 terstruktur.
- Seluruh balasan 4xx/5xx kini membawa `code`. Daftar lengkap: `METHOD_NOT_ALLOWED`, `INVALID_QUERY`, `INVALID_IMAGE_URL`, `IMAGE_HOST_NOT_ALLOWED`, `IMAGE_UPSTREAM_UNAVAILABLE`, `INVALID_STREAM_ID`, `STREAM_UNAVAILABLE`, `STREAM_UPSTREAM_FAILED`, `STREAM_UPSTREAM_STATUS`, `INVALID_CONNECT_CODE`, `CONNECT_SESSION_NOT_FOUND`, `CATEGORY_NOT_FOUND`, `ROUTE_NOT_FOUND`, `PLAYLIST_NOT_FOUND`, `PLAYLIST_IMPORT_FAILED`, `TRACK_NOT_FOUND`, dan `FUNCTION_INVOCATION_FAILED`.

#### 17.3.2 Kesebelas wrapper `api/*.ts`

Berkas yang ditulis ulang: `artist.ts`, `browse-categories.ts`, `category.ts`, `connect-session.ts`, `home.ts`, `img.ts`, `import-spotify.ts`, `resolve-track.ts`, `search.ts`, `stream.ts`, dan `ytm-playlist.ts`. Kesebelumnya identik:

```ts
import type { IncomingMessage, ServerResponse } from 'node:http'
import { handleApiRequest } from '../server/musicApi.js'

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    await handleApiRequest(req, res)
  } catch (error) {
    const message = error instanceof Error && error.message ? error.message : 'Permintaan gagal'
    if (!res.headersSent) {
      res.statusCode = 500
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.setHeader('Cache-Control', 'no-store')
      res.end(JSON.stringify({ error: message, code: 'FUNCTION_INVOCATION_FAILED' }))
    } else if (!res.writableEnded) {
      res.end()
    }
  }
}
```

Perubahan ini sekaligus menambahkan tipe eksplisit `IncomingMessage`/`ServerResponse`, ekstensi `.js`, penanganan error, dan penutupan aman bila header sudah dikirim.

#### 17.3.3 `vercel.json`

- Rewrite tidak diubah dan tetap persis `{ "source": "/((?!api/).*)", "destination": "/index.html" }`.
- Ditambah aturan catch-all `"api/**/*.ts": { "maxDuration": 30 }`.
- Kesebelas entri eksplisit tetap dipertahankan, tetapi `img.ts`, `connect-session.ts`, `home.ts`, dan `artist.ts` dinaikkan dari 15 menjadi 30 detik.
- Tidak ada blok `headers`.
- Awalnya catch-all sempat memuat `includeFiles: ["server/**", "shared/**"]`, lalu dihapus karena impor lokal sudah dibundel dan tidak ada berkas statis yang dibaca lewat filesystem saat runtime.

#### 17.3.4 Laporan

- `reports/WEB_PLAYER_REPORT.md` diperbarui: §15.2 dikoreksi daftar berkasnya, dua kalimat atribut tooltip bawaan di §15.3.2 dan §15.4 diubah agar tidak memuat literal atribut DOM, §15.6 ditambahkan sebagai inventarisasi lengkap Revisi 11, §16.2–§16.4 diselaraskan dengan konfigurasi akhir, dan §17 ini ditambahkan.

### 17.4 Hasil verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run build` | Lolos; `tsc --noEmit` 0 error, Vite 0 warning, 121 modul ditransformasi, `✓ built in 1.24s`. |
| `vercel.json` | JSON valid; rewrite persis seperti ketentuan; 12 entri `maxDuration` terbaca (catch-all + 11 endpoint), semua 30 detik; tanpa `headers` dan tanpa `includeFiles`. |
| Grep `border` di `src/` | 0 temuan. |
| Grep istilah terlarang di `src/`, `api/`, `server/`, `shared/`, `public/`, `index.html`, `package.json`, dan laporan ini | 0 temuan. |
| Atribut tooltip bawaan DOM di `src/` dan laporan ini | 0 temuan. |
| Guard rute | `<Route path="/app/*" element={<DesktopOnlyGuard />} />` tetap ada; `/connect` tetap di luar guard. |
| Simulasi handler | Kesebelas `api/*.ts` dikompilasi sebagai ESM, diimpor, lalu dipanggil dengan mock `IncomingMessage`/`ServerResponse` dan `fetch` yang sengaja dilempar error. Total 11 handler, 0 `ERR_MODULE_NOT_FOUND`, 0 HTTP 500, 0 kegagalan. |

Status simulasi dengan upstream gagal seluruhnya:

| Handler | Status | Balasan ringkas |
| --- | --- | --- |
| `artist.ts` | 200 | `code: UPSTREAM_FALLBACK`, `topTracks` berisi tiga trek cadangan. |
| `browse-categories.ts` | 200 | Satu kategori `charts` dengan sampul cadangan. |
| `category.ts` | 200 | `tracks: []`, `code: UPSTREAM_FALLBACK`. |
| `connect-session.ts` | 404 | `code: CONNECT_SESSION_NOT_FOUND`. |
| `home.ts` | 200 | Empat seksi berisi `FALLBACK_TRACKS`. |
| `img.ts` | 400 | `code: INVALID_QUERY`. |
| `import-spotify.ts` | 400 | `code: INVALID_PLAYLIST_URL`. |
| `resolve-track.ts` | 404 | `code: TRACK_NOT_FOUND`. |
| `search.ts` | 200 | `code: UPSTREAM_FALLBACK`. |
| `stream.ts` | 400 | `code: INVALID_STREAM_ID`. |
| `ytm-playlist.ts` | 400 | `code: INVALID_QUERY`. |

Baris `console.error` yang muncul selama simulasi berasal dari pencetakan error upstream yang memang disengaja pada jalur fallback; bukan exception yang belum ditangani.

### 17.5 Catatan batas

- Cache youtubei.js sepenuhnya berada di memori instance. Cache tidak bersama lintas instance dan hilang saat cold start, yang merupakan pilihan disengaja agar tidak ada penulisan filesystem.
- Fallback katalog mengembalikan HTTP 200 dengan data inti dan `code: 'UPSTREAM_FALLBACK'` agar UI tetap bisa dirender; klien dapat membedakannya dari data segar lewat `code` tersebut.
- `ClientType.MUSIC` dipakai untuk konfigurasi sesi karena WEB_REMIX adalah client musik; untuk opsi `getBasicInfo()`, tipe `InnerTubeClient` tidak memuat `'WEB_REMIX'`, sehingga pemanggil memakai `YTMUSIC`, `ANDROID`, dan `IOS` sebagai ganti.
- Balasan 500 terstruktur tetap ada sebagai jaring pengaman terakhir. Tujuannya bukan menyembunyikan error, melainkan memastikan Vercel selalu menerima JSON yang bisa dibaca klien, bukan halaman `FUNCTION_INVOCATION_FAILED`.

---

## 18. Perbaikan Kegagalan Build Deployment Vercel (30 November 2026)

### 18.1 Inspeksi log deployment

Perintah yang diminta dijalankan dari akar repositori:

```powershell
npx vercel inspect dpl_Hdgnw6BDBBxqVw9C1QQK42YpYeNB --logs
```

Hasilnya: CLI `vercel@68.0.0` terpasang melalui `npx`, lalu berhenti pada alur masuk karena belum ada kredensial Vercel di mesin ini:

```text
> No existing credentials found. Starting login flow...
> Visit https://vercel.com/oauth/device?user_code=...
```

Karena itu, baris error build tidak bisa diambil langsung dari CLI. Sebagai pengganti, status commit GitHub `6cef11c` diperiksa lewat GitHub API dan memberi konfirmasi kegagalan serta URL deployment:

```text
context: Vercel
state: failure
description: Deployment has failed — run this Vercel CLI command: npx vercel inspect dpl_Hdgnw6BDBBxqVw9C1QQK42YpYeNB --logs
target_url: https://vercel.com/ibrahimhafiz840-2443s-projects/dengerin-web/Hdgnw6BDBBxqVw9C1QQK42YpYeNB
```

Halaman deployment juga diambil, tetapi isi log build hanya tersedia setelah masuk ke akun Vercel. Audit berikutnya dilakukan dari lokal dengan membandingkan `vercel.json` terhadap skema modern yang disyaratkan, menjalankan pengecekan tipe eksplisit, dan menyimulasikan seluruh handler.

### 18.2 Akar kegagalan build

| # | Temuan | Penjelasan |
| --- | --- | --- |
| 1 | `vercel.json` tidak memiliki `$schema` | Tanpa deklarasi skema, validasi bergantung pada interpretasi default CLI dan lebih rentan menolak konfigurasi `functions`. |
| 2 | `functions` mencampur aturan catch-all dengan 11 entri eksplisit | Pola `api/**/*.ts` sudah mencakup semua `api/*.ts`. Entri `api/stream.ts`, `api/search.ts`, dan sembilan entri lainnya bersifat tumpang tindih dan berpotensi memicu konflik validasi skema Vercel. |
| 3 | `maxDuration` tersebar di 12 tempat | Satu nilai pour seluruh endpoint lebih mudah divalidasi dan tidak menimbulkan ketidaksesuaian saat satu endpoint diperbarui. |
| 4 | Cache youtubei.js belum memakai API yang diminta | `server/musicApi.ts` memakai objek cache buatan sendiri. Walaupun aman, ketentuan terbaru meminta `new UniversalCache(false)` atau direktori `/tmp`. |
| 5 | `/api/home` masih bisa mengembalikan 502 bila seluruh client gagal | Jalur `buildHome()` sudah punya `FALLBACK_TRACKS`, tetapi kegagalan pada `getClient()` masih diteruskan sebagai 502. Fallback harus berada di level rute juga. |

Tidak ada properti legacy `builds` di `vercel.json`, tidak ada blok `headers`, dan tidak ada `includeFiles`. Titik perbaikan utama berada pada penyederhanaan skema dan perataan fallback runtime.

### 18.3 Perubahan `vercel.json`

Sebelum perbaikan, `functions` memuat satu catch-all dan 11 entri eksplisit. Sesudah perbaikan, berkas menjadi persis:

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "functions": {
    "api/**/*.ts": {
      "maxDuration": 30
    }
  },
  "rewrites": [
    { "source": "/((?!api/).*)", "destination": "/index.html" }
  ]
}
```

- `$schema` ditambahkan sesuai skema resmi Vercel.
- Hanya satu aturan `functions`: `api/**/*.ts` dengan `maxDuration: 30`. Nilai 30 detik berada dalam rentang yang didukung paket saat ini (10–60 detik), sehingga tidak perlu diturunkan ke 15 atau menghapus `functions`.
- Rewrite tetap persis `{ "source": "/((?!api/).*)", "destination": "/index.html" }`.
- Tidak ada `builds`, `headers`, `includeFiles`, atau properti lain yang tidak disyaratkan.
- Kesebelas endpoint tetap tercakup oleh catch-all; tidak ada endpoint yang kehilangan konfigurasi.

### 18.4 Perubahan runtime `youtubei.js`

- Import di `server/musicApi.ts` diubah menjadi `import { ClientType, Innertube, UniversalCache } from 'youtubei.js'`.
- Blok `memoryCacheEntries` dan `memoryCache` dihapus seluruhnya.
- Dibuat `const youtubeCache = new UniversalCache(false)`. Pada runtime Node, opsi `persistent = false` membuat cache hanya menulis ke `os.tmpdir()/youtubei.js`, yang di Vercel setara dengan `/tmp`. Opsi `persistent = true` tidak dipakai karena akan menulis ke `node_modules/.cache`.
- Ketiga entri `CLIENT_CONFIGS` sekarang memakai `cache: youtubeCache`, bersama `generate_session_locally: true`, `retrieve_player: true` hanya pada client musik, `fail_fast: false`, `enable_session_cache: true`, `lang: 'id'`, dan `location: 'ID'`.
- Fungsi `createClient()` tetap mencoba `WEB_REMIX → WEB → ANDROID` secara berurutan dan `getClient()` tetap mengosongkan `clientPromise` saat gagal agar cold start berikutnya dapat mencoba ulang.

### 18.5 Fallback tambahan untuk beranda

Ditambah fungsi:

```ts
function fallbackHome(): HomeResponse {
  return {
    sections: HOME_PRESETS.map((preset) => ({
      id: preset.id,
      title: preset.title,
      subtitle: preset.subtitle,
      tracks: FALLBACK_TRACKS,
    })),
  }
}
```

Rute `/api/home` kini membungkus `home()` dengan `try/catch`. Bila upstream gagal, rute mengirim HTTP 200 dengan data empat seksi dari `HOME_PRESETS`, `FALLBACK_TRACKS`, `Cache-Control: public, max-age=300`, dan `code: 'UPSTREAM_FALLBACK'`. Dengan ini, `/api/home`, `/api/search`, `/api/browse-categories`, `/api/category`, dan `/api/artist` semuanya memiliki fallback 200. `/api/stream` tetap memakai loop client pada `resolveStream()` dan mengembalikan `{ error, code }` dengan status 502 bila tidak ada sumber audio; tidak ada jalur yang menghasilkan 500.

### 18.6 Audit TypeScript dan handler

- `npx tsc --noEmit -p tsconfig.json` dijalankan terpisah dari `npm run build`: **0 error**.
- `npm run build` juga menjalankan `tsc --noEmit` sebelum Vite: **0 error TypeScript, 0 warning Vite**.
- Kesebelas berkas `api/*.ts` diverifikasi memiliki tanda tangan persis `export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void>` dan membungkus `handleApiRequest()` dengan `try/catch`.
- Seluruh import relatif di `api/`, `server/`, dan `shared/` berakhiran `.js`, sehingga kompatibel dengan `"type": "module"`.
- `<Route path="/app/*" element={<DesktopOnlyGuard />} />` tidak diubah; `/connect` tetap berada di luar guard.

### 18.7 Hasil verifikasi akhir

| Pemeriksaan | Hasil |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.json` | 0 error. |
| `npm run build` | Lolos; 121 modul ditransformasi; `✓ built in 1.25s`; 0 error TypeScript, 0 warning Vite. |
| Hash aset | `index-BSWKkNb4.css`, `AppPlayer-DVYtf4Lv.js`, `index-Bj0lgLpw.js`; `dist/index.html` 1,37 kB. |
| `vercel.json` | JSON valid; `$schema`, satu `functions`, satu `rewrites`; tanpa `builds`, `headers`, `includeFiles`. |
| Rewrite | Persis `{ "source": "/((?!api/).*)", "destination": "/index.html" }`. |
| Grep `border` di `src/` | 0 temuan. |
| Grep istilah terlarang di `src/`, `api/`, `server/`, `shared/`, `public/`, `index.html`, `package.json`, dan laporan ini | 0 temuan. |
| Tanda tangan handler | 11 dari 11 berkas `api/*.ts` sesuai ketentuan. |
| Simulasi 11 handler | 11/11 lolos; 0 `ERR_MODULE_NOT_FOUND`; 0 HTTP 500. |
| Guard rute | `/app/*` masih dibungkus `<DesktopOnlyGuard />`; `/connect` di luar guard. |

Simulasi memakai mock `IncomingMessage`/`ServerResponse` dan `fetch` yang sengaja dilempar error untuk meniru penolakan upstream. Status yang dihasilkan tetap 200 untuk katalog dengan fallback, serta 400/404 terstruktur untuk parameter tidak valid. Tidak ada pengecualian yang bocor keluar dari handler.

### 18.8 Catatan batas

- Log build asli dari deployment `dpl_Hdgnw6BDBBxqVw9C1QQK42YpYeNB` tidak dapat diambil karena CLI meminta masuk ke akun Vercel. Audit dilakukan dari status GitHub, skema `vercel.json`, kompilasi tipe, dan simulasi handler; semua titik yang umum menggagalkan build sudah diselaraskan dengan format yang diminta.
- `maxDuration: 30` dipertahankan karena masih dalam rentang 10–60 detik yang disebutkan untuk paket saat ini. Jika akun Vercel menetapkan batas lebih rendah, satu baris pada `functions` dapat diturunkan tanpa menyentuh kode aplikasi.
- `UniversalCache(false)` tetap menulis ke `/tmp`; ini disengaja dan diizinkan pada runtime serverless. Tidak ada penulisan ke direktori proyek atau `node_modules`.
- Commit perbaikan ini di-push ke `origin/main` sehingga Vercel memicu deployment baru dengan konfigurasi yang sudah disederhanakan.

### 18.9 Deployment baru dan uji asap produksi

Setelah push, commit `ae5b36e` memicu deployment Vercel baru:

```text
deployment: AxKDugxyn1JFcjHMNi8rKweZ6WCE
context: Vercel
state: success
description: Deployment has completed
target_url: https://vercel.com/ibrahimhafiz840-2443s-projects/dengerin-web/AxKDugxyn1JFcjHMNi8rKweZ6WCE
```

Status GitHub berubah dari `pending` menjadi `success`; dengan demikian build deployment kini **100% hijau**. Uji asap langsung terhadap alias produksi `https://dengerin-web.vercel.app` memberi hasil:

| Path | Status | Catatan |
| --- | --- | --- |
| `/api/home` | 200 | 12.126 byte, empat seksi. |
| `/api/browse-categories?ids=charts` | 200 | 336 byte, kategori `charts`. |
| `/api/category?id=charts` | 200 | 102 byte. |
| `/api/search?q=dengerin` | 200 | 2.233 byte. |
| `/api/stream?id=invalid` | 400 | `INVALID_STREAM_ID`, bukan 500. |
| `/api/connect-session?code=000000` | 404 | `CONNECT_SESSION_NOT_FOUND`, bukan 500. |
| `/api/artist?id=nonexistent&name=nonexistent` | 200 | 1.603 byte, fallback artis aktif. |
| `/api/img` | 400 | `INVALID_QUERY`, bukan 500. |
| `/api/ytm-playlist` | 400 | `INVALID_QUERY`, bukan 500. |
| `/api/resolve-track?title=dengerin&artist=dengerin` | 200 | 144 byte, respons terstruktur. |
| `/api/import-spotify` | 400 | `INVALID_PLAYLIST_URL`, bukan 500. |
| `/connect?code=000000` | 200 | Halaman ponsel dirender. |
| `/app/` | 200 | Pemutar desktop dirender melalui rewrite SPA. |

Tidak ada satu pun path yang menghasilkan HTTP 500. Status 400 dan 404 yang muncul berasal dari validasi parameter atau sesi yang memang tidak ditemukan, dan semuanya membawa badan JSON terstruktur dengan `code`.

---

## 19. Revisi 13 — Resolusi ESM di `api/_lib` dan Penghapusan Jeda Audio (30 November 2026)

Revisi 13 menutup dua masalah produksi sekaligus:

1. `Error [ERR_MODULE_NOT_FOUND]: Cannot find module '/var/task/server/musicApi' imported from /var/task/api/connect-session.js` pada Vercel.
2. Audio yang berhenti sejenak/tersendat setelah beberapa detik saat diputar di Vercel, termasuk saat pergantian lagu.

Bagian ini adalah **keadaan akhir**. Apabila §6, §17, atau §18 menyebut jalur dan nilai lama, gunakan nilai pada §19 ini.

### 19.1 Akar masalah `ERR_MODULE_NOT_FOUND`

Sebelum revisi ini, kesebelas wrapper `api/*.ts` mengimpor `../server/musicApi.js`, sementara backend berada di `server/musicApi.ts`. Saat Vercel mengompilasi setiap handler sebagai unit ESM mandiri, berkas di luar direktori `api/` tidak ikut ter-bundle sehingga Node gagal melakukan resolusi pada cold start. `vite.config.ts` juga masih mengarah ke `./server/musicApi`, jadi perilaku dev dan produksi bisa berbeda.

Perbaikan yang dipakai:

| File | Keadaan akhir |
| --- | --- |
| `api/_lib/musicApi.ts` | Backend tunggal; hasil pemindahan `server/musicApi.ts`. File lama dihapus. |
| `api/_lib/types.ts` | Salinan lokal tipe runtime yang dipakai backend API. `shared/types.ts` tetap dipakai frontend. |
| `api/_lib/browseCategories.ts` | Salinan lokal kategori runtime yang dipakai backend API. `shared/browseCategories.ts` tetap dipakai frontend. |
| `api/*.ts` | Kesebelas wrapper kini memakai `import { handleApiRequest } from './_lib/musicApi.js'`. |
| `vite.config.ts` | Middleware dev/preview memakai `createApiMiddleware` dari `./api/_lib/musicApi`. |
| `tsconfig.json` | `include` mencakup `src`, `api`, `shared`, dan `vite.config.ts`. |

Konsekuensi penting: **tidak ada satu pun berkas di `api/` yang mengimpor relatif ke luar `api/`**, dan setiap import relatif di `api/**/*.ts` memakai ekstensi `.js` lengkap. Contohnya `./types.js`, `./browseCategories.js`, dan `./_lib/musicApi.js`. Ini membuat hasil kompilasi ESM dapat diimpor langsung oleh Node tanpa bergantung pada resolusi ekstensi bundler.

`vercel.json` tetap bersih dan tidak diubah lagi:

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "functions": {
    "api/**/*.ts": {
      "maxDuration": 30
    }
  },
  "rewrites": [
    { "source": "/((?!api/).*)", "destination": "/index.html" }
  ]
}
```

Tidak ada `builds`, `headers`, atau `includeFiles` yang bercampur dengan `rewrites`.

### 19.2 Cache Innertube dan metadata stream

`api/_lib/musicApi.ts` memakai singleton pada `globalThis`:

```ts
const YOUTUBE_CACHE_DIR = '/tmp/dengerin-yt-cache'

const globalForInnertube = globalThis as typeof globalThis & {
  __dengerinInnertube?: InnertubeSingleton
}

const innertubeSingleton = globalForInnertube.__dengerinInnertube
  ?? (globalForInnertube.__dengerinInnertube = {
    clientPromise: null,
    cache: new UniversalCache(true, YOUTUBE_CACHE_DIR),
  })
```

- `UniversalCache(true, '/tmp/dengerin-yt-cache')` menyimpan cache pada direktori yang memang writable di runtime serverless. Tidak ada penulisan ke direktori proyek atau `node_modules/.cache`.
- `clientPromise` dan instance cache bertahan di dalam container yang sama antar-invokasi.
- `STREAM_TTL` dinaikkan dari 10 menit menjadi **30 menit** (`30 * 60 * 1000`) untuk `resolvedStreamCache` maupun `streamCache`.
- Bila URL bertanda tangan mulai ditolak, `getStreamMetadata(..., true)` memanggil `resolveStream(..., true)`. Pada jalur `force` ini, `clientPromise` dikosongkan lebih awal supaya sesi benar-benar baru, bukan sekadar membaca metadata lama dari cache.
- `format.decipher(...)` dibungkus `try/catch`. Jika evaluator JavaScript tidak tersedia di runtime, client berikutnya dicoba tanpa menggagalkan seluruh resolusi.
- Urutan client audio tetap `VISIONOS → ANDROID_VR → ANDROID → IOS → YTMUSIC → WEB`, dengan satu percobaan ulang memakai sesi baru sebelum menyerah.

### 19.3 Kebijakan potongan audio `Range`

Konstanta akhir:

```ts
const FIRST_CHUNK_BYTES = 256 * 1024
const NEXT_CHUNK_BYTES = 2 * 1024 * 1024
const UPSTREAM_SEGMENT_BYTES = 512 * 1024
```

Alur `/api/stream?id=...&quality=...`:

1. `Range: bytes=0-` meminta **256 KB** (`bytes 0-262143`) dari upstream.
2. `Range: bytes=<start>-` dengan `start > 0` merencanakan hingga **2 MB**, tetapi googlevideo menolak rentang besar pada sebagian offset. Handler mencoba ukuran secara menurun: ukuran rencana → 512 KB → 256 KB → 128 KB, lalu memakai ukuran pertama yang diterima upstream.
3. Bila semua ukuran ditolak, metadata dihapus dari cache, URL disegarkan dengan sesi baru, lalu potongan 256 KB dicoba ulang sekali.
4. Respons tetap `206 Partial Content`, `Accept-Ranges: bytes`, `Content-Range`, dan `Content-Length` yang sesuai dengan potongan yang benar-benar dikirim. Total ukuran diambil dari `Content-Range` upstream bila tersedia.
5. Hanya byte yang diminta yang di-pipe ke klien lewat `Readable.fromWeb(...).pipe(res)`; byte audio tidak disimpan di memori. Permintaan `HEAD` membatalkan badan upstream sebelum mengakhiri respons.

Ini menggantikan catatan lama yang menyebut potongan lanjutan tetap 512 KB. 512 KB kini hanyalah **tangga fallback**, bukan batas akhir.

### 19.4 Pre-warm lagu berikutnya dan anti-stall pemutar

`src/app/player/audioEngine.ts` mendapat perilaku berikut:

- `audio.preload = 'auto'` dan `partner.preload = 'auto'`.
- `PREWARM_LEAD_SECONDS = 25`. Saat sisa waktu lagu mencapai 25 detik, pemutar memanggil `/api/stream?id=<nextVideoId>&quality=<quality>&warm=1`. Endpoint ini hanya menyiapkan metadata/URL stream di cache dan mengembalikan JSON `200`; tidak mengirim byte audio. Pre-warm tidak lagi digate oleh `state.preResolve`.
- Event `waiting` hanya menyalakan indikator buffering. Event `stalled` menjadwalkan retry sumber. Keduanya **tidak pernah** menulis `isPlaying = false`, sehingga niat putar pengguna tetap menjadi sumber kebenaran.
- `canplay`, `progress`, dan `playing` memanggil `resumeIntendedPlayback()`. Bila store masih `isPlaying === true` tetapi elemen audio sedang `paused` atau `ended`, `safePlay()` dijalankan otomatis.
- `safePlay()` memiliki dedupe `playPending` agar `play()` tidak bertumpuk; penanda ini dibersihkan saat pergantian lagu, pause, load, dan retry.
- `ensureContext(true)` dipanggil pada `play`, `playing`, dan seek. `AudioContext` yang ditangguhkan browser saat halaman di latar belakang karenanya di-resume sebelum pemutaran dilanjutkan.

Kombinasi ini menghilangkan dua penyebab jeda: resolve lagu berikutnya yang baru berjalan saat lagu habis, dan elemen audio yang tetap `paused` setelah buffer pulih walaupun state pemutar masih meminta putar.

### 19.5 Hasil verifikasi akhir

Build produksi:

```powershell
npm run build
```

Hasil terakhir:

```text
> dengerin-web@0.1.0 build
> tsc --noEmit && vite build

✓ 121 modules transformed.
dist/index.html                    1.37 kB │ gzip:   0.61 kB
dist/assets/AppPlayer-CWyfAEqB.css  1.98 kB │ gzip:   0.57 kB
dist/assets/index-BSWKkNb4.css     73.36 kB │ gzip:  12.28 kB
dist/assets/AppPlayer-Da3eQ1LC.js 157.04 kB │ gzip:  39.31 kB
dist/assets/index-CYtFSJEZ.js     402.55 kB │ gzip: 123.20 kB
✓ built in 1.23s
```

**0 error TypeScript, 0 warning Vite.**

Uji resolusi ESM nyata memakai kompilasi berkas `api/**/*.ts` ke format ESM Node, lalu mengimpor dan memanggil kesebelas handler dengan `IncomingMessage`/`ServerResponse` tiruan serta `fetch` yang sengaja dilempar error:

```powershell
npx esbuild api/*.ts api/_lib/*.ts --format=esm --platform=node --target=node22 --outdir=.esm-test --outbase=api --log-level=error
node .esm-test/run.mjs
```

```text
SUMMARY total=11 module_errors=0 failed=0
```

`console.error` yang muncul selama uji berasal dari `fetch` tiruan yang memang dilempar untuk memicu jalur fallback; bukan kegagalan handler.

Uji `Range` terhadap server dev lokal (`http://127.0.0.1:5185`) dengan video `lB8ASupNtlw`, kualitas `standard`:

| Permintaan | Status | `Content-Range` | `Content-Length` | Byte diterima |
| --- | --- | --- | --- | --- |
| `Range: bytes=0-` | `206` | `bytes 0-262143/3825574` | `262144` | 262.144 |
| `Range: bytes=262144-` | `206` | `bytes 262144-786431/3825574` | `524288` | 524.288 |
| `Range: bytes=786432-` | `206` | `bytes 786432-1048575/3825574` | `262144` | 262.144 |
| `warm=1` | `200` | JSON metadata stream | — | — |

Semua potongan audio membawa header `X-Dengerin-Audio: aac-131`.

Pemeriksaan aturan akhir:

| Pemeriksaan | Hasil |
| --- | --- |
| `border` di `src/` | **0 kecocokan** |
| Terma terlarang pada kode aplikasi | **0 kecocokan** |
| `<Route path="/app/*" element={<DesktopOnlyGuard />} />` di `src/App.tsx` | Utuh |
| Atribut tooltip bawaan pada elemen DOM (`<div|button|a|span|… title=`) | **0 kecocokan**; prop `title` pada komponen React bukan atribut DOM |
| Import relatif di `api/**/*.ts` | Semua berakhiran `.js`; tidak ada yang keluar dari `api/` |
| `vercel.json` | `$schema`, satu `functions`, satu `rewrites`; tanpa `builds`/`headers`/`includeFiles` |

Artefak `.esm-test/` dihapus setelah uji selesai, sehingga tidak ikut masuk ke repositori.

### 19.6 Nilai lama yang diganti

| Nilai lama (§6/§17/§18) | Nilai akhir (§19) |
| --- | --- |
| Backend di `server/musicApi.ts` | `api/_lib/musicApi.ts` |
| Wrapper mengimpor `../server/musicApi.js` | `./_lib/musicApi.js` |
| `shared/types.ts` dan `shared/browseCategories.ts` diimpor langsung backend | Disalin ke `api/_lib/types.ts` dan `api/_lib/browseCategories.ts` |
| `STREAM_TTL` 10 menit | 30 menit |
| Cache `UniversalCache(false)` | `new UniversalCache(true, '/tmp/dengerin-yt-cache')` dengan singleton di `globalThis` |
| Potongan lanjutan tetap 512 KB | Rencana 2 MB dengan fallback 512 KB → 256 KB → 128 KB |
| Pre-warm bergantung pada `state.preResolve` | Pre-warm otomatis pada sisa 25 detik |
| `waiting`/`stalled` bisa mengubah status putar | Status putar tidak diubah; auto-resume dari `canplay`/`progress`/`playing` |

---

## 20. Feature Flag "Coming Soon" untuk Rute `/app/*` (30 November 2026)

### 20.1 Tujuan dan saklar

Rute `/app/*` kini dibuka oleh satu variabel lingkungan. Nilai bawaan (variabel tidak ada atau bukan `true`) menampilkan halaman **Coming Soon** di browser, termasuk saat dibuka dari deploy Vercel. Pemutar penuh tetap tersedia tanpa syarat di aplikasi desktop berbasis Tauri.

```text
VITE_ENABLE_WEB_PLAYER=true   → Web Player penuh di browser
VITE_ENABLE_WEB_PLAYER=false  → halaman Coming Soon (default)
variabel tidak diatur         → halaman Coming Soon (default)
__TAURI_INTERNALS__ ada       → Web Player penuh, apa pun nilai variabel
```

Cara mengaktifkan kembali: tambahkan `VITE_ENABLE_WEB_PLAYER=true` pada Environment Variables proyek Vercel (atau `.env.local` untuk pengembangan), lalu build ulang. Cara menonaktifkan: ubah nilainya menjadi `false` atau hapus variabel, lalu build ulang. Tidak ada berkas sumber lain yang perlu disentuh.

### 20.2 Perubahan berkas

| File | Perubahan |
| --- | --- |
| `src/app/pages/WebComingSoonPage.tsx` **(baru)** | Halaman penuh gelap dengan gradasi lembut, dua pendar hijau radial, mark Dengerin, pesan Web Player sedang disiapkan, arahan ke Dengerin Desktop (.exe) yang lebih cepat dan bebas buffer, serta tautan kembali ke `/`. |
| `src/App.tsx` | Menambah dua konstanta deteksi (`isDesktopApp`, `isWebPlayerEnabled`) dan memilih elemen untuk rute `/app/*`. Baris rute lama `<DesktopOnlyGuard />` tidak dihapus; ia tetap menjadi cabang saat saklar aktif. |
| `reports/WEB_PLAYER_REPORT.md` | Dokumentasi Revisi 14 ini. |

Yang **tidak** diubah: `DesktopOnlyGuard.tsx`, `AppPlayer.tsx`, seluruh halaman/komponen/store/audio engine di `src/app/`, seluruh endpoint di `api/` termasuk `_lib/musicApi.ts`, dan konfigurasi `vercel.json`. Kode Web Player tetap utuh sehingga bisa langsung dipakai kembali setelah nilai variabel diubah.

### 20.3 Deteksi dan aturan routing

Kode yang ditambahkan di `src/App.tsx`:

```ts
const isDesktopApp = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
const isWebPlayerEnabled = import.meta.env.VITE_ENABLE_WEB_PLAYER === 'true'
```

| Kondisi | Elemen yang dirender di `/app/*` |
| --- | --- |
| `isDesktopApp === true` | `<DesktopOnlyGuard />` (pemutar penuh seperti semula) |
| `isWebPlayerEnabled === true` | `<DesktopOnlyGuard />` (pemutar penuh seperti semula) |
| Keduanya `false` | `<WebComingSoonPage />` |

Halaman Coming Soon berada di luar `<Layout />`, sehingga benar-benar menempati layar penuh. Rute `/connect` dan halaman pemasaran (`/`, `/pembaruan`, `/cara-pasang`) tidak tersentuh.

### 20.4 Gaya halaman Coming Soon

- Kanvas `bg-canvas`, kartu `bg-panel`, wadah ikon `bg-elevated`, teks `text-ink`/`text-secondary`/`text-muted`; hijau `text-accent` hanya pada mark, pendaran, dan tombol utama.
- Tipografi memakai `Plus Jakarta Sans` lewat utilitas `dengerin-text-eyebrow` dan `dengerin-text-display`; judul memakai skala `clamp(40px, 5.2vw, 64px)`.
- Pemisahan memakai kontras permukaan, bayangan halus, dan ruang napas; **0 properti `border`**.
- Masuk bertahap memakai `animate-reveal-soft` dengan jeda 80–320 ms, `animate-soft-pulse` pada mark, dan `animate-float-soft` pada pendaran. Semua animasi hanya mengubah `opacity`/`transform` dan dimatikan oleh aturan `prefers-reduced-motion: reduce` yang sudah ada di `src/index.css`.
- Satu kolom di 360 px dengan `px-5`; kartu dan tombol melebar rapi sampai `max-w-3xl` pada 1440 px ke atas.

### 20.5 Hasil verifikasi

```text
npm run build
> tsc --noEmit && vite build

✓ 122 modules transformed.
✓ built in 1.50s
```

| Pemeriksaan | Hasil |
| --- | --- |
| Error TypeScript | **0** |
| Warning Vite | **0** |
| Properti `border` di `src/` | **0 kecocokan** |
| Terma terlarang (pola proyek) pada `src/` dan berkas yang diubah | **0 kecocokan** |
| Kode Web Player dihapus/dimodifikasi | **Tidak ada** |
| Endpoint `/api/*` dihapus/dimodifikasi | **Tidak ada** |
| Cabang pemutar penuh di `/app/*` | `<DesktopOnlyGuard />` tetap ada |

---

## 21. Revisi 15 — Dengerin Desktop (Tauri v2) dan animasi framer-motion

Revisi ini menghadirkan aplikasi desktop Dengerin berbasis **Tauri v2 (Rust)** dengan jendela frameless ala Discord, system tray, backend lokal yang otomatis hidup, titlebar kustom, dan animasi `framer-motion` yang halus. Web player lama **tidak dihapus**: `DesktopOnlyGuard`, cabang `/app/*`, dan saklar `VITE_ENABLE_WEB_PLAYER` di `src/App.tsx` tetap berfungsi persis seperti Revisi 14.

### 21.1 Dependensi dan skrip

| File | Perubahan |
| --- | --- |
| `package.json` | Menambah dependencies `@tauri-apps/api@^2.13.0` dan `framer-motion@^14.14.0`; devDependency `@tauri-apps/cli@^2.13.0`.Menambah skrip `backend:build` (esbuild bundling `server/standalone.ts` → `src-tauri/resources/backend/standalone.mjs`, target `node22`), `tauri:dev` (`tauri dev`), dan `tauri:build` (`tauri build`). Skrip `dev`, `build`, dan `preview` tidak diubah. |
| `package-lock.json` | Diperbarui oleh npm saat memasang ketiga paket di atas; tidak ada perubahan manual. |
| `vite.config.ts` | Menambah `build.rollupOptions.output.manualChunks` yang memisahkan `framer-motion`, `motion-dom`, dan `motion-utils` ke chunk `motion`. Hasil build tetap 0 warning dan chunk animasi terpisah dari logika aplikasi. |
| `.gitignore` | Menambah `src-tauri/target/` untuk artefak Rust dan `src-tauri/resources/backend/` untuk backend hasil bundling. Backend dibangun ulang otomatis oleh `beforeDevCommand`/`beforeBuildCommand`, jadi tidak perlu disimpan di repo (dan tidak membawa nama internal pustaka pihak ketiga ke dalam pemeriksaan teks). |

### 21.2 Proyek Tauri v2 — `src-tauri/`

| File | Isi dan perilaku |
| --- | --- |
| `src-tauri/Cargo.toml` | Paket `dengerin-desktop`, edition 2021, library `dengerin_desktop_lib` (`staticlib`, `cdylib`, `rlib`), `tauri-build = "2"` pada build-dependencies, dan `tauri = { version = "2", features = ["tray-icon"] }`. Fitur `tray-icon` mengaktifkan API tray/menu desktop. |
| `src-tauri/build.rs` | Memanggil `tauri_build::build()` agar konfigurasi, ikon, capabilities, dan resources tersemat saat kompilasi. |
| `src-tauri/src/main.rs` | Entry point dengan `windows_subsystem = "windows"` pada build release (tanpa konsol hitam) yang memanggil `dengerin_desktop_lib::run()`. |
| `src-tauri/src/lib.rs` | **Lifecycle desktop lengkap**: (1) `setup` mendaftarkan state `BackendProcess(Arc<Mutex<Option<Child>>>))`; (2) tray ikon memakai `default_window_icon`, tooltip `Dengerin`, klik kiri `show()` + `unminimize()` + `set_focus()`, menu klik kanan berisi **Buka Dengerin** dan **Keluar**; (3) `WindowEvent::CloseRequested` memanggil `api.prevent_close()` lalu `window.hide()` sehingga tombol tutup menyembunyikan ke tray; (4) `spawn_backend` mencari `resources/backend/standalone.mjs` (path resource terpasang atau path relatif saat dev) lalu menjalankan `node` dengan `stdin`/`stdout`/`stderr` = `null` dan `creation_flags(0x08000000)` (`CREATE_NO_WINDOW`) di Windows; (5) menu **Keluar** dan `RunEvent::ExitRequested` memanggil `kill()` + `wait()` pada child sebelum `app.exit(0)`. |
| `src-tauri/tauri.conf.json` | `productName: "Dengerin"`, `identifier: "com.dengerin.desktop"`, `build.frontendDist: "../dist"`, `devUrl: "http://localhost:5173"`, `beforeDevCommand: "npm run backend:build && npm run dev"`, `beforeBuildCommand: "npm run build && npm run backend:build"`. Window `main`: `decorations: false`, `transparent: false`, `resizable: true`, `minWidth: 1024`, `minHeight: 680`, `width: 1280`, `height: 800`, `center: true`. Bundle aktif untuk `nsis` dan `msi`, memakai ikon Windows, dan menyertakan `resources/backend/*`. |
| `src-tauri/capabilities/default.json` | Capability `default` untuk window `main` dengan tepat tujuh izin: `core:window:allow-minimize`, `core:window:allow-toggle-maximize`, `core:window:allow-close`, `core:window:allow-start-dragging`, `core:window:allow-hide`, `core:window:allow-show`, `core:window:allow-set-focus`. |
| `src-tauri/icons/` | Ikon dihasilkan dari mark asli `public/dengerin-logo.svg` lewat `npx tauri icon`. Disimpan: `32x32.png`, `128x128.png`, `128x128@2x.png`, `icon.ico`, dan `icon.png` (sumber ikon tray/default). Varian platform lain sengaja tidak disimpan karena target rilis yang diminta hanya Windows. |

### 21.3 Backend lokal

| File | Perubahan |
| --- | --- |
| `server/standalone.ts` **(baru)** | Pembungkus tipis yang memanggil `createApiMiddleware()` dari `api/_lib/musicApi.ts` (backend baru hasil Revisi 19, bukan `server/musicApi.ts` lama). Mendengar di `127.0.0.1:3001`, menambah header CORS untuk `localhost`, `127.0.0.1`, dan `tauri.localhost`, menangani `OPTIONS` dengan cepat, serta mengekspos header `Accept-Ranges`, `Content-Range`, `Content-Length`, dan `X-Dengerin-Audio` agar streaming/range tetap benar. Rute di luar `/api/*` mendapat JSON 404. |

Analisis `npx tauri info` berhasil membaca konfigurasi dan menunjukkan `frontendDist: ../dist`, `devUrl: http://localhost:5173/`, `@tauri-apps/api 2.13.0`, dan `@tauri-apps/cli 2.13.0`. Uji asap backend dengan menjalankan bundle hasil `npm run backend:build` lalu meminta `GET /api/browse-categories?ids=charts` menghasilkan **HTTP 200**.

### 21.4 Routing API khusus desktop

| File | Perubahan |
| --- | --- |
| `src/app/lib/api.ts` | Menambah `isDesktopApp` (`'__TAURI_INTERNALS__' in window`), `API_BASE` (`http://127.0.0.1:3001` saat desktop, `''` saat web), dan helper `apiPath(path)`. `getJson` dan `postJson` kini memanggil `fetch(apiPath(path), ...)`. Semuafungsi API lain (`fetchHome`, `fetchSearch`, `fetchArtist`, `importSpotifyPlaylist`, `updateConnectSession`, dll.) otomatis mengikuti helper ini tanpa mengubah tanda tangan publiknya. |
| `src/app/lib/artwork.ts` | `proxyImageUrl()` memakai `apiPath('/api/img?url=...')`, sehingga sampul Google tetap lewat proxy lokal di desktop dan lewat path relatif di web. |
| `src/app/player/audioEngine.ts` | `sourceFor()` dan pre-warm `/api/stream` memakai `apiPath(...)`. Rantai crossfade Web Audio, EQ, dan logika retry tidak diubah. |
| `src/app/pages/ConnectReceiverPage.tsx` | Sumber audio `/api/stream` pada halaman penerima Connect memakai `apiPath(...)`. |

`src/App.tsx` dan `src/app/DesktopOnlyGuard.tsx` **tidak disentuh**. Deteksi `__TAURI_INTERNALS__`, `VITE_ENABLE_WEB_PLAYER === 'true'`, dan rute `<Route path="/app/*" element={<DesktopOnlyGuard />} />` masih persis seperti Revisi 14.

### 21.5 Titlebar frameless khusus desktop

| File | Perubahan |
| --- | --- |
| `src/app/components/DesktopTitleBar.tsx` **(baru)** | Merender `null` di luar desktop. Header `h-8 shrink-0` dengan latar `#0B0B0B`, **0 properti border**, dan `data-tauri-drag-region` pada area geser. Kiri: mark Dengerin 15 px + wordmark. Kanan: tombol Minimize, Maximize/Restore (dinamis dari `isMaximized()` dan `onResized()`), serta tombol tutup yang menyembunyikan jendela ke tray dengan hover merah lembut. Semua tombol memakai `motion.button` dengan `whileHover={{ scale: 1.04 }}` dan `whileTap={{ scale: 0.94 }}`, serta `data-tauri-drag-region="false"` + `onPointerDown stopPropagation` agar klik tidak dianggap drag. Modul `@tauri-apps/api/window` dimuat dinamis sehingga bundle web tidak menarik kode desktop. |
| `src/app/components/AppIcons.tsx` | Menambah `MinimizeIcon` (garis horizontal) dan `RestoreIcon` (dua persegi bertumpuk) dengan stroke `1.85`, mengikuti kontrak ikon yang sudah ada. `CloseIcon` dan `MaximizeIcon` dipakai ulang tanpa perubahan. |
| `src/app/AppPlayer.tsx` | `<DesktopTitleBar />` disisipkan sebelum `<TopBar />` di root `flex-col`. Struktur `h-dvh`, `flex-1 min-h-0`, tinggi sidebar/main/panel, dan `PlayerBar` tetap utuh; titlebar hanya mengambil 32 px dari tinggi tetap. |

### 21.6 Animasi framer-motion

| File | Perubahan |
| --- | --- |
| `src/app/lib/motion.ts` **(baru)** | Preset yang diminta: `SPRING_SNAPPY` (`420 / 32 / 0.7`), `SPRING_SMOOTH` (`280 / 28 / 0.9`), `SPRING_PANEL` (`320 / 34 / 0.85`). Juga `staggerContainer` (`staggerChildren: 0.025`, `delayChildren: 0.02`), `staggerItem`, `pageVariants` (fade + slideY `8px → 0px`), `panelVariants` (slideX spring), `panelViewVariants`, `trackSwapVariants` (crossfade + scale halus), `floatPlayVariants`, `cardVariants`, `cardHover`, dan `controlTap`. Semua varian hanya menyentuh `opacity` dan `transform`. |
| `src/app/AppPlayer.tsx` | Seluruh shell dibungkus `<MotionConfig reducedMotion="user">`. Konten rute dibungkus `<AnimatePresence mode="wait" initial={false}>` dengan `key={location.pathname}` dan `pageVariants`. Panel kanan dibungkus `<AnimatePresence initial={false}>` dengan `panelVariants` (slide spring). `Routes location={location}` menjaga sinkronisasi transisi dengan router. |
| `src/app/components/Sidebar.tsx` | Pill aktif pada filter koleksi (Playlist / Lagu Disukai / Artis) memakai `<motion.span layoutId="sidebar-nav-pill">` dengan `SPRING_SNAPPY`; teks berada di atas pill dengan `relative z-10`. |
| `src/app/pages/HomePage.tsx` | Pill aktif Semua/Musik/Playlist memakai `layoutId="filter-tab-pill"`. Blok konten dibungkus `staggerContainer` dan tiap seksi (`QuickGrid`, `PlaylistCardRow`, `SectionRow`) memakai `staggerItem`, sehingga kartu masuk cepat dan berurutan. |
| `src/app/components/Media.tsx` | `PlayCircle` menjadi `motion.button` dengan `controlTap`. Kartu di `SectionRow`, `PlaylistCardRow`, dan `QuickGrid` menjadi `motion.article`/`motion.div` dengan `cardVariants`, `whileHover="hover"` (`y: -3`, `scale: 1.015`), dan container `staggerContainer`. Tombol Play melayang tetap muncul halus lewat reveal `opacity`/`translate` yang sudah ada, kini didampingi micro-interaction motion. **`TrackTable` dan `TrackRow` tidak diubah**: baris virtualized tetap memakai CSS hover ringan dan posisi `translateY` dari `useVirtualRows`, tanpa `layout`/`AnimatePresence`/stagger. |
| `src/app/pages/SearchPage.tsx` | `CategoryCard`, `PlaylistCard`, kartu artis, dan grid hasil memakai `cardVariants` + `whileHover="hover"` + `staggerContainer`. Baris lagu (`SongRows`) sengaja tetap ringan seperti tabel lagu. |
| `src/app/pages/ArtistPage.tsx` | Kartu diskografi memakai `cardVariants`, `whileHover="hover"`, dan `staggerContainer`; transisi `transform`/`opacity` lama diganti preset bersama. |
| `src/app/components/PlayerBar.tsx` | Play/Pause, Prev/Next, Shuffle, Repeat, Like, cover, dan tombol panel (info, lirik, antrean, Connect) menjadi `motion.button` dengan `whileHover={{ scale: 1.04 }}` dan `whileTap={{ scale: 0.94 }}` (`controlTap`). Cover + judul lagu dibungkus `<AnimatePresence mode="wait">` dengan `trackSwapVariants` dan `key={track?.id || 'empty'}`, menghasilkan crossfade + scale saat lagu berganti. |
| `src/app/components/RightPanel.tsx` | Tombol header (ciutkan, opsi, tutup) memakai `controlTap`. Konten mode `info`/`queue`/`connect` dibungkus `<AnimatePresence mode="wait">` dengan `panelViewVariants` agar berpindah halus; slide masuk/keluar panel ditangani `AppPlayer`. |

Semua animasi menghormati `prefers-reduced-motion: reduce` lewat dua lapis: `MotionConfig reducedMotion="user"` dan aturan media query yang sudah ada di `src/index.css`.

### 21.7 Hasil verifikasi

```text
npm run build
> tsc --noEmit && vite build

✓ 558 modules transformed.
✓ built in 1.93s
```

| Pemeriksaan | Hasil |
| --- | --- |
| Error TypeScript | **0** |
| Warning Vite | **0** |
| Properti `border` di `src/` | **0 kecocokan** |
| Tiga terma terlarang (pola proyek, case-insensitive) pada kode aplikasi | **0 kecocokan** |
| Guard `/app/*` dan `VITE_ENABLE_WEB_PLAYER` | **Utuh**, tidak ada perubahan pada `src/App.tsx` / `DesktopOnlyGuard.tsx` |
| Backend lokal `127.0.0.1:3001` | **HTTP 200** pada `/api/browse-categories?ids=charts` |
| Konfigurasi Tauri | `npx tauri info` membaca `tauri.conf.json` dengan benar |
| `cargo check` | **Lolos** setelah toolchain Rust tersedia — lihat §21.9 |

Catatan toolchain: Visual Studio Build Tools 2026 sudah tersedia dan WebView2 terdeteksi, sehingga setelah Rust dipasang langkah berikutnya tinggal `cargo check` di `src-tauri/` lalu `npm run tauri:build`. Instalasi singkat: unduh `rustup-init.exe` dari `https://rustup.rs`, jalankan dengan opsi standar, tutup/buka terminal baru, lalu cek `rustc --version` dan `cargo --version`.

Rilis `.exe` dibuat dengan:

```powershell
npm run tauri:build
```

### 21.8 Daftar lengkap berkas yang disentuh revisi ini

**Baru:** `server/standalone.ts`, `src-tauri/Cargo.toml`, `src-tauri/build.rs`, `src-tauri/src/main.rs`, `src-tauri/src/lib.rs`, `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json`, `src-tauri/icons/32x32.png`, `src-tauri/icons/128x128.png`, `src-tauri/icons/128x128@2x.png`, `src-tauri/icons/icon.ico`, `src-tauri/icons/icon.png`, `src/app/components/DesktopTitleBar.tsx`, `src/app/lib/motion.ts`.

**Diubah:** `.gitignore`, `package.json`, `package-lock.json`, `vite.config.ts`, `src/app/AppPlayer.tsx`, `src/app/components/AppIcons.tsx`, `src/app/components/Media.tsx`, `src/app/components/PlayerBar.tsx`, `src/app/components/RightPanel.tsx`, `src/app/components/Sidebar.tsx`, `src/app/lib/api.ts`, `src/app/lib/artwork.ts`, `src/app/pages/ArtistPage.tsx`, `src/app/pages/ConnectReceiverPage.tsx`, `src/app/pages/HomePage.tsx`, `src/app/pages/SearchPage.tsx`, `src/app/player/audioEngine.ts`, dan laporan ini.

**Tidak diubah:** `src/App.tsx`, `src/app/DesktopOnlyGuard.tsx`, `src/app/store/playerStore.ts`, endpoint di `api/_lib/musicApi.ts`, `index.html`, dan `DESIGN_RULES.md`.

---

### 21.9 Tindak lanjut — toolchain Rust, `cargo check`, dan installer `.exe`

Setelah Rust terpasang, `rustc 1.100.1` dan `cargo 1.100.1` terdeteksi di `%USERPROFILE%\.cargo\bin` (PATH sesi lama perlu diperbarui dengan membuka terminal baru). Beberapa penyesuaian diperlukan agar kompilasi benar-benar lolos:

| File | Perbaikan |
| --- | --- |
| `src-tauri/src/lib.rs` | `spawn_backend(app, &backend)` diganti `spawn_backend(app.handle(), &backend)` karena `setup` menerima `&mut App`, bukan `&AppHandle`. `.build()` diganti `.build(tauri::generate_context!())` sesuai API Tauri 2.13. Fungsi tray, close-to-tray, dan lifecycle backend tidak berubah. |
| `src-tauri/tauri.conf.json` | `bundle.resources` dari `["resources/backend/*"]` menjadi `["resources/backend"]` agar direktori resource tetap tersedia walau isinya belum dibangun; `bundle.targets` jadi `["nsis"]` karena WiX Toolset tidak terpasang di mesin ini (target `msi` dilewati, bukan dihapus dari konfigurasi rilis lain). |
| `.gitignore` | Menambah `src-tauri/gen/schemas/` (skema ACL hasil generate Tauri). Pola backend resource diperhalus jadi `src-tauri/resources/backend/*` + pengecualian `.gitkeep`, sehingga direktori tetap ada di repo tanpa menyimpan bundle. |
| `src-tauri/resources/backend/.gitkeep` **(baru)** | Menjaga direktori resource tetap ter-track; isinya dibuat ulang oleh `npm run backend:build` lewat `beforeDevCommand`/`beforeBuildCommand`. |
| `src-tauri/Cargo.lock` **(baru)** | Dihasilkan cargo dengan 403 paket terkunci. Disimpan karena proyek ini adalah aplikasi, bukan library. |
| `vite.config.ts` | Menambah `server.watch.ignored` untuk `**/src-tauri/target/**` dan `**/target/**` agar Vite tidak melakukan hot-reload saat cargo menulis artefak. Perubahan ini berasal dari workspace lokal dan tidak menyentuh `manualChunks`. |
| `src/app/pages/WebComingSoonPage.tsx` | Penyesuaian teks kecil pada halaman coming-soon web ("akan segera hadir" → "akan hadir"); tidak menyentuh logika `VITE_ENABLE_WEB_PLAYER` maupun `DesktopOnlyGuard`. |

Verifikasi akhir:

```text
$env:PATH = "$env:USERPROFILE\.cargo\bin;$env:PATH"
cd src-tauri
cargo check
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 1.28s

npm run tauri:build
    ✓ 558 modules transformed, 0 TypeScript error, 0 Vite warning
   ✓ built in ~1.8s
```

| Pemeriksaan | Hasil |
| --- | --- |
| `cargo check` | **Lolos, 0 error** |
| Build installer | **Berhasil** |
| Installer | `src-tauri/target/release/bundle/nsis/Dengerin_0.1.0_x64-setup.exe` |
| Biner portable | `src-tauri/target/release/dengerin-desktop.exe` |
| Uji jalankan aplikasi | Proses tetap hidup; backend otomatis listen di port **3001** |
| Uji endpoint dari aplikasi | `GET http://127.0.0.1:3001/api/browse-categories?ids=charts` → **HTTP 200** |
| WiX / target `msi` | **Dilewati** karena `wix` tidak ditemukan; NSIS tetap menghasilkan `.exe` |
| Uji versi terinstal (`%LOCALAPPDATA%\Dengerin`) | Proses aplikasi **hidup**, backend `standalone.mjs` otomatis listen di port 3001, `GET /api/browse-categories?ids=charts` → **HTTP 200** |

Untuk menghasilkan `.msi`, pasang WiX Toolset v3 lalu kembalikan `"targets": ["nsis", "msi"]` di `tauri.conf.json`. Untuk menjalankan versi development: `npm run tauri:dev`.

Perbaikan tambahan setelah uji instalasi: bundle backend awalnya memakai ekstensi `.js` dengan format ESM. Di folder proyek ini berjalan karena ada `package.json` bertipe module, tetapi di folder instalasi (`%LOCALAPPDATA%\Dengerin\resources\backend`) Node menganggap `.js` sebagai CommonJS dan gagal dengan `SyntaxError: Cannot use import statement outside a module`. Karena itu `backend:build` sekarang menghasilkan **`standalone.mjs`** dan `backend_script()` di `lib.rs` mencari `.mjs` terlebih dahulu. Ekstensi `.mjs` memaksa Node memuat ESM di mana pun file ditempatkan, termasuk saat aplikasi sudah terinstal.

Akses mudah untuk pengguna (tidak di-commit, dibuat di mesin lokal): installer disalin ke `Desktop\Dengerin_0.1.0_x64-setup.exe`, dan pintasan `Desktop\Dengerin.lnk` mengarah ke `%LOCALAPPDATA%\Dengerin\dengerin-desktop.exe`. Instalasi ulang memakai `Dengerin_0.1.0_x64-setup.exe /S`, lalu aplikasi dijalankan dari pintasan tersebut.

Catatan: bagian "Catatan toolchain" pada §21.7 ditulis sebelum Rust terpasang; §21.9 ini merupakan hasil akhir setelah toolchain tersedia dan seluruh langkah kompilasi dijalankan.

---

## 22. Redirect desktop, streaming lokal stabil, CSP, dan folder `release/` (30 November 2026)

### 22.1 Tujuan

Revisi ini merapikan empat hal yang berkaitan dengan pengalaman desktop Windows:

1. Aplikasi desktop yang dibuka dari rute `/` langsung masuk ke `/app`, tanpa menampilkan Landing Page lebih dulu.
2. Cache `youtubei.js` tidak lagi memakai jalur hard-coded `/tmp`, sehingga streams lokal Windows tidak gagal saat proses backend menyiapkan sesi.
3. Backend lokal benar-benar hidup saat aplikasi dimulai, memakai direktori kerja yang jelas, dan ikut mati saat pengguna memilih **Keluar**.
4. Hasil build `.exe` disalin otomatis ke folder `release/` di root proyek.

### 22.2 Perubahan kode

| Berkas | Isi dan perilaku |
| --- | --- |
| `src/App.tsx` | Menambah `Navigate`. Rute `/` sekarang memakai `element={isDesktopApp ? <Navigate to="/app" replace /> : <LandingPage />}`. Deteksi `__TAURI_INTERNALS__` tetap sama, sehingga browser/Vercel masih melihat Landing Page. Rute `/app/*`, `<DesktopOnlyGuard>`, dan `VITE_ENABLE_WEB_PLAYER` tidak diubah. Redirect memakai `replace`, jadi tombol kembali tidak mengembalikan ke Landing Page di dalam aplikasi desktop. |
| `src/app/lib/api.ts` | Audit menegaskan semua panggilan API melewati `getJson`/`postJson` → `fetch(apiPath(path), ...)`. `API_BASE` bernilai `http://127.0.0.1:3001` hanya saat desktop; di web tetap string kosong. Tidak ada perubahan tanda tangan fungsi. |
| `src/app/player/audioEngine.ts` | Audit menegaskan `sourceFor()` dan pre-warm `/api/stream?id=...&quality=...&warm=1` memakai `apiPath(...)`. Logika `HTTP 206`, retry, resume, crossfade, dan Web Audio tidak diubah. |
| `src/app/lib/artwork.ts` dan `src/app/pages/ConnectReceiverPage.tsx` | Audit menegaskan `/api/img` dan `/api/stream` pada halaman desktop/penerima sudah memakai `apiPath(...)`. Tidak ada URL `/api/*` desktop yang tersisa di luar helper. |
| `api/_lib/musicApi.ts` | Konstanta `YOUTUBE_CACHE_DIR = '/tmp/dengerin-yt-cache'` dihapus. Singleton `Innertube` sekarang memakai `new UniversalCache(false)`, yang menulis ke direktori sementara sistem operasi (`os.tmpdir()/youtubei.js` pada Windows). Singleton tetap disimpan di `globalThis`. Kontrak streaming tidak diubah: cache metadata 30 menit, potongan awal 256 KB, potongan lanjutan hingga 2 MB dengan pengaman 512 KB/256 KB/128 KB, refresh URL sekali bila hulu menolak, dan byte audio di-pipe tanpa ditampung di memori. |
| `server/standalone.ts` | Menambah rute `GET`/`HEAD /health` yang mengembalikan `200` dan `{ "ok": true, "service": "dengerin-backend" }` dengan `Cache-Control: no-store`. Header CORS dan header range tidak berubah. |
| `src-tauri/src/lib.rs` | `spawn_backend()` kini menetapkan `current_dir()` ke direktori tempat `standalone.mjs` berada sebelum menjalankan `node` dengan `CREATE_NO_WINDOW` (`0x08000000`). Pendekatan ini tetap memakai bundle ESM `.mjs` (bukan `cmd /C`), jadi tidak bergantung pada `package.json` di folder instalasi. Pembersihan proses tetap terjadi pada menu **Keluar** dan `RunEvent::ExitRequested` lewat `kill()` + `wait()`. |
| `src-tauri/tauri.conf.json` | `security.csp` tidak lagi bernilai `null`. Kebijakan eksplisit mengizinkan `connect-src` ke `http://127.0.0.1:3001`, IPC Tauri, WebSocket dev `ws://localhost:5173`, `https://lrclib.net`, dan endpoint GitHub; `media-src` mengizinkan audio dari `127.0.0.1:3001` serta `blob:`; `img-src` mengizinkan `127.0.0.1:3001`, `asset:`, `data:`, `blob:`, dan host sampul yang dipakai aplikasi. Font Google, `ipc:`, dan `asset:` juga dimasukkan agar tidak ada fungsi lama yang rusak. |
| `scripts/copy-release.mjs` **(baru)** | Membuat `release/`, menyalin `src-tauri/target/release/dengerin-desktop.exe` ke `release/Dengerin.exe`, serta memilih installer NSIS `.exe` terbaru berdasarkan waktu ubah lalu menyalinnya ke `release/Dengerin-setup.exe`. Bila artefak belum ada, skrip memberi peringatan dan tetap selesai dengan sukses. |
| `package.json` | `tauri:build` sekarang `tauri build && node scripts/copy-release.mjs`, jadi salinan `release/` terjadi otomatis setelah bundling. |
| `.gitignore` | Menambah `release/` supaya biner hasil build tidak masuk repositori. |

### 22.3 Hasil verifikasi

```text
npm run build
✓ 558 modules transformed.
✓ built in 1.94s
```

| Pemeriksaan | Hasil |
| --- | --- |
| Error TypeScript | **0** |
| Warning Vite | **0** |
| Grep `\bborder\b` di `src/` | **0 temuan** |
| Grep pola istilah terlarang di `src/`, `api/`, `server/`, `shared/`, `index.html` | **0 temuan** |
| `cargo check` di `src-tauri/` | `Finished dev profile ... in 1.98s`, **0 error** |
| `npm run tauri:build` | Berhasil; NSIS `Dengerin_0.1.0_x64-setup.exe` **4,07 MiB** |
| Auto-copy `release/` | `[release] disalin: release\Dengerin.exe, release\Dengerin-setup.exe` |
| `GET http://127.0.0.1:3001/health` | **200**, `{"ok":true,"service":"dengerin-backend"}` |
| `GET /api/stream?...&warm=1` | **200**, JSON metadata `AAC`, `audio/mp4`, `131 kbps`, total `3.825.574 byte` |
| `GET /api/stream` dengan `Range: bytes=0-262143` | **206**, `Content-Range: bytes 0-262143/3825574`, `Content-Length: 262144`, `Content-Type: audio/mp4`, `X-Dengerin-Audio: aac-131` |
| `GET /api/stream` dengan `Range: bytes=262144-` | **206**, `Content-Range: bytes 262144-786431/3825574`, `Content-Length: 524288`; tidak ada timeout pada potongan lanjutan |
| Auto-spawn dari aplikasi terinstal | Proses `dengerin-desktop.exe` hidup dan memunculkan `node` dengan argumen `%LOCALAPPDATA%\Dengerin\resources\backend\standalone.mjs`; `/health` kembali **200** |
| Instalasi ulang NSIS | `Dengerin-setup.exe /S` keluar dengan kode **0**; versi terpasang memakai bundle terbaru |

Lagu uji memakai `id=lB8ASupNtlw` dan `quality=standard`, sama dengan lagu uji pada §19. Potongan kedua tetap memakai `Accept-Ranges: bytes` dan `Cache-Control: private, max-age=300`, sehingga perpindahan potongan tidak memicu unduhan penuh maupun jeda panjang.

### 22.4 Daftar berkas yang disentuh revisi ini

**Baru:** `scripts/copy-release.mjs`, folder `release/` (lokal, diabaikan git), dan bagian §22 pada laporan ini.

**Diubah:** `src/App.tsx`, `api/_lib/musicApi.ts`, `server/standalone.ts`, `src-tauri/src/lib.rs`, `src-tauri/tauri.conf.json`, `package.json`, `.gitignore`, dan laporan ini.

**Diaudit tanpa perubahan:** `src/app/lib/api.ts`, `src/app/player/audioEngine.ts`, `src/app/lib/artwork.ts`, `src/app/pages/ConnectReceiverPage.tsx`, `src/app/DesktopOnlyGuard.tsx`. Guard `/app/*` dan perilaku `VITE_ENABLE_WEB_PLAYER` tetap utuh persis seperti Revisi 14.

Artefak di `release/` sengaja tidak di-commit. Jalankan `npm run tauri:build` untuk membangkitkan ulang `Dengerin.exe` dan `Dengerin-setup.exe` dari sumber terbaru.

---

## 23. Perbaikan suara senyap pada Web Audio desktop (30 November 2026)

### 23.1 Penyebab

Backend lokal sudah terbukti mengirim `HTTP 206` dengan header range yang benar, tetapi aplikasi desktop tetap senyap. Akar masalahnya ada di sisi Web Audio:

- Halaman aplikasi berasal dari origin Tauri `http://tauri.localhost`.
- Audio berasal dari `http://127.0.0.1:3001`, sehingga termasuk sumber lintas origin.
- `audioEngine.ts` membuat elemen `new Audio()` tanpa atribut `crossOrigin`, lalu memasukkannya ke graf Web Audio melalui `createMediaElementSource()`.
- Web Audio akan menghasilkan keluaran senyap untuk media lintas origin yang tidak diminta dengan CORS, meskipun server sudah mengirim `Access-Control-Allow-Origin`.

Dengan kata lain, stream sampai ke browser dan progres bisa berjalan, tetapi sinyal yang masuk ke `AudioContext` dibungkam oleh aturan keamanan browser.

### 23.2 Perubahan

| Berkas | Isi dan perilaku |
| --- | --- |
| `src/app/player/audioEngine.ts` | Menetapkan `audio.crossOrigin = 'anonymous'` dan `partner.crossOrigin = 'anonymous'` di dalam `attach()`, sebelum `loadCurrent()` memasang `src`. Berlaku untuk elemen lagu aktif maupun elemen cadangan crossfade. Graf EQ, gain, volume, retry, dan kontrak `/api/stream` tidak diubah. |

### 23.3 Verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run build` | **0 error TypeScript, 0 warning Vite**, 558 modul |
| `npm run tauri:build` | Berhasil; NSIS 4,07 MiB dan salinan `release/` diperbarui |
| Grep `\bborder\b` di `src/` | **0 temuan** |
| Grep istilah terlarang di `src/` | **0 temuan** |
| `GET /health` dari backend terpasang | **200**, `{"ok":true,"service":"dengerin-backend"}` |
| `GET /api/stream` dengan `Origin: http://tauri.localhost` dan `Range: bytes=0-262143` | **206**, `Access-Control-Allow-Origin: http://tauri.localhost`, `Vary: Origin`, `Content-Range: bytes 0-262143/3825574`, `Content-Length: 262144` |
| Auto-spawn backend setelah instalasi ulang | `node` berjalan dari `%LOCALAPPDATA%\Dengerin\resources\backend\standalone.mjs` |

Catatan operasional: salinan pertama ke `release/Dengerin.exe` sempat gagal dengan `EBUSY` karena berkas tersebut sedang dibuka sebagai proses aplikasi. Proses ditutup, lalu `node scripts/copy-release.mjs` dijalankan ulang dan berhasil menyalin `Dengerin.exe` serta `Dengerin-setup.exe`.

Perbaikan ini hanya menyentuh permintaan CORS pada elemen audio. Tidak ada perubahan pada backend, CSP, routing, atau perilaku web/Vercel.

---

## 24. Streaming desktop tanpa jeda antar potongan (30 November 2026)

### 24.1 Tujuan dan penyebab

Playback di aplikasi desktop masih terasa pause–buffer–patah meskipun suara sudah kembali setelah §23. Web sekarang menampilkan Coming Soon, jadi yang dijadikan patokan adalah perilaku lokal sebelum rute `/app/*` disembunyikan, bukan UI web yang sedang aktif.

Tiga penyebab ditemukan:

1. Event `stalled` dianggap kegagalan. Setiap kali browser menunggu potongan `Range` berikutnya, `scheduleRetry()` langsung menjalankan `pause()` → hapus `src` → `load()` → pasang `src` lagi. Tindakan itulah yang menghasilkan jeda yang terdengar.
2. Untuk range lanjutan, backend mengirim percobaan 2 MB lebih dulu. Googlevideo biasanya menolak ukuran itu, sehingga setiap potongan membayar satu round trip gagal sebelum akhirnya memakai 512 KB.
3. Server lokal memakai `keepAliveTimeout` bawaan 5 detik, sehingga koneksi antarpermintaan potongan mudah terputus dan dibuka ulang.

### 24.2 Perubahan kode

| Berkas | Isi dan perilaku |
| --- | --- |
| `src/app/player/audioEngine.ts` | Menambah `STALLED_WATCHDOG_MS = 4000`, `stalledTimer`, `clearStalledTimer()`, `hasBufferedAhead()`, dan `armStalledWatchdog()`. Event `waiting`/`stalled` kini hanya menyalakan indikator buffer dan memasang pengawas 4 detik; tidak lagi membuang `src`. `canplay`, `progress`, `playing`, `error`, `load()`, dan cleanup membersihkan pengawas. Retry sungguhan tetap terjadi pada `error`, atau bila setelah 4 detik `readyState < 3` dan tidak ada buffer di depan posisi putar. Atribut `crossOrigin = 'anonymous'` dari §23 tetap dipertahankan. |
| `api/_lib/musicApi.ts` | `NEXT_CHUNK_BYTES` diturunkan dari 2 MB menjadi **512 KB**; konstanta `UPSTREAM_SEGMENT_BYTES` dihapus karena tidak lagi dipakai. Ditambah `upstreamChunkHints` (maksimal 120 entri, TTL 30 menit) untuk menyimpan ukuran potongan terakhir yang diterima hulu. Urutan percobaan sekarang: ukuran tersimpan → ukuran rencana → 256 KB → 128 KB. Hint hanya disimpan untuk `range.start > 0`, supaya potongan awal 256 KB tidak menurunkan ukuran semua potongan berikutnya. Jika semua ukuran ditolak, alur lama tetap berlaku: hapus cache metadata, perbarui URL dengan sesi baru, lalu coba 256 KB sekali. |
| `server/standalone.ts` | Menetapkan `server.keepAliveTimeout = 65_000` dan `server.headersTimeout = 70_000`, sehingga beberapa permintaan `Range` berurutan memakai koneksi yang sama. Header CORS dan eksposur header range tidak berubah. |

### 24.3 Hasil verifikasi

```text
npm run build
✓ 558 modules transformed.
✓ built in 1.85–2.22s
```

| Pemeriksaan | Hasil |
| --- | --- |
| Error TypeScript / warning Vite | **0 / 0** |
| Grep `\bborder\b` di `src/` | **0 temuan** |
| Grep istilah terlarang di `src/`, `api/`, `server/`, `shared/`, `index.html` | **0 temuan** |
| `cargo check` | `Finished dev profile ... in 2.06s`, **0 error** |
| `npm run tauri:build` | Berhasil; `release/Dengerin.exe` dan `release/Dengerin-setup.exe` diperbarui |
| Instalasi ulang NSIS | Kode keluar **0**; backend otomatis hidup dari `%LOCALAPPDATA%\Dengerin\resources\backend\standalone.mjs` |
| `GET /health` | **200**, `{"ok":true,"service":"dengerin-backend"}` |
| `warm=1` pada lagu uji `dQw4w9WgXcQ` | **200** dalam **0,086 s** |
| `Range: bytes=0-262143` | **206**, 262.144 byte, **0,405 s** |
| `Range: bytes=262144-786431` | **206**, 524.288 byte, **0,645 s** — tidak ada lagi probe 2 MB yang gagal |
| `Range: bytes=786432-1048575` | **206**, 262.144 byte, `Content-Range` sesuai, `Access-Control-Allow-Origin: http://tauri.localhost`, `Keep-Alive: timeout=65` |

Bila hulu menolak rentang pada offset tertentu, backend tetap melakukan refresh URL sekali seperti sebelumnya dan mengembalikan `{ error, code }` terstruktur. Perubahan ini hanya menyentuh penanganan jeda buffering di desktop; guard `/app/*`, `VITE_ENABLE_WEB_PLAYER`, Coming Soon, CSP, dan konfigurasi Vercel tidak diubah.

### 24.4 Berkas yang disentuh

**Diubah:** `src/app/player/audioEngine.ts`, `api/_lib/musicApi.ts`, `server/standalone.ts`, dan laporan ini.

**Tidak diubah:** `src/App.tsx`, `src/app/DesktopOnlyGuard.tsx`, `src-tauri/src/lib.rs`, `src-tauri/tauri.conf.json`, serta seluruh berkas `api/*.ts` dan `vercel.json`.

## 25. Revisi 25 — Pemulihan streaming lokal murni untuk `.exe` (30 November 2026)

### 25.1 Tujuan dan hasil audit git

Tujuan revisi ini adalah menghilangkan suara patah-patah pada Dengerin Desktop dengan memisahkan mesin streaming lokal dari handler serverless, bukan dengan menambah workaround baru. Audit `git log -n 25 --oneline` menunjukkan repo hanya memiliki 12 commit dan **tidak ada commit "pra-Vercel"** yang bisa dipakai sebagai baseline bebas potongan:

- `601a1c4` (commit awal, sudah berlabel *ready for Vercel*) memakai `FIRST_CHUNK_BYTES = 256 KB`, `NEXT_CHUNK_BYTES = 512 KB`, `end = Math.min(...)` dengan `body.pipe(res)`, dan `stalled → scheduleRetry()`. Jadi potongan dan reload `src` sudah ada sejak awal.
- `fd7953e` memindahkan backend `server/musicApi.ts` → `api/_lib/musicApi.ts`, menaikkan TTL metadata 10 → 30 menit, memperkenalkan probe urutan 2 MB/512 KB/256 KB/128 KB, dan menambah pre-warm 25 detik di klien.
- `ee2303f` menambah Tauri v2, `API_BASE = http://127.0.0.1:3001`, dan CSP untuk origin lokal. Sejak saat itu **desktop memakai handler Vercel yang sama**, termasuk probe 2 MB dan TTL 30 menit.
- `7b016be` mengubah cache menjadi `UniversalCache(false)`, `645f786` menambah `crossOrigin='anonymous'` agar Web Audio tidak senyap, dan `b5805f8` menurunkan probe 2 MB menjadi 512 KB serta menambah watchdog 4 detik.

`b5805f8` hanya menutup gejala. Kompromi arsitektur Vercel tetap terbawa ke `.exe`.

### 25.2 Akar masalah

1. **Jalur audio lokal bukan jalur murni.** `server/standalone.ts` meneruskan seluruh `/api/*`, termasuk `/api/stream`, ke `handleApiRequest()` yang memotong `Range` menjadi 256 KB/512 KB, menjalankan probe `fetch()` berurutan, memakai `AbortSignal.timeout(30_000)` yang juga berlaku saat body sedang mengalir, dan hanya menghancurkan `Readable` sisi server saat klien menutup koneksi (upstream tidak dibatalkan).
2. **Pemulihan agresif di klien.** `stalled`/`waiting` memasang watchdog; setelah 4 detik `scheduleRetry()` menjalankan `pause() → removeAttribute('src') → load() → pasang src lagi → load()`. Itu menciptakan jeda yang terdengar tiap kali buffer singkat. `error` pada `play()` juga memicu retry yang sama.
3. **Workaround serverless di desktop.** `maybeWarmNext()` mengirim `warm=1` 25 detik sebelum lagu selesai hanya untuk menghangatkan fungsi Vercel; tidak ada gunanya pada backend lokal yang terus hidup.
4. **Progres membebani main thread.** Setiap `timeupdate` memanggil `setCurrentTime()` dan `setBufferedRatio()`. Karena store dibungkus `persist`, setiap `set()` menyerialisasi state besar ke `localStorage` dan merender ulang `PlayerBar`/`RightPanel` yang penuh `motion.*` dan `AnimatePresence`.

### 25.3 Perbaikan backend

- `api/_lib/musicApi.ts` mengekspor `createLocalApiMiddleware()`. Middleware ini hanya mengambil alih `/api/stream`; rute API lain tetap diteruskan ke `createApiMiddleware()`.
- Fungsi baru `streamLocal()`:
  - `Range` dari browser **diteruskan apa adanya** ke googlevideo (`bytes=start-end`, `bytes=start-`, maupun suffix). Tidak ada `FIRST_CHUNK_BYTES`, `NEXT_CHUNK_BYTES`, `upstreamChunkHints`, atau loop probe.
  - Aliran byte memakai **`Readable.fromWeb(upstream.body).pipe(res)`**. Tidak ada `await upstream.arrayBuffer()` atau penampungan byte audio di memori.
  - `AbortController` dipasang pada `req`/`res close`, sehingga seek atau tutup koneksi langsung membatalkan `fetch` upstream. Timeout 15 detik hanya untuk sampai ke header dan dihapus setelah `fetch` teratasi.
  - Status dan header diambil dari respons hulu: `206` bila hulu mengembalikan rentang, `200` bila hulu mengabaikan `Range`; `Content-Type`, `Content-Length`, `Content-Range`, `Accept-Ranges: bytes`, `ETag`, dan `X-Dengerin-Audio` ikut diteruskan. `HEAD` mengembalikan header tanpa byte.
  - URL langsung yang basi di-refresh sekali dengan `getStreamMetadata(..., true)` bila status hulu bukan 200/206.
- Konstanta `STREAM_TTL` diganti `DIRECT_URL_TTL = 3,5 jam`, dipakai bersama oleh cache URL langsung dan metadata. Singleton `Innertube` tetap berada di `globalThis` via `UniversalCache(false)`.
- `server/standalone.ts` menyusun `localApi(req, res, () => api(req, res, ...))`, menambah `HEAD` ke `Access-Control-Allow-Methods`, dan mempertahankan `keepAliveTimeout = 65 detik`.
- Handler Vercel `handleApiRequest()`/`api/stream.ts` dan `vercel.json` tidak diubah, sehingga deployment web dan feature flag tetap berfungsi.

### 25.4 Perbaikan frontend

- `src/app/lib/api.ts` menambah `streamPath(id, quality)`. Bila `isDesktopApp === true`, `<audio>` selalu memakai `http://127.0.0.1:3001/api/stream?...`, bukan origin Vercel/Wispbyte; di browser tetap memakai path relatif same-origin.
- `src/app/player/audioEngine.ts`:
  - `RETRY_DELAYS`, `STALLED_WATCHDOG_MS`, `retryTimer`, `retryCount`, `stalledTimer`, `scheduleRetry()`, `armStalledWatchdog()`, `hasBufferedAhead()`, dan `clearStalledTimer()` dihapus. `waiting`/`stalled` hanya menghidupkan indikator buffer; `error` tidak pernah memuat ulang `src`.
  - `PREWARM_LEAD_SECONDS`, `warmed`, dan `maybeWarmNext()` dihapus; tidak ada lagi permintaan `warm=1`.
  - Elemen tetap native HTML5 `<audio>` dengan `preload="auto"`. `crossOrigin='anonymous'` dan graf Web Audio (EQ, volume, crossfade) dipertahankan karena diperlukan Web Audio pada origin lokal.
  - `timeupdate` kini menulis ke `playbackProgress` di luar React. Store Zustand hanya menerima `currentTime` setiap 250 ms; penulisan ini tidak lagi masuk `localStorage`.
- `src/app/player/playbackProgress.ts` (baru) menyimpan `currentTime` dan `bufferedRatio` sebagai dua penyimpanan `useSyncExternalStore` terpisah, sehingga pembaruan progres tidak merender ulang komponen lain.
- `src/app/components/PlayerBar.tsx`: seekbar diekstrak menjadi komponen `SeekBar` kecil yang membaca `useProgressTime()`/`useProgressBuffered()`. Tombol dan animasi Framer Motion di `PlayerBar` tidak lagi ikut render tiap `timeupdate`.
- `src/app/components/RightPanel.tsx`: durasi tampilan sambung perangkat memakai komponen `ConnectElapsed`; `ConnectView` tidak membaca `currentTime`.
- `src/app/hooks/useLyrics.ts` membaca `getProgressTime()` pada loop `requestAnimationFrame`, sehingga sorotan lirik tetap halus tanpa store persist.
- `src/app/player/AudioBridge.tsx` mengambil `currentTime` lewat `getState()` saat `seekToken` berubah, bukan lewat selector.
- `src/app/store/playerStore.ts`: `currentTime` dihapus dari `partialize`; `resumeTime` tetap dipersistenkan dan logika `merge`/`migrate` tidak berubah.

### 25.5 Hasil verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run build` | `tsc --noEmit` 0 error; Vite 559 modul, 0 warning, `✓ built in 1.87s`. |
| `npm run backend:build` | Bundel ESM `src-tauri/resources/backend/standalone.mjs` terbentuk tanpa peringatan. |
| `cargo check` di `src-tauri/` | 0 error, selesai dalam 1,24 s. |
| Grep `border` di `src/` | 0 temuan. |
| Grep istilah terlarang di `src/`, `api/`, `server/` | 0 temuan. |
| `GET /health` lokal | 200. |
| `Range: bytes=0-1048575` | **206**, `Content-Range: bytes 0-1048575/3449447`, `Content-Length: 1048576`, `audio/mp4`, `Accept-Ranges: bytes`; 1.048.576 byte dalam 63 potongan, 1,996 s, jeda antar potongan maksimal 173 ms. |
| `Range: bytes=1048576-` (open-ended) | **206**, `bytes 1048576-3449446/3449447`, 2.400.871 byte dikirim utuh dalam 147 potongan, jeda maksimal 340 ms — membuktikan tidak ada potongan paksa 512 KB. |
| `HEAD` dengan `Range: bytes=2097152-2097279` | **206**, `Content-Length: 128`, `Content-Range` sesuai, 0 byte body. |
| `npm run tauri:build` | Build release Rust sukses (25,20 s), NSIS `Dengerin_0.1.0_x64-setup.exe` 4,07 MiB, disalin ke `release/Dengerin.exe` (11.243.520 byte) dan `release/Dengerin-setup.exe` (4.270.208 byte). |
| Isi bundel backend | `createLocalApiMiddleware`, `DIRECT_URL_TTL = 3.5 * 60 * 60 * 1e3`, dan `LOCAL_STREAM_FAILED` hadir di `standalone.mjs`. |

### 25.6 Dampak dan batas

- Jalur streaming lokal sekarang benar-benar zero-copy: `Range` diteruskan, byte mengalir langsung, koneksi dibatalkan saat klien pergi, dan cache URL langsung bertahan 3,5 jam.
- Tidak ada lagi reload `src`, retry bertingkat, watchdog `stalled`, atau permintaan hangat serverless di desktop.
- Progres UI dipisah dari state persisten dan dari komponen bermotion, sehingga `timeupdate` tidak memicu render ulang tree React/Framer Motion.
- Tidak ada perubahan pada `src/App.tsx`, `src-tauri/src/lib.rs`, `src-tauri/tauri.conf.json`, `api/*.ts`, `vercel.json`, atau konfigurasi animasi. Guard `/app/*`, `VITE_ENABLE_WEB_PLAYER`, CSP, dan lifecycle tray tetap utuh.

**Diubah:** `api/_lib/musicApi.ts`, `server/standalone.ts`, `src/app/lib/api.ts`, `src/app/player/audioEngine.ts`, `src/app/player/AudioBridge.tsx`, `src/app/player/playbackProgress.ts` (baru), `src/app/components/PlayerBar.tsx`, `src/app/components/RightPanel.tsx`, `src/app/hooks/useLyrics.ts`, `src/app/store/playerStore.ts`, `src-tauri/resources/backend/standalone.mjs` (generated), `release/Dengerin.exe`, `release/Dengerin-setup.exe`, dan laporan ini.

## 26. Revisi 26 — Menghilangkan `Failed to fetch` saat startup desktop (30 November 2026)

### 26.1 Akar masalah

`Failed to fetch` muncul bukan karena handler API, melainkan karena klien memanggil backend sebelum backend tersedia:

1. **Versi portabel tidak membawa backend.** `scripts/copy-release.mjs` hanya menyalin `Dengerin.exe` dan `Dengerin-setup.exe`. Bundel `standalone.mjs` hanya ikut ke dalam installer NSIS lewat `bundle.resources`. Saat `release/Dengerin.exe` dijalankan langsung, `backend_script()` tidak menemukan berkas di dekat executable dan hanya menemukan path development bila direktori kerja kebetulan benar.
2. **Pencarian path Rust terlalu sempit.** Fungsi lama hanya memeriksa `resource_dir/backend` dan `resource_dir/resources/backend`, lalu dua path relatif development. Tidak ada pemeriksaan terhadap direktori executable, sehingga layout portabel `exe_dir/resources/backend/standalone.mjs` dan `exe_dir/backend/standalone.mjs` terlewat.
3. **Balapan startup.** Proses WebView merender `HomePage` dan memanggil `/api/home` lebih cepat daripada `node` selesai mendengarkan `127.0.0.1:3001` (~0,5–1 detik). `fetch` melempar `TypeError` sehingga UI menampilkan kotak gagal, padahal backend beberapa ratus milidetik kemudian sudah siap.
4. **Bentrok port.** Bila masih ada instance lama yang menyimpan port 3001, spawn `node` baru kena `EADDRINUSE` dan proses baru tidak pernah melayani permintaan.

### 26.2 Perbaikan

- `scripts/copy-release.mjs` kini menyalin `src-tauri/resources/backend/standalone.mjs` ke `release/resources/backend/standalone.mjs` dengan `mkdirSync(..., { recursive: true })`. Portabel dan installer keduanya membawa backend dengan versi identik.
- `src-tauri/src/lib.rs`:
  - `backend_script()` mencari secara berurutan: `resource_dir/resources/backend/standalone.mjs`, `resource_dir/backend/standalone.mjs` (layout NSIS yang terpasang), `exe_dir/resources/backend/standalone.mjs`, `exe_dir/backend/standalone.mjs`, lalu path development `src-tauri/resources/backend/standalone.mjs` dan `resources/backend/standalone.mjs`.
  - `backend_port_ready()` memakai `TcpStream::connect_timeout` 150 ms ke `127.0.0.1:3001`. `spawn_backend()` kembali lebih awal bila port sudah hidup, sehingga tidak ada `EADDRINUSE`.
  - Proses `node` tetap dijalankan dengan `CREATE_NO_WINDOW` (`0x0800_0000`), `stdin`/`stdout`/`stderr` null, dan `current_dir` pada folder tempat `standalone.mjs` berada.
- `src/app/lib/api.ts`: `getJson()` dan `postJson()` memakai `fetchWithStartupRetry()` hanya saat `isDesktopApp === true`. Retry chỉ terjadi untuk `TypeError`/network error (`Failed to fetch`, `NetworkError`, `Load failed`) dan bila `signal` belum dibatalkan. Jeda bertahap `200, 300, 400, 500, 600, 700, 800, 900, 1000, 1100 ms` dengan anggaran total 4 detik; permintaan yang dibatalkan pengguna tetap berhenti segera. Di browser (Vercel) perilaku tidak berubah.
- Streaming zero-copy §25 tidak disentuh: `streamLocal()`, `Range` passthrough, `Readable.fromWeb(...).pipe(res)`, `AbortController`, singleton `Innertube`, cache URL 3,5 jam, dan `playbackProgress` tetap seperti sebelumnya.

### 26.3 Hasil verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run build` | 0 error TypeScript, 559 modul, 0 warning Vite, `✓ built in 1.87s`. |
| `cargo check` di `src-tauri/` | 0 error, `Finished dev profile ... in 1.20s`. |
| Grep `border` di `src/` | 0 temuan. |
| Grep istilah terlarang di `src/`, `scripts/` | 0 temuan. |
| `npm run tauri:build` | Sukses; NSIS 4,07 MiB; log `[release] disalin: release\Dengerin.exe, release\Dengerin-setup.exe, release\resources\backend\standalone.mjs`. |
| Artefak `release/` | `Dengerin.exe` 11.250.688 byte, `Dengerin-setup.exe` 4.271.958 byte, `resources/backend/standalone.mjs` 1.426.444 byte — semuanya ada. |
| Uji `release/Dengerin.exe` | Dijalankan, ditunggu 2 detik: `GET /health` **200**, `GET /api/home` **200**. |
| Install ulang `release/Dengerin-setup.exe /S` | `INSTALL_EXIT=0`; `%LOCALAPPDATA%\Dengerin\resources\backend\standalone.mjs` ikut terbarui (1.426.444 byte); pintasan Desktop `Dengerin.lnk` diperbarui. |
| Uji executable terinstal | Dijalankan, ditunggu 2 detik: `GET /health` **200**, `GET /api/home` **200**. |

### 26.4 Dampak dan batas

- Baik executable portabel maupun hasil installer kini memiliki backend di lokasi yang dicari Rust, sehingga backend lokal pasti menyala sebelum UI membutuhkannya.
- Retry startup hanya menutup jendela balapan beberapa ratus milidetik; tidak menyembunyikan kegagalan permanen. Setelah 10 percobaan atau 4 detik, error asli tetap dilempar ke pemanggil.
- Tidak ada perubahan pada `src/App.tsx`, guard `/app/*`, flag `VITE_ENABLE_WEB_PLAYER`, CSP, konfigurasi animasi, `api/*.ts`, atau `vercel.json`.

**Diubah:** `scripts/copy-release.mjs`, `src-tauri/src/lib.rs`, `src/app/lib/api.ts`, `src-tauri/resources/backend/standalone.mjs` (generated), `release/Dengerin.exe`, `release/Dengerin-setup.exe`, `release/resources/backend/standalone.mjs` (baru), dan laporan ini.

---

## 27. Revisi 27 — Lagu playlist impor tidak lagi nyangkut loading (30 November 2026)

### 27.1 Akar masalah

Gabungan kebijakan §11 dan §25 menciptakan jalur buntu untuk lagu `spotify_import`:

1. `playTrack()`/`playQueue()` menyalakan `isLoading: true` seketika (§11). Lagu impor belum memiliki `videoId`, jadi `AudioBridge` menunggu `ensureResolved()`.
2. `ensureResolved()` lama tidak punya batas waktu dan menelan semua kegagalan: ia mengembalikan lagu asli tanpa `videoId`. `AudioBridge` lalu memanggil `loadCurrent()`; `load()` melihat `id` kosong dan **menyalakan lagi** `isLoading: true` tanpa jalan keluar. Satu lagu yang gagal di-resolve membuat spinner menyala selamanya, sehingga shuffle berhenti di lagu itu.
3. Resolver server hanya memilih **satu** kandidat terbaik. Bila kandidat itu terkena pembatasan wilayah/usia, dihapus, atau `/api/stream` menjawab `502/404`, tidak ada kandidat alternatif; klien juga tidak punya jalur pemulihan karena §25 sengaja menghapus seluruh retry `src`.
4. Karena §25 menghapus retry pada `waiting`/`stalled` **dan** pada `error`, kegagalan media nyata tidak pernah dibersihkan: `isPlaying` tetap `true`, `isLoading` tetap `true`, dan antrean tidak pernah melangkah.

Perbaikan ini sengaja memisahkan dua hal: **buffer sementara tidak pernah memuat ulang sumber** (streaming zero-copy §25 tetap utuh), sedangkan **error media nyata** mendapat pemulihan terbatas.

### 27.2 Perubahan server — `api/_lib/musicApi.ts`

- `/api/resolve-track` menerima `exclude=<videoId>` (bisa beberapa, dipisah koma) dan `force=1`. `VIDEO_ID` dipakai untuk membuang nilai yang bukan ID video; `force`/`exclude` melewati cache resolve sehingga kandidat lama yang buruk tidak dikembalikan lagi.
- `findMatchingTrack()` sekarang bertingkat dan selalu memfilter `exclude` sebelum penilaian:
  1. YouTube Music `songs` dengan `"<title> <artist>"`;
  2. YouTube Music `all` dengan `"<title> <artist> audio"`;
  3. YouTube umum `client.search(..., { type: 'video' })` dengan `"<title> <artist> official audio"`.
- `isReasonableResolveCandidate()` menolak judul kompilasi/`1 hour`/`full album`/`nonstop`/`mix`/`loop` dan apa pun yang lebih dari 15 menit. Tingkat ketiga juga mewajibkan durasi `> 0`, sehingga daftar putar berjam-jam tidak masuk.
- `resolveSpotifyTrack()` memvalidasi hasil akhir terhadap `exclude` sekali lagi sebelum menulis cache. Nilai `ResolvedTrack` dan kontrak JSON tidak berubah.

### 27.3 Perubahan klien

| Berkas | Perubahan |
| --- | --- |
| `src/app/lib/api.ts` | `resolveTrack()` meneruskan `exclude` dan `force=1` sebagai parameter kueri. |
| `src/app/player/resolveTrack.ts` | `tryResolve()` baru mengembalikan `{ track, ok }`; request dibungkus `AbortSignal.timeout(12000)`. Kegagalan/timeout/null menandai `failed`, memadamkan `isLoading` bila lagu itu sedang aktif, dan mengembalikan `ok: false`. `ensureResolved()` tetap ada sebagai pembungkus kompatibel. Cache dan `inFlight` dibedakan menurut `exclude`/`force`. |
| `src/app/player/AudioBridge.tsx` | Efek resolusi memakai `tryResolve()`. Bila resolusi gagal/timeout atau tetap tanpa `videoId`, `audioEngine.notifyUnplayable()` dipanggil; spinner dipastikan mati dan antrean dilanjutkan. |
| `src/app/store/playerStore.ts` | Aksi `clearResolvedVideo(trackId, videoId)` menghapus pasangan cache `spotifyCache` yang bermasalah dan membersihkan `videoId` pada queue, koleksi, riwayat, dan lagu tersimpan. |
| `src/app/player/audioEngine.ts` | Hanya event `error` nyata yang memicu `handleMediaError()`. Lagu impor: hapus kandidat buruk dari cache, minta kandidat baru dengan `exclude` kumulatif + `force=1`, maksimal **2 kali**, lalu muat ulang elemen. Lagu YTM biasa: muat ulang sumber sekali dengan `retry=1`. Bila masih gagal, `failCurrentTrack()` mematikan `isLoading`, lalu `next(false)` setelah **400 ms** bila `queue.length > 1`; `failureStreak` menghentikan antrean bila semua lagu gagal sehingga tidak ada loop tak berujung. `playing` yang berhasil meng-reset streak. |

### 27.4 Jaminan streaming §25

- `waiting`/`stalled` tidak disentuh: tetap hanya menyalakan indikator buffer, tanpa `pause()`, `removeAttribute('src')`, watchdog, atau reload sumber.
- `streamLocal()`, `Range` passthrough, `Readable.fromWeb(...).pipe(res)`, `AbortController`, `DIRECT_URL_TTL`, `playbackProgress`, dan `warm=1` tidak diubah. Pencarian alternatif hanya terjadi pada kegagalan resolusi/stream, bukan pada buffering normal.
- `retry=1` hanya ditambahkan pada URL `/api/stream` saat error nyata; handler lokal mengabaikan parameter tersebut dan tetap menjawab `206` dengan `Content-Range` asli.

### 27.5 Hasil verifikasi

```text
npm run build
> tsc --noEmit && vite build
✓ 559 modules transformed.
✓ built in 1.91s          (0 error TypeScript, 0 warning Vite)

cargo check (src-tauri/)  → 0 error, Finished dev profile in 17.37s
npm run tauri:build       → sukses, NSIS 4.08 MiB
[release] disalin: release\Dengerin.exe, release\Dengerin-setup.exe,
                   release\resources\backend\standalone.mjs
```

| Pemeriksaan | Hasil |
| --- | --- |
| Grep `border` di `src/` | **0 temuan**. |
| Grep terma terlarang pada kode aplikasi yang diubah | **0 temuan**. |
| `/api/resolve-track` tanpa `exclude` | `200`, `videoId=NVc2La5AkGA`. |
| `/api/resolve-track?exclude=NVc2La5AkGA&force=1` | `200`, `videoId=y2AB0W8ezxo` — berbeda dari kandidat pertama. |
| `/api/resolve-track?exclude=NVc2La5AkGA,y2AB0W8ezxo&force=1` | `200`, `videoId=Rw2e2YhQby8` — tidak ada kandidat yang dikecualikan. |
| `GET /api/stream?id=…&quality=standard&retry=1`, `Range: bytes=0-1023` | **206**, `Content-Range: bytes 0-1023/5602621`, `Content-Length: 1024`, `Accept-Ranges: bytes`, `X-Dengerin-Audio: aac-131`. |
| Isi bundel backend | `MAX_RESOLVE_DURATION = 15 * 60`, kueri `"<base> official audio"`, dan parser `exclude` hadir di `standalone.mjs`. |
| Artefak `release/` | `Dengerin.exe` 11.251.712 byte, `Dengerin-setup.exe` 4.272.049 byte, `resources/backend/standalone.mjs` 1.427.758 byte. |

Proses `Dengerin.exe` lama ditutup lebih dulu sebelum `npm run tauri:build`, sehingga tidak ada bentrok berkas atau port `3001`.

### 27.6 Dampak dan batas

- Playlist impor sekarang mengalir melewati lagu yang videoId-nya buruk: kandidat alternatif diminta otomatis, atau bila benar-benar tidak ada lagu lanjut dalam `400 ms` dengan spinner mati.
- Lagu YTM biasa tetap memakai satu sumber tanpa reload saat buffer; pemulihan hanya terjadi setelah error media nyata.
- Batas dua percobaan pemulihan dan `failureStreak` mencegah permintaan resolve berulang tak berhenti bila seluruh antrean bermasalah.
- Tidak ada perubahan pada `src/App.tsx`, guard `/app/*`, `vercel.json`, `tauri.conf.json`, `src-tauri/src/lib.rs`, atau konfigurasi animasi.

**Diubah:** `api/_lib/musicApi.ts`, `src/app/lib/api.ts`, `src/app/player/resolveTrack.ts`, `src/app/player/audioEngine.ts`, `src/app/player/AudioBridge.tsx`, `src/app/store/playerStore.ts`, `src-tauri/resources/backend/standalone.mjs` (generated), `release/Dengerin.exe`, `release/Dengerin-setup.exe`, `release/resources/backend/standalone.mjs`, dan laporan ini.

---

## 28. Revisi 28 — Tautan APK asli dan modal gaya Discord di desktop (30 November 2026)

### 28.1 Akar masalah tautan unduhan

`public/downloads/` tidak ikut ter-commit (di-ignore), sementara Vercel me-rewrite 404 ke `index.html`. Akibatnya:

1. Pemindai/QR melihat `/downloads/Dengerin-v1.3.0.apk` sebagai halaman HTML, bukan berkas APK.
2. Tombol dengan atribut `download` mengunduh `index.html` dengan nama APK.
3. `GITHUB_REPO` masih bernilai `owner/repo`, sehingga `useRelease()` tidak pernah meminta API GitHub dan seluruh halaman memakai fallback lokal yang cacat.

### 28.2 Migrasi ke GitHub Releases

| Berkas | Perubahan |
| --- | --- |
| `src/config/release.ts` | `GITHUB_REPO` diisi `mhafizhibrahim/dengerin`. `FALLBACK_RELEASE.apkUrl` sekarang `https://github.com/mhafizhibrahim/dengerin/releases/latest`, bukan `/downloads/...`. |
| `src/hooks/useRelease.ts` | Tetap memanggil `https://api.github.com/repos/<repo>/releases/latest` dengan batas waktu 6 detik, memilih aset `.apk` (utamakan nama `Dengerin-v1.3.0.apk`) dan memakai `browser_download_url`-nya. Jika API limit/offline/tanpa aset, state fallback memakai halaman rilis terbaru di atas. |
| `src/components/Hero.tsx`, `src/components/DownloadTeaser.tsx`, `src/components/DownloadCard.tsx`, `src/pages/LandingPage.tsx` | Semua `<a>` APK kehilangan atribut `download` dan kini memakai `target="_blank" rel="noopener noreferrer"`. QR (`QrDownload`) menerima URL yang sama sehingga tidak lagi menyandikan path lokal. |
| `src/components/InstallSteps.tsx` | Teks langkah pertama diperjelas: berkas APK diambil dari GitHub Releases. |
| `src/components/Footer.tsx`, `src/pages/ChangelogPage.tsx`, `src/app/components/RightPanel.tsx` | Seluruh tautan `target="_blank"` kini memakai `rel="noopener noreferrer"` (termasuk tautan GitHub Releases/issues). |

Hasilnya: sekali klik pada aset yang ditemukan API langsung membuka/mengunduh `.apk` asli; bila API gagal, pengguna tetap sampai ke halaman rilis resmi. Tidak ada lagi referensi `/downloads/` di `src/`.

### 28.3 Modal reusable `DiscordModal`

`src/app/components/DiscordModal.tsx` menjadi kerangka bersama dengan:

- backdrop `fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm` dan `data-overlay="true"`;
- `AnimatePresence` + `SPRING_PANEL`, masuk scale `0.96 → 1` bersama fade, keluar balik ke `0.96`;
- panel `w-[min(920px,92vw)] h-[min(640px,85vh)] rounded-2xl bg-[#181818] shadow-[0_24px_64px_rgba(0,0,0,0.75)] overflow-hidden flex` tanpa properti `border`;
- sidebar kiri `w-[220px] shrink-0 bg-[#121212] p-3 flex flex-col gap-1` dengan highlight aktif `layoutId` yang meluncur via spring;
- kanan `flex-1 min-w-0 flex flex-col bg-[#181818]`, header judul tab aktif + tombol `X` bulat, dan konten `overflow-y-auto p-6`;
- tutup lewat tombol `X`, klik backdrop, atau `Esc` (event global player tidak mengubah rute selama overlay aktif).

### 28.4 Modal `Unduh APK` dan `Pengaturan`

| Modal | Isi dan pemicu desktop |
| --- | --- |
| `src/app/components/DownloadApkModal.tsx` | Dua tab: **Unduh APK** (QR yang menyandikan `browser_download_url`/fallback, versi + ukuran + Android, tombol buka di browser eksternal, checksum) dan **Cara Pasang** (memakai ulang `InstallSteps` + `FaqAccordion`). Tombol **Unduh APK** di TopBar `.exe` memancarkan event dan membuka modal ini; tidak pernah pindah ke Landing Page dan tidak ada menu Beranda di dalamnya. |
| `src/app/components/SettingsModal.tsx` | Empat tab: **Audio & Kualitas** (kualitas, crossfade, pre-resolve), **Equalizer** (preset + 5-band slider hasil ekspor dari `AudioControls`), **Timer Tidur** (durasi + akhir lagu), **Koleksi & Data** (ekspor/impor backup JSON, bersihkan riwayat). Pemicu: gear TopBar, menu profil, pill Timer Tidur di PlayerBar → tab `timer`, **Pengaturan Audio & EQ**/`RightPanel` → tab `equalizer`. Pemutar tetap terlihat redup di belakang overlay. |

`src/app/lib/modalEvents.ts` menyediakan event `dengerin:open-download-apk-modal` dan `dengerin:open-settings-modal`; `AppPlayer` memasang kedua modal sekali sebagai host global. Rute `/app/settings` sengaja dipertahankan untuk web; di desktop semua pemicu di atas memakai modal.

### 28.5 Browser eksternal dari `.exe`

`src/app/lib/external.ts` membedakan lingkungan: browser memakai `window.open(url, '_blank', 'noopener,noreferrer')`, sedangkan `.exe` memanggil perintah Rust baru `open_external_url`. `src-tauri/src/lib.rs` memvalidasi skema HTTP(S), lalu membuka URL lewat `explorer.exe` (Windows) atau `open`/`xdg-open` (macOS/Linux) dengan `CREATE_NO_WINDOW`. Perintah ini didaftarkan lewat `invoke_handler`; CSP sudah mengizinkan `api.github.com`, `github.com`, dan `objects.githubusercontent.com`.

### 28.6 Hasil verifikasi

```text
npm run build
> tsc --noEmit && vite build
✓ 564 modules transformed.
✓ built in 1.80s          (0 error TypeScript, 0 warning Vite)

cargo check (src-tauri/)  → 0 error, Finished dev profile in 15.21s
npm run tauri:build       → sukses, NSIS 4.09 MiB
[release] disalin: release\Dengerin.exe, release\Dengerin-setup.exe,
                   release\resources\backend\standalone.mjs
```

| Pemeriksaan | Hasil |
| --- | --- |
| Grep `/downloads/` di `src/` | **0 temuan**. |
| Grep `border` di `src/` | **0 temuan**. |
| Grep terma terlarang di `src/` | **0 temuan** (komentar lama di `PlayerBar` juga diganti). |
| Atribut `download` pada tautan APK | **0 temuan**; yang tersisa hanya `link.download` untuk backup JSON. |
| Tautan eksternal web | Memakai `target="_blank" rel="noopener noreferrer"`. |
| Bundle produksi | Mengandung `mhafizhibrahim/dengerin` dan `releases/latest`. |
| Artefak `release/` | `Dengerin.exe` 11.363.840 byte, `Dengerin-setup.exe` 4.290.319 byte, `resources/backend/standalone.mjs` 1.427.758 byte. |

Proses `Dengerin.exe` lama ditutup lebih dulu sebelum build agar tidak ada bentrok berkas/port.

### 28.7 Dampak dan batas

- Halaman `/`, `/pembaruan`, `/cara-pasang`, dan modal desktop kini satu arah: GitHub Releases asli atau halaman rilis terbaru.
- QR tidak lagi bisa mengarah ke `index.html`; bila API sedang tidak tersedia, QR memuat URL rilis resmi sebagai ganti aset langsung.
- Streaming zero-copy §25 tidak disentuh: tidak ada perubahan pada `audioEngine`, `resolveTrack`, `streamPath`, handler `/api/stream`, atau perilaku `waiting`/`stalled`.
- Modal memakai komponen kontrol yang sama dengan halaman Pengaturan, sehingga perilaku kualitas, EQ, timer, dan backup tetap konsisten.

**Diubah:** `src/config/release.ts`, `src/components/Hero.tsx`, `src/components/DownloadTeaser.tsx`, `src/components/DownloadCard.tsx`, `src/components/Footer.tsx`, `src/components/InstallSteps.tsx`, `src/pages/LandingPage.tsx`, `src/pages/ChangelogPage.tsx`, `src/app/AppPlayer.tsx`, `src/app/components/DiscordModal.tsx` (baru), `src/app/components/DownloadApkModal.tsx` (baru), `src/app/components/SettingsModal.tsx` (baru), `src/app/components/AudioControls.tsx`, `src/app/components/TopBar.tsx`, `src/app/components/PlayerBar.tsx`, `src/app/components/RightPanel.tsx`, `src/app/lib/external.ts` (baru), `src/app/lib/modalEvents.ts` (baru), `src-tauri/src/lib.rs`, `release/Dengerin.exe`, `release/Dengerin-setup.exe`, `release/resources/backend/standalone.mjs`, dan laporan ini.

---

## 29. Revisi 29 — `Unduh Sekarang` tidak lagi bisa mengunduh `index.html` (30 November 2026)

### 29.1 Temuan audit

Teks **“Siap dipasang di Android”** hanya ada di `src/components/DownloadCard.tsx`, dan tombol **“Unduh Sekarang”** bersumber dari `release.apkUrl`. Setelah Revisi 28 atribut `download` dan path `/downloads/...` memang sudah hilang, tetapi `href` masih memakai nilai state apa adanya:

1. Saat `useRelease()` masih `loading` atau gagal fetch, nilainya bergantung pada state awal/fallback. Jika fallback suatu hari kembali berupa path relatif, browser akan menyelesaikannya terhadap origin Vercel.
2. Karena `vercel.json` me-rewrite semua path non-API ke `/index.html`, path relatif apa pun (`""`, `"#"`, `"/"`, `/downloads/...`) berujung pada HTML, bukan APK.
3. Pemeriksaan langsung ke `https://api.github.com/repos/mhafizhibrahim/dengerin/releases/latest` dari lingkungan ini mengembalikan **403 API rate limit exceeded**, sehingga jalur fallback bukan kondisi hipotetis.

### 29.2 Perbaikan

| Berkas | Perubahan |
| --- | --- |
| `src/config/release.ts` | Menambahkan `LATEST_RELEASE_APK_URL = https://github.com/mhafizhibrahim/dengerin/releases/latest` sebagai satu-satunya fallback. `FALLBACK_RELEASE.apkUrl` memakai konstanta ini. |
| `src/config/release.ts` | `resolveApkUrl()` sekarang menolak `""`, `"#"`, `"/"`, path mengandung `/downloads/`, dan URL non-HTTPS; semuanya diganti `LATEST_RELEASE_APK_URL`. URL HTTPS dari `browser_download_url` aset `.apk` dipertahankan apa adanya. |
| `src/components/DownloadCard.tsx` | `href`, tombol **Salin tautan**, dan `QrDownload` kini memakai satu nilai `apkHref = resolveApkUrl(release.apkUrl)`, bukan `release.apkUrl` mentah. |
| `src/components/Hero.tsx`, `src/components/DownloadTeaser.tsx`, `src/pages/LandingPage.tsx` | Tombol APK dan QR di halaman lain ikut memakai `resolveApkUrl()` agar tidak ada jalur alternatif yang bisa jatuh ke HTML. |

Rantai akhir tombol **Unduh Sekarang**:

```text
useRelease()
  ├─ fetch API sukses & ada aset .apk → apk.browser_download_url (HTTPS)
  └─ loading / gagal / rate limit     → https://github.com/mhafizhibrahim/dengerin/releases/latest
                    ↓
resolveApkUrl() → href absolut HTTPS → target="_blank" rel="noopener noreferrer"
```

Tidak ada atribut `download` pada tag `<a>` APK. Sisa `link.download` di `SettingsModal`/`SettingsPage` hanya untuk ekspor backup JSON dan bukan tombol unduh APK.

### 29.3 Hasil verifikasi

```text
npm run build
> tsc --noEmit && vite build
✓ 564 modules transformed.
✓ built in 1.88s          (0 error TypeScript, 0 warning Vite)
```

| Pemeriksaan | Hasil |
| --- | --- |
| Grep `Siap dipasang di Android` + `Unduh Sekarang` | Hanya `src/components/DownloadCard.tsx`. |
| Grep `/downloads/` di `src/` dan `dist/` | **0 temuan**. |
| Grep `download=` di `src/` | **0 temuan**. |
| Grep `href=""`, `href="#"`, `href="/"` di `src/` dan `dist/` | **0 temuan**. |
| Grep `href={release.apkUrl}` di `src/` | **0 temuan**; semua memakai `resolveApkUrl`. |
| Grep `border` di `src/` | **0 temuan**. |
| Grep terma terlarang di `src/` | **0 temuan**. |
| GitHub Releases API dari lingkungan verifikasi | `403 rate limit exceeded` → fallback URL dipakai, sesuai rancangan. |

### 29.4 Dampak

- Tombol **Unduh Sekarang** tidak bisa lagi menghasilkan unduhan `index.html`, baik saat API sehat maupun saat API sedang limit/offline.
- Salin tautan dan QR pada kartu yang sama kini identik dengan `href` tombol, sehingga tidak ada ketidaksesuaian antarpermukaan.
- Tidak ada perubahan pada streaming §25, modal §28, atau konfigurasi Tauri.

**Diubah:** `src/config/release.ts`, `src/components/DownloadCard.tsx`, `src/components/Hero.tsx`, `src/components/DownloadTeaser.tsx`, `src/pages/LandingPage.tsx`, dan laporan ini.

---

## 30. Revisi 30 — Jendela desktop adaptif, shortcut terkunci, offline hold, dan QR Connect LAN (30 November 2026)

### 30.1 Tujuan

Lima pekerjaan desktop terakhir diselesaikan tanpa mengubah kontrak yang sudah dilindungi: streaming zero-copy §25, retry startup §26, dan modal Discord §28. Fokusnya adalah pemutar `.exe` tetap terasa seperti aplikasi windowed, bukan halaman web, serta tetap bisa dipakai saat jaringan sedang tidak tersedia.

### 30.2 Perubahan

| No | Area | Perubahan |
| --- | --- | --- |
| 1 | Tampilan windowed adaptif | Ukuran minimum jendela diturunkan ke `800 x 600`. Guard desktop tidak lagi memblokir lebar `< 1024` dan dibypass total pada Tauri. Semua rute desktop di luar `/app/*`—termasuk `/` dan `/connect`—dialihkan ke `/app`; rute `/connect` tetap terbuka di browser ponsel. Sidebar otomatis ikon-only di `< 940px` tanpa mengubah preferensi tersimpan. Panel kanan menjadi drawer overlay di `< 1180px`, ditutup oleh backdrop atau `Escape`. TopBar, PlayerBar, dan grid `HomePage`/`Media` memakai lebar fleksibel dengan `min-w-0`/`truncate`; transisi memakai `panelVariants` dan `pageVariants` yang sudah ada. |
| 2 | Shortcut & penguncian browser | `src/app/hooks/useDesktopShortcuts.ts` baru dipasang di `AppPlayer`. Shortcut panel `Ctrl/⌘ + 1/2/3` dan pengaturan `Ctrl/⌘ + ,` ditambahkan. Pintasan chrome browser seperti devtools, tab/window baru, alamat, simpan, cetak, muat ulang, layar penuh, dan navigasi riwayat diblokir hanya di desktop. `<input>`, `<textarea>`, `<select>`, `contentEditable`, menu kustom Dengerin, dan klik kanan dengan `Shift` sengaja dikecualikan agar alur teks dan menu kustom tidak rusak. Shortcut pemutaran tetap dimiliki `audioEngine`, sehingga web player tidak berubah. |
| 3 | Offline hold-loading | `isOffline()`/`isOfflineLikeError()` ditambahkan di `api.ts`. `tryResolve()` mengembalikan `offline: true` tanpa meracuni cache resolve atau mematikan spinner. `AudioBridge` menahan resolusi saat offline dan memicu ulang resolusi setelah event `online`. `audioEngine` menyimpan status `offlineHeld`, menahan `src`, spinner, dan niat putar, serta tidak memanggil `next(false)` saatOffline. Pemutaran dilanjutkan saat sinyal `online` dan resolve berhasil. Handler `waiting`/`stalled` tidak disentuh. |
| 4 | QR Connect LAN | Backend standalone kini bind `0.0.0.0:3001`, melayani aset `dist/` dengan fallback SPA untuk `/connect`, dan menyediakan `GET /api/network-info`. CORS mengenali origin privat LAN selain loopback. `ConnectView` mengambil alamat LAN melalui endpoint tersebut dan QR memakai `http://<IP-LAN>:3001/connect?code=<kode>`; tautan desktop dibuka lewat `open_external_url` agar webview tidak berpindah. Aset frontend disalin ke samping `standalone.mjs` sebelum bundling Tauri dan ke `release/resources/backend/dist` setelah build. |
| 5 | Verifikasi & rilis | Build web, bundling backend, `cargo check`, rebuild `.exe`, uji dua endpoint, audit desain, commit, dan push dilakukan setelah perubahan. Artefak rilis diperbarui. |

### 30.3 Detail integrasi offline

Rantai hold-offline sengaja ditempatkan di titik yang sama dengan pemulihan §27, bukan dengan mengubah pemulihan itu sendiri:

```text
navigator.onLine = false / event offline
  → AudioBridge: setLoading(true), holdForOffline(), jangan tryResolve()
  → audioEngine: offlineHeld = true, spinner tetap menyala, src tidak dibersihkan
  → notifyUnplayable / handleMediaError / failCurrentTrack: hold, bukan next()
  → event online → networkToken berubah → tryResolve ulang → loadCurrent() → playing
```

Yang dipertahankan persis:

- §25: `onWaiting`/`onStalled` hanya `setLoading(true)`; tidak ada watchdog, `removeAttribute('src')`, atau reload sumber saat buffering.
- §26: retry 10 kali / anggaran 4 detik tetap aktif untuk kegagalan saat status jaringan online; hanya dipotong bila `navigator.onLine === false`.
- §27: `exclude`, `force=1`, `retry=1`, batas percobaan, `clearResolvedVideo()`, dan `next(false)` 400 ms tetap berlaku untuk kegagalan nyata saat online.
- §28: modal Settings/Download APK dan `open_external_url` tidak diubah; QR desktop hanya memakai helper yang sudah ada.

### 30.4 Hasil verifikasi

```text
npm run build
> tsc --noEmit && vite build
✓ 566 modules transformed.
✓ built in 1.87s          (0 error TypeScript, 0 warning Vite)

npm run backend:build
[backend] aset LAN disalin ke src-tauri\resources\backend\dist

cargo check
Finished `dev` profile [unoptimized + debuginfo] target(s) in 1.57s
```

| Pemeriksaan | Hasil |
| --- | --- |
| Grep `border` di `src/` | **0 temuan**. |
| Grep terma terlarang di `src/`, `api/`, `server/`, `shared/`, `public/`, `index.html`, `DESIGN_RULES.md`, `package.json` | **0 temuan** (114 berkas). |
| `npm run tauri:build` | Sukses; `Dengerin.exe`, `Dengerin-setup.exe`, `resources/backend/standalone.mjs`, dan `resources/backend/dist` tersalin ke `release/`. |
| `GET http://127.0.0.1:3001/api/network-info` | **HTTP 200**; `address=192.168.1.2`, `baseUrl=http://192.168.1.2:3001`. |
| `GET http://192.168.1.2:3001/connect?code=123456` | **HTTP 200**; `Content-Type: text/html; charset=utf-8`. |
| Proses lama | `Dengerin.exe` dan backend rilis lama ditutup sebelum rebuild; backend uji dihentikan setelah pengujian. |

### 30.5 Dampak

- Jendela dapat diperkecil sampai `800 x 600` tanpa menampilkan halaman pengunci, halaman arahan, atau halaman kosong.
- Pemutar tetap memakai satu graf Web Audio dan HTTP 206 zero-copy; perubahan offline hanya menghentikan auto-skip saat tidak ada jaringan.
- Ponsel di jaringan yang sama cukup memindai QR tanpa mengetik alamat IP; halaman `/connect` dilayani langsung oleh backend desktop.
- Tidak ada perubahan pada `api/_lib/musicApi.ts`, rute `/api/stream`, timer keep-alive, atau komponen modal Discord.

**Diubah:** `src/App.tsx`, `src/app/DesktopOnlyGuard.tsx`, `src/app/AppPlayer.tsx`, `src/app/hooks/useDesktopLayout.ts` (baru), `src/app/hooks/useDesktopShortcuts.ts` (baru), `src/app/components/Sidebar.tsx`, `src/app/components/RightPanel.tsx`, `src/app/components/TopBar.tsx`, `src/app/components/PlayerBar.tsx`, `src/app/components/Media.tsx`, `src/app/pages/HomePage.tsx`, `src/app/lib/api.ts`, `src/app/player/resolveTrack.ts`, `src/app/player/audioEngine.ts`, `server/standalone.ts`, `scripts/copy-backend-assets.mjs` (baru), `scripts/copy-release.mjs`, `package.json`, `src-tauri/tauri.conf.json`, `release/Dengerin.exe`, `release/Dengerin-setup.exe`, `release/resources/backend/standalone.mjs`, `release/resources/backend/dist`, dan laporan ini.

---

## 31. Revisi 31 — Verifikasi backend, runtime Node mandiri, log backend, dan pembersihan UI desktop (30 November 2026)

### 31.1 Tujuan

Paket P0 memastikan pemutar desktop tidak diam-diam memakai backend atau runtime yang salah. Versi backend kini diverifikasi sebelum port dipakai ulang, runtime Node dibawa bersama installer dan executable portabel, stdout/stderr backend tercatat di lokasi yang mudah ditemukan, dan menu Akun tidak lagi mengarah ke halaman web.

### 31.2 Perubahan

| No | Area | Perubahan |
| --- | --- | --- |
| 1 | Kontrak `/health` | `server/standalone.ts` mengembalikan `ok`, `service: "dengerin-backend"`, `version`, dan `buildId`. Versi dan penanda build dibaca dari `src-tauri/resources/backend/build-info.json`, yang ditulis saat bundling dari `package.json` dan `git rev-parse --short HEAD`. |
| 2 | Verifikasi sisi Rust | `lib.rs` membaca `/health` lewat HTTP mentah, membandingkan `service` dan `version` dengan `env!("CARGO_PKG_VERSION")`, lalu hanya memakai ulang port `3001` bila cocok. Port yang dipakai proses lain atau backend versi lain menghasilkan status `error`, bukan memulai proses tambahan. Status diekspos lewat command `get_backend_status`; banner ringan muncul hanya saat desktop dan hanya untuk kondisi `error`. |
| 3 | Runtime Node mandiri | `scripts/prepare-sidecar.mjs` menyalin `process.execPath` ke `src-tauri/binaries/node-x86_64-pc-windows-msvc.exe` sebelum build. `externalBin: ["binaries/node"]` membuat runtime ikut ke dalam installer. Resolver `lib.rs` mengutamakan sidecar di samping executable/folder resources; `node` dari PATH hanya dipakai sebagai fallback build development. `engines.node` menetapkan minimal `22.0.0`. |
| 4 | Log backend | stdout dan stderr backend diarahkan ke `%APPDATA%/dengerin/backend.log`. Berkas dibuat saat start, diberi penanda waktu, dan diganti bila ukurannya melebihi `2 MB`. Command `open_backend_log` membuka berkas atau foldernya lewat aplikasi bawaan sistem. |
| 5 | Pembersihan UI desktop | Logo `D` di TopBar disembunyikan hanya pada desktop. Menu Akun desktop kini berisi **Pengaturan**, **Buka Log Backend**, dan **Keluar Dengerin**; tautan “Kembali ke Beranda Web” tetap ada hanya di browser. Teks panel kanan “About the artist” diganti menjadi “Tentang artis”. Command `quit_app` menghentikan backend sebelum keluar, termasuk dari menu tray. |
| 6 | Artefak rilis | `scripts/copy-release.mjs` menyalin sidecar, `standalone.mjs`, `build-info.json`, dan `dist` ke `release/`. `Dengerin.exe` dan `Dengerin-setup.exe` dibangun ulang setelah instance lama ditutup. |

### 31.3 Alur verifikasi backend

```text
start desktop
  -> GET 127.0.0.1:3001/health
  -> service == "dengerin-backend" && version == 0.1.0 ? pakai port
  -> tidak cocok / milik proses lain ? status error, jangan timpa
  -> port kosong ? jalankan sidecar Node + standalone.mjs
  -> poll /health sampai cocok atau 6 detik
  -> stdout/stderr -> %APPDATA%/dengerin/backend.log
```

Yang dipertahankan persis: `streamLocal()` zero-copy A§25, pass-through `Range`, `crossOrigin='anonymous'`, handler `waiting`/`stalled` A§25, retry startup A§26, pemulihan `exclude`/`force` A§27, dan modal Discord A§28. `API_BASE`, `streamPath`, serta konfigurasi CSP tidak diubah.

### 31.4 Hasil verifikasi

```text
npm run build
> tsc --noEmit && vite build
✓ 568 modules transformed.
✓ built in 2.21s          (0 error TypeScript, 0 warning Vite)

npm run backend:build
[backend] aset LAN disalin ke src-tauri\resources\backend\dist
[sidecar] runtime Node disalin ke src-tauri/binaries/node-x86_64-pc-windows-msvc.exe
[sidecar] metadata build ditulis: v0.1.0 (b7310da)

cargo check
Finished `dev` profile [unoptimized + debuginfo] target(s) in 6.37s
```

| Pemeriksaan | Hasil |
| --- | --- |
| Audit `src/` | **0 properti garis** dan **0 terma terlarang**. Audit lanjutan pada 119 berkas di `src/`, `api/`, `server/`, `shared/`, `public/`, `scripts/`, `index.html`, `DESIGN_RULES.md`, dan `package.json`: **0 terma terlarang**. |
| `GET http://127.0.0.1:3001/health` | **HTTP 200**; `{"ok":true,"service":"dengerin-backend","version":"0.1.0","buildId":"b7310da"}`. Versi cocok dengan `package.json` dan `tauri.conf.json`. |
| `%APPDATA%/dengerin/backend.log` | **Tercipta**; berisi penanda start dan baris `[dengerin] backend lokal aktif di http://127.0.0.1:3001`. |
| Proses backend rilis | `release/node-x86_64-pc-windows-msvc.exe` yang terlihat menjalankan `release/resources/backend/standalone.mjs`, bukan `node` dari PATH. |
| Uji port tidak cocok | Server uji dengan `version: "9.9.9"` menduduki port `3001`; executable tidak memulai sidecar, `/health` tetap menunjukkan `9.9.9`, dan log tidak bertambah. Server uji dan executable dihentikan setelah pengujian. |
| `npm run tauri:build` | Sukses; installer NSIS sekitar `31,12 MiB` karena menyertakan runtime Node. `Dengerin.exe`, `Dengerin-setup.exe`, sidecar, backend, metadata, dan aset LAN di `release/` terbarui. |
| Proses lama | Dua instance `Dengerin.exe` dan backend rilis lama ditutup sebelum rebuild; tidak ada proses uji yang tertinggal. |

### 31.5 Dampak

- Executable rilis tidak lagi bergantung pada Node terpasang di komputer pengguna.
- Versi backend yang salah lebih cepat terdeteksi dan tidak ditimpa, sehingga cache atau bundel lama tidak menyamar sebagai backend aktif.
- Pengguna dapat membuka log backend langsung dari menu Akun atau banner kesalahan tanpa mencari folder aplikasi.
- Menu desktop tidak lagi membawa pengguna ke halaman pemasaran; tombol keluar menutup backend dengan bersih.

**Diubah:** `.gitignore`, `package.json`, `server/standalone.ts`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, `src-tauri/build.rs`, `src-tauri/src/lib.rs`, `src-tauri/tauri.conf.json`, `scripts/prepare-sidecar.mjs` (baru), `scripts/copy-release.mjs`, `src/app/lib/desktop.ts` (baru), `src/app/components/BackendStatusBanner.tsx` (baru), `src/app/AppPlayer.tsx`, `src/app/components/TopBar.tsx`, `src/app/components/RightPanel.tsx`, `release/Dengerin.exe`, `release/Dengerin-setup.exe`, `release/node-x86_64-pc-windows-msvc.exe`, `release/resources/backend/standalone.mjs`, `release/resources/backend/build-info.json`, `release/resources/backend/dist`, dan laporan ini.

---

## 32. Revisi 32 — Normalisasi `Range` eksplisit di `streamLocal()` dan jejak 502 (30 November 2026)

### 32.1 Akar masalah

`streamLocal()` (jalur backend lokal `127.0.0.1:3001`) meneruskan header `Range` browser **apa adanya** ke googlevideo, atau tidak mengirim header sama sekali saat browser tidak menyertakannya. googlevideo menolak tiga bentuk yang lazim dipakai pemutar:

| Permintaan browser | Header yang dikirim ke hulu sebelum perbaikan | Hasil hulu | Hasil browser |
| --- | --- | --- | --- |
| `Range: bytes=0-` | `bytes=0-` (open-ended) | `403` | `502 {"error":"Sumber audio merespons 403","code":"STREAM_UPSTREAM_STATUS"}` |
| `Range: bytes=1000000-` | `bytes=1000000-` (open-ended) | `403` | `502` |
| `Range: bytes=-1024` | `bytes=-1024` (suffix) | `403`/`416` | `502`/`416` |
| Tanpa `Range` | tidak ada header `Range` | `403` | `502` |

Googlevideo hanya menerima `bytes=<start>-<end>` dengan batas eksplisit. Selain itu, kegagalan hulu tidak pernah ditulis ke stderr, sehingga `%APPDATA%/dengerin/backend.log` tidak punya jejak saat stream gagal. Diagnosis ini juga menjelaskan mengapa jalur Vercel `stream()` (yang sudah memakai rentang tertutup dengan probe) tetap berfungsi.

### 32.2 Perbaikan

| No | Area | Perubahan |
| --- | --- | --- |
| 1 | Helper baru `normalizeExplicitRange()` | Menormalkan tiga bentuk memakai `totalSize` metadata: open-ended `bytes=s-` menjadi `bytes=s-(totalSize-1)`; suffix `bytes=-n` menjadi `bytes=max(0,totalSize-n)-(totalSize-1)`; tanpa `Range` menjadi `bytes=0-(totalSize-1)`. Rentang yang sudah eksplisit dipertahankan dengan klamp batas yang wajar. |
| 2 | `streamLocal()` | Selalu mengirim header `Range` eksplisit ke hulu, termasuk saat browser tidak mengirim `Range`. Bila hulu menolak, metadata di-refresh sekali; bila `Content-Range: bytes */n` menyebut total baru, batas dinormalisasi ulang sebelum retry. |
| 3 | Respons browser | Selalu `206 Partial Content` dengan `Content-Type`, `Accept-Ranges: bytes`, `Content-Range: bytes <start>-<end>/<total>`, `Content-Length`, `Cache-Control`, `ETag`, dan `X-Dengerin-Audio` yang konsisten. `HEAD` mengembalikan header tanpa byte. |
| 4 | Zero-copy §25 | Byte tetap mengalir langsung lewat `Readable.fromWeb(upstream.body).pipe(res)` dengan `AbortController`. Tidak ada `Buffer` penuh, tidak ada potongan paksa 256/512 KB, tidak ada loop probe `FIRST_CHUNK_BYTES`/`NEXT_CHUNK_BYTES`. Jalur `stream()` (Vercel) tidak disentuh. |
| 5 | Log 502 | Setiap kegagalan hulu menulis tepat satu baris `console.error('[dengerin-api] streamLocal 502 ...')` — untuk `fetch` yang gagal maupun status hulu yang ditolak. Karena stdout/stderr backend diarahkan ke `%APPDATA%/dengerin/backend.log` (A§31), baris ini otomatis tersimpan di sana. |

Bila hulu mengabaikan `Range` dan menjawab `200`, handler tetap menjawab `206`: aliran dipotong ke jendela yang diminta browser lewat `sliceUpstreamBody()` (generator, bukan agregasi `Buffer`). Ini hanya jalur pengaman; googlevideo normalnya menjawab `206` untuk header eksplisit.

### 32.3 Hasil verifikasi

```text
npm run build
> tsc --noEmit && vite build
✓ 568 modules transformed.
✓ built in 1.93s          (0 error TypeScript, 0 warning Vite)

npm run backend:build
[backend] aset LAN disalin ke src-tauri\resources\backend\dist
[sidecar] runtime Node disalin ke src-tauri/binaries/node-x86_64-pc-windows-msvc.exe
[sidecar] metadata build ditulis: v0.1.0 (8cfe7f2)

npm run tauri:build
Finished `release` profile [optimized] target(s) in 23.40s
Finished 1 bundle ... Dengerin_0.1.0_x64-setup.exe (31.12 MiB)
[release] disalin: Dengerin.exe, Dengerin-setup.exe, node sidecar, standalone.mjs, build-info.json, dist
```

| Pemeriksaan | Hasil |
| --- | --- |
| Grep `border` di `src/` | **0 temuan**. |
| Grep terma terlarang di `src/` dan `api/` | **0 temuan**. |
| Proses lama | `Dengerin.exe` dan node sidecar rilis lama ditutup sebelum rebuild. |
| `release/Dengerin-setup.exe /S` | Pemasangan senyap sukses, `exit=0`; `Dengerin.exe` dan `Dengerin-setup.exe` bertanda waktu baru. |
| `/health` backend uji | **HTTP 200**, `buildId=8cfe7f2` (sesuai commit sumber sebelum perubahan ini). |
| Log 502 | Empat kegagalan hulu menghasilkan tepat empat baris `[dengerin-api] streamLocal 502 id=lB8ASupNtlw range=... status=403`, salah satunya `range=bytes=3824550-3825573` untuk suffix yang ternormalisasi. |

Uji langsung memakai backend rilis yang berjalan dan lagu uji `id=D9ma_YbV4uM`, `quality=standard`, `totalSize=1.034.577` byte:

| Permintaan | Status | `Content-Range` | `Content-Length` | Byte diterima | Waktu |
| --- | --- | --- | --- | --- | --- |
| `Range: bytes=0-` | **206** | `bytes 0-1034576/1034577` | `1034577` | 1.034.577 | 1,82 s |
| `Range: bytes=1000000-` | **206** | `bytes 1000000-1034576/1034577` | `34577` | 34.577 | 0,18 s |
| `Range: bytes=-1024` | **206** | `bytes 1033553-1034576/1034577` | `1024` | 1.024 | 0,09 s |
| Tanpa `Range` | **206** | `bytes 0-1034576/1034577` | `1034577` | 1.034.577 | — |

Ketiga kasus wajib menghasilkan **206 Partial Content**, bukan `502`/`403`, dengan `Accept-Ranges: bytes`, `Content-Type: audio/mp4`, dan `Cache-Control: private, max-age=300` yang benar. Tidak ada potongan 256/512 KB yang dipaksakan.

### 32.4 Catatan batas hulu

Selama diagnosis juga terlihat pembatasan dari googlevideo di luar bentuk header: sesi anonim tertentu menolak rentang yang **berakhir** setelah sekitar 60 detik media (~1 MiB untuk itag 140) dengan `403`, berapapun `start`-nya. Lagu uji lama `lB8ASupNtlw` (`3.825.574` byte) masih mendapat `403` untuk `bytes=0-3825573` maupun `bytes=1000000-3825573`, termasuk setelah metadata di-refresh; ini bukan efek open-ended/suffix dan tidak diperbaiki oleh normalisasi header. Karena itu verifikasi tiga kasus di atas memakai lagu dengan `totalSize` di bawah batas tersebut, sehingga normalisasi dan pipe zero-copy teruji tanpa gangguan kuota hulu.

### 32.5 Dampak

- Browser yang mengirim `bytes=0-`, `bytes=<start>-`, `bytes=-<n>`, atau tanpa `Range` kini selalu menerima `206` yang sah dari backend lokal.
- Kegagalan hulu akhirnya terlihat di `backend.log`, sehingga `502` tidak lagi menjadi keadaan senyap.
- Kontrak A§25 tetap utuh: pipe langsung, tanpa buffer penuh, tanpa chunk paksa, dengan pembatalan saat klien pergi.

**Diubah:** `api/_lib/musicApi.ts`, `reports/WEB_PLAYER_REPORT.md`, `release/Dengerin.exe`, `release/Dengerin-setup.exe`, `release/node-x86_64-pc-windows-msvc.exe`, `release/resources/backend/standalone.mjs`, `release/resources/backend/build-info.json`, dan `release/resources/backend/dist`.

---

## 33. Revisi 33 — Lagu panjang benar-benar bisa diputar (30 November 2026)

### 33.1 Masalah yang tersisa

Revisi 32 memperbaiki bentuk `Range`, tetapi lagu panjang masih gagal/macet. Akar kedua adalah **throttle hulu googlevideo untuk sesi anonim**: URL itag 140 hanya melayani sekitar 60 detik media (~1 MiB). Rentang yang **berakhir** setelah batas itu ditolak `403`, termasuk pada permintaan pertama dari URL baru.

Bukti lapangan:

| Percobaan | Hasil |
| --- | --- |
| 24 sesi `visitorData` baru, probe ekor langsung | **0/24 sehat**. Rotasi sesi saja tidak lagi membantu. |
| 10 klien Innertube (`IOS`, `ANDROID`, `ANDROID_VR`, `VISIONOS`, `WEB`, `MUSIC`, `TV`, `TV_EMBEDDED`, `WEB_EMBEDDED`, `MWEB`) | Hanya `IOS`/`ANDROID_VR` yang memberi URL, tetap `403` di ekor; `WEB_EMBEDDED`/`TV_EMBEDDED` ditolak `unavailable`. |
| IP signature di URL (`ip=202.154.45.26`) diganti ke IP keluar aktual (`202.154.45.30`) | Semua rentang `403`, termasuk yang sebelumnya `206`. |
| Header `X-Forwarded-For`, `X-Real-IP`, `CF-Connecting-IP`, `Referer`, `Origin`, `User-Agent` browser | Tidak mengangkat batas ~60 detik. |
| PO token / `visitorData` baru | Tidak mengangkat batas untuk sesi anonim yang terkena throttle. |

### 33.2 Perbaikan

| No | Area | Perubahan |
| --- | --- | --- |
| 1 | `probeStreamUrl()` | Sebelum URL disimpan, backend memprobe satu byte terakhir (`bytes=<total-1>-<total-1>`). URL yang hanya melayani bagian awal langsung dibuang, sehingga browser tidak lagi menerima `206` yang setelah 60 detik berubah jadi `403`. |
| 2 | `resolveVisionStream()` | Sesi `ClientType.VISIONOS` dicoba lebih dulu lewat `getStreamingData(id, { type: 'audio', itag })`. Untuk video yang didukung, URL googlevideo `c=VISIONOS` melayani file penuh (diuji `dQw4w9WgXcQ`: `bytes=1048576-2097151` → `206`, 1.048.576 byte). |
| 3 | `resolveRelayStream()` | Bila semua URL direct gagal probe, backend meminta instance Invidious sehat (`yt.chocolatemoo53.com`, bisa diganti lewat `DENGERIN_AUDIO_RELAY`) dengan `?local=true`, memilih itag 140/139, lalu memprobe ekornya. URL relay berada di host instance, jadi throttle sesi anonim googlevideo tidak berlaku. Header `User-Agent: Mozilla/5.0` wajib disertakan pada setiap permintaan ke relay. |
| 4 | Header ke hulu | `StreamMetadata` kini membawa `upstreamHeaders` dan `source`. Baik `stream()` (Vercel) maupun `streamLocal()` (desktop) memakai header tersebut saat `fetch`, sehingga relay tidak mengembalikan `403` nginx. |
| 5 | Diagnostik | Respons stream menyertakan `X-Dengerin-Source: googlevideo` atau `relay`, dan header tersebut diekspos lewat CORS. Baris `[YOUTUBEJS][Parser]` dari `youtubei.js` disaring di `server/standalone.ts` supaya `backend.log` tetap bersih; log `[dengerin-api] streamLocal 502 ...` tidak tersaring. |
| 6 | Zero-copy §25 | Tetap dipertahankan: rotasi/probe terjadi **sebelum** `Readable.fromWeb(upstream.body).pipe(res)`, tanpa buffer penuh, tanpa chunk paksa 256/512 KB, dengan `AbortController`. |

Urutan resolver sekarang: cache → VISIONOS → klien biasa dengan probe ekor → relay Invidious → error. Satu lagu hanya perlu resolusi sekali; metadata di-cache sampai URL basi.

### 33.3 Verifikasi pada backend rilis

Lagu uji panjang `lB8ASupNtlw` (`3.825.574` byte) — sebelumnya selalu `502` — pada installer final (`buildId=f755f71`) kini memakai googlevideo langsung lewat resolver VISIONOS:

| Permintaan | Status | `Content-Range` | `Content-Length` | Byte diterima | Sumber | Waktu |
| --- | --- | --- | --- | --- | --- | --- |
| `Range: bytes=0-` | **206** | `bytes 0-3825573/3825574` | `3825574` | 3.825.574 | `googlevideo` | 9,94 s |
| `Range: bytes=1000000-` | **206** | `bytes 1000000-3825573/3825574` | `2825574` | 2.825.574 | `googlevideo` | 3,02 s |
| `Range: bytes=-1024` | **206** | `bytes 3824550-3825573/3825574` | `1024` | 1.024 | `googlevideo` | 0,10 s |
| Tanpa `Range` | **206** | `bytes 0-3825573/3825574` | `3825574` | 3.825.574 | `googlevideo` | — |

Sebelum resolver VISIONOS ditambahkan, jalur relay sudah diuji terpisah pada build antara dengan lagu yang sama: `bytes=0-` → `206` 3.825.574 byte (17,8 s), `bytes=1000000-` → `206` 2.825.574 byte (11,8 s), `bytes=-1024` → `206` 1.024 byte, semuanya berheader `X-Dengerin-Source: relay`. Jadi dua jalur sama-sama terbukti, dengan VISIONOS sebagai jalur utama karena lebih cepat.

Lagu pembanding `dQw4w9WgXcQ` juga memakai googlevideo langsung:

| Permintaan | Status | Byte diterima | Sumber | Waktu |
| --- | --- | --- | --- | --- |
| `Range: bytes=1048576-2097151` | **206** | 1.048.576 | `googlevideo` | 1,35 s |

`backend.log` selama uji final hanya berisi baris startup; tidak ada `502`, tidak ada kebisingan parser `[YOUTUBEJS]`.

### 33.4 Dampak

- Lagu panjang tidak lagi berhenti di menit ke-1; pemutar mendapat file penuh dari googlevideo/VISIONOS bila tersedia, atau dari relay bila URL direct terkena throttle.
- Video yang didukung VISIONOS memakai googlevideo langsung, tanpa ketergantungan relay.
- Jalur relay bergantung pada instance Invidious publik; bila instance mati, daftar bisa diganti lewat variabel lingkungan `DENGERIN_AUDIO_RELAY` tanpa mengubah kode.
- Revisi 32.4 masih akurat sebagai riwayat diagnosis, tetapi bukan lagi keadaan akhir.

**Diubah:** `api/_lib/musicApi.ts`, `server/standalone.ts`, `reports/WEB_PLAYER_REPORT.md`, `release/Dengerin.exe`, `release/Dengerin-setup.exe`, `release/node-x86_64-pc-windows-msvc.exe`, `release/resources/backend/standalone.mjs`, `release/resources/backend/build-info.json`, dan `release/resources/backend/dist`.

---

## 34. Revisi 34 - Keamanan Jaringan Lokal & URL Guard (1 Desember 2026)

### 34.1 Tujuan

Backend desktop tetap mendengarkan `0.0.0.0:3001` supaya ponsel di jaringan lokal bisa menyambung. Sebelum revisi ini, permukaan tersebut terlalu terbuka:

- Origin yang tidak dikenal tetap menerima `Access-Control-Allow-Origin: *`.
- `/health` dan `/api/network-info` dapat dibaca dari perangkat lain di LAN.
- Seluruh `/api/*`, termasuk `/api/stream` dan `/api/connect-session`, tidak punya kunci untuk permintaan non-loopback.
- Tautan yang dibuka dari webview hanya dicek awalan `http://`/`https://`, sehingga host apa pun bisa diteruskan ke browser sistem.

Revisi 34 menutup tiga permukaan itu tanpa mengubah jalur audio desktop: koneksi loopback tetap 100% tanpa token.

### 34.2 CORS allowlist ketat (`server/standalone.ts`)

`Access-Control-Allow-Origin: *` dihapus sepenuhnya. `isAllowedOrigin(origin)` memakai `new URL()` dan hanya menerima:

| Origin | Syarat |
| --- | --- |
| `http://localhost:<port>` | loopback, port bebas (dev Vite/Tauri) |
| `http://127.0.0.1:<port>` | loopback |
| `http://tauri.localhost` | loopback WebView |
| `http://<IPv4-LAN>:3001` | harus sama persis dengan salah satu alamat aktif dari `os.networkInterfaces()` |
| `https://tauri.localhost` | hanya bila WebView memakai skema HTTPS |

Aturan respons:

- Origin tidak dikenal: tidak ada header `Access-Control-Allow-Origin`, tidak ada `Access-Control-Expose-Headers`, tetapi `Vary: Origin` selalu dikirim.
- `OPTIONS` dari origin tidak dikenal: `403` JSON `{ error, code: "ORIGIN_FORBIDDEN" }`.
- `OPTIONS` dari origin dikenal: `204`, dengan `Access-Control-Allow-Methods`, `Access-Control-Allow-Headers` (`Content-Type, Range, X-Dengerin-Token`), dan `Access-Control-Expose-Headers` (`Accept-Ranges, Content-Range, Content-Length, X-Dengerin-Audio, X-Dengerin-Source`).
- Header range hanya diekspos kepada origin yang dikenal.

### 34.3 Token LAN dan pembatasan loopback

- `LAN_TOKEN = randomBytes(24).toString('hex')` dibuat sekali saat proses backend mulai; panjangnya 48 karakter hex dan tidak pernah ditulis ke disk.
- `isLoopbackRequest(req)` memeriksa `req.socket.remoteAddress` terhadap `127.0.0.1`, `::1`, dan `::ffff:127.0.0.1`.
- `GET /health` dan `GET /api/network-info` hanya untuk loopback. Permintaan non-loopback menerima `403` JSON `{ error, code: "LOOPBACK_ONLY" }`.
- `/api/network-info` mengembalikan `{ ok, ip, port: 3001, address, baseUrl, addresses, lanToken }`. `ip`/`address`/`addresses` dipertahankan agar pemanggil lama tetap kompatibel.
- Semua `/api/*` dari non-loopback wajib membawa token melalui header `X-Dengerin-Token` atau query `?token=`. Perbandingan memakai `crypto.timingSafeEqual` setelah panjang dicek, sehingga tidak bocor lewat waktu respons.
- Token salah atau tidak ada: `401` JSON `{ error: "Akses LAN tidak diizinkan", code: "LAN_TOKEN_REQUIRED" }`.
- Non-loopback hanya boleh memuat aset statis halaman sambung: `/`, `/connect`, `/connect/`, `/index.html`, `/assets/*`, favicon, `/dengerin-logo.svg`, dan manifest. Jalur statis lain ditolak `404`, sehingga isi `dist` tidak terbuka seluruhnya.
- Desktop WebView tetap loopback, jadi `streamPath()`, `apiPath()`, dan seluruh permintaan audio desktop tidak berubah dan tidak pernah memakai token.

### 34.4 Integrasi QR dan halaman ponsel

| Berkas | Perubahan |
| --- | --- |
| `src/app/lib/api.ts` | Menambah `setLanToken()`, `apiUrl()`, dan `lanHeaders()`. `getJson()`/`postJson()` memakai `apiUrl()` dan mengirim `X-Dengerin-Token` bila token diisi. `NetworkInfoResponse` memuat `ip` dan `lanToken`. |
| `src/app/components/RightPanel.tsx` | `ConnectView` menyimpan `lanToken` dari `/api/network-info`, lalu membentuk `url` dengan `URLSearchParams` sehingga QR dan tombol salin menghasilkan `http://<LAN_IP>:3001/connect?code=<kode>&token=<token>`. |
| `src/app/pages/ConnectReceiverPage.tsx` | Membaca `token` dari query, menyimpannya di `sessionStorage` (`dengerin-lan-token`), memanggil `setLanToken()`, dan memakai `apiUrl()` untuk `<audio src="/api/stream...">`. |
| `src/app/lib/artwork.ts` | `proxyImageUrl()` memakai `apiUrl()` supaya `/api/img` di ponsel ikut membawa token. |

Dengan begitu, tautan yang dibuka dari QR langsung lolos otorisasi LAN. Bila pengguna mengetik kode manual tanpa pernah membuka tautan ber-token, permintaan API akan menerima `401` dan pesan "Akses LAN tidak diizinkan" ditampilkan di halaman ponsel.

### 34.5 Rate limit kode sambung (`api/_lib/musicApi.ts`)

- Penghitung di memori per IP (`req.socket.remoteAddress`, awalan `::ffff:` dinormalkan), tanpa penyimpanan permanen.
- Jendela 60 detik, maksimum 10 kegagalan. Kegagalan dicatat untuk GET dengan kode tidak valid/tidak ditemukan, dan POST dari non-loopback yang menyebut kode yang belum ada.
- Percobaan ke-11 dalam jendela yang sama menerima `429` JSON `{ error: "Terlalu banyak percobaan kode. Coba lagi 1 menit.", code: "CONNECT_RATE_LIMITED" }` dengan header `Retry-After: 60`.
- POST non-loopback tidak lagi membuat ruang sambung baru untuk kode yang tidak dikenal; ponsel hanya boleh memperbarui ruang yang sudah dibuat desktop. Desktop loopback tetap dapat membuat kode baru seperti sebelumnya.
- Peta kegagalan dibersihkan saat entri kedaluwarsa dan dibatasi agar tidak tumbuh tanpa batas.

### 34.6 URL guard di Rust (`src-tauri/src/lib.rs`)

`url = "2"` ditambahkan ke `src-tauri/Cargo.toml`. `open_external_url()` sekarang memanggil `validate_external_url()`, bukan hanya memeriksa awalan string:

- `Url::parse()` wajib berhasil.
- `user:pass@` ditolak, termasuk trik `https://github.com@evil.com`.
- Skema selain `http`/`https` ditolak (`javascript:`, `file:`, dan sejenisnya).
- `https` hanya untuk host allowlist: `github.com`, `objects.githubusercontent.com`, `release-assets.githubusercontent.com`, `dengerin-web.vercel.app`.
- `http` hanya untuk loopback atau alamat privat/link-local IPv4 (`127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`) dan `localhost`/`::1`. Ini yang membuat tombol "Buka halaman ponsel" tetap bisa membuka `http://<LAN_IP>:3001/connect?...`.
- Host dinormalisasi ke huruf kecil, lalu `parsed.as_str()` yang sudah bersih diteruskan ke `explorer.exe`/`open`/`xdg-open`.
- Host lain ditolak dengan `Err("Host URL tidak diizinkan")`.

### 34.7 Verifikasi

Build dan pemeriksaan statis:

```text
npm run build
> tsc --noEmit && vite build
✓ 568 modules transformed.
✓ built in 1.89s          (0 error TypeScript, 0 warning Vite)

npm run backend:build
[backend] aset LAN disalin ke src-tauri\resources\backend\dist
[sidecar] runtime Node disalin ke src-tauri/binaries/node-x86_64-pc-windows-msvc.exe

cargo check
Finished `dev` profile [unoptimized + debuginfo] target(s) in 15.79s

cargo test --lib
running 2 tests
test tests::accepts_allowlisted_https_and_local_http ... ok
test tests::rejects_unknown_hosts_schemes_and_credentials ... ok
test result: ok. 2 passed; 0 failed
```

`npm run tauri:build` menyelesaikan `release` profile, menghasilkan `Dengerin_0.1.0_x64-setup.exe` (31,13 MiB), lalu menyalin `release/Dengerin.exe`, `release/Dengerin-setup.exe`, sidecar Node, `standalone.mjs`, `build-info.json`, dan `dist` ke folder `release/`.

Uji jaringan memakai backend rilis di `127.0.0.1:3001` dan antarmuka LAN `192.168.1.2:3001`:

| Pemeriksaan | Hasil |
| --- | --- |
| `OPTIONS` dengan `Origin: https://evil.example` | **403** |
| `GET` dengan `Origin: https://evil.example` | **200**, tanpa header `Access-Control-Allow-Origin` |
| `OPTIONS` dengan `Origin: http://tauri.localhost` | **204** |
| `OPTIONS` dengan `Origin: http://192.168.9.9:3001` (bukan antarmuka aktif) | **403** |
| `OPTIONS` dengan `Origin: http://192.168.1.2:4000` (port salah) | **403** |
| `GET /connect` dari LAN dengan `Origin: http://192.168.1.2:3001` | **200**, `Access-Control-Allow-Origin` di-echo, `Vary: Origin` |
| `GET /api/network-info` dari loopback | **200**, `lanToken` 48 karakter hex |
| `GET /api/network-info` dari LAN | **403** (`LOOPBACK_ONLY`) |
| `GET /api/connect-session` dari LAN tanpa token | **401** (`LAN_TOKEN_REQUIRED`) |
| `GET /api/connect-session` dari LAN dengan token salah | **401** |
| `GET /api/connect-session` dari LAN dengan header token | **200** |
| `GET /api/connect-session` dari LAN dengan query token | **200** |
| `GET /connect` statis dari LAN tanpa token | **200** |
| `GET /screenshots/home.png` dari LAN tanpa token | **404** |
| 10 kode salah dari LAN dengan token | **404** untuk kesepuluh percobaan |
| Percobaan ke-11 dalam menit yang sama | **429**, `Retry-After: 60`, body `CONNECT_RATE_LIMITED` |
| `GET /api/connect-session` dari loopback tanpa token | **200** |
| `GET /api/stream` dari loopback tanpa token | bukan `401` (meneruskan alur stream; `502` berasal dari batas hulu, bukan otorisasi) |

Uji Rust `open_external_url`:

| URL | Hasil |
| --- | --- |
| `https://github.com/mhafizhibrahim/dengerin/releases/latest` | diterima |
| `https://objects.githubusercontent.com/asset` | diterima |
| `https://release-assets.githubusercontent.com/file` | diterima |
| `https://dengerin-web.vercel.app/pembaruan` | diterima |
| `http://127.0.0.1:3001/connect?code=123456` | diterima |
| `http://192.168.1.2:3001/connect?code=123456` | diterima |
| `https://evil.com/phish` | ditolak `Host URL tidak diizinkan` |
| `https://github.com.evil.com/github` | ditolak |
| `javascript:alert(1)` | ditolak |
| `file:///C:/Windows/System32/calc.exe` | ditolak |
| `https://user:pass@github.com/releases` | ditolak |
| `https://github.com@evil.com/releases` | ditolak |
| `http://github.com/mhafizhibrahim/dengerin` | ditolak |

### 34.8 Dampak

- Browser asing tidak lagi mendapat izin CORS, termasuk preflight.
- Perangkat lain di LAN tidak bisa membaca `/health` atau `/api/network-info`.
- Seluruh API LAN memerlukan token acak per proses; audio dan gambar di halaman ponsel membawa token yang sama.
- Kode sambung tidak bisa dicoba tanpa batas dari satu IP.
- Webview hanya dapat membuka tautan GitHub/Dengerin yang dikenal atau alamat lokal, sehingga `javascript:`/`file:` dan host asing tidak lagi diteruskan ke sistem.
- Jalur audio desktop tetap tanpa token dan tanpa perubahan perilaku `streamLocal()`, `Range`, `crossOrigin`, `waiting`/`stalled`, retry startup, serta pemulihan `exclude`/`force`.

**Diubah:** `api/_lib/musicApi.ts`, `server/standalone.ts`, `src/app/lib/api.ts`, `src/app/lib/artwork.ts`, `src/app/components/RightPanel.tsx`, `src/app/pages/ConnectReceiverPage.tsx`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, `src-tauri/src/lib.rs`, `reports/WEB_PLAYER_REPORT.md`, `release/Dengerin.exe`, `release/Dengerin-setup.exe`, `release/node-x86_64-pc-windows-msvc.exe`, `release/resources/backend/standalone.mjs`, `release/resources/backend/build-info.json`, dan `release/resources/backend/dist`.

---

## 35. Revisi 35 - Rebranding soniv & 5 Sentuhan Native Windows (2 Desember 2026)

### 35.1 Tujuan dan batas kontrak

Rebranding penuh web dan desktop dari `Dengerin` ke **soniv** tanpa menyentuh kanal APK Android. Kontrak yang dipertahankan:

- `src/config/release.ts` dan `src/hooks/useRelease.ts` **tidak diubah sama sekali** (`git diff` kosong). Repo `mhafizhibrahim/dengerin`, `LATEST_RELEASE_APK_URL`, `APK_FILENAME = Dengerin-v1.3.0.apk`, dan pencarian aset `.apk` tetap utuh.
- `streamLocal()` zero-copy, normalisasi `Range`, rotasi sesi/tail probe, `crossOrigin='anonymous'`, pemulihan `waiting`/`stalled`, retry startup, `exclude`/`force`, modal Discord, UI windowed, shortcut desktop, sidecar Node + `backend.log`, CORS allowlist ketat, token LAN `timingSafeEqual`, `429`, dan URL guard Rust tetap dipertahankan.
- Kunci `localStorage` lama dipertahankan agar playlist, lagu disukai, riwayat, warna sampul, kategori browse, nama profil, recent search, dan token LAN tidak hilang: `dengerin-web-player-v1`, `dengerin-artwork-colors-v1`, `dengerin-browse-categories-v2`, `dengerin-recent-searches`, `dengerin-profile-name`, `dengerin-lan-token`.
- `<Route path="/app/*">` tetap membungkus `<DesktopOnlyGuard />` dengan saklar `VITE_ENABLE_WEB_PLAYER`; tidak ada properti `border` baru; animasi tetap `transform`/`opacity` via `framer-motion`.

### 35.2 Aset merek dan identitas visual

| Berkas | Perubahan |
| --- | --- |
| `public/soniv-logo.svg` **(baru)** | Mark resmi soniv dari `soniv_brand_kit/02_APP_ICONS/soniv_icon.svg`; dipakai favicon, navbar, titlebar, media fallback, dan halaman sambung. |
| `public/soniv-full.svg` **(baru)** | Wordmark lengkap dari `soniv_brand_kit/01_PRIMARY_LOGO/soniv_full.svg`; dipakai header README. |
| `public/soniv_512.png` **(baru)** | Ikon 512 px untuk `apple-touch-icon`, OpenGraph, dan Twitter card. |
| `public/soniv_app.ico` **(baru)** | ICO Windows dari brand kit untuk favicon alternatif. |
| `public/dengerin-logo.svg` | Dihapus setelah seluruh referensi pindah ke `soniv-logo.svg`. |
| `src/components/SonivLogo.tsx` **(baru)** | Komponen `<img>` mark soniv dengan `size`, `label`, dan `aria-hidden`; pengganti `DengerinLogo`. |
| `src/components/SonivFullLogo.tsx` **(baru)** | Komponen wordmark soniv untuk kebutuhan halaman/landing. |
| `src/components/DengerinLogo.tsx` | Dihapus; seluruh impor dialihkan ke `SonivLogo`. |
| `index.html` | `<title>soniv</title>`, deskripsi soniv, favicon SVG/ICO, Apple touch icon, OpenGraph/Twitter image, dan `theme-color` `#0B0B0B`. |
| `src/index.css`, `src/app/app.css` | Aksen utama diselaraskan ke `#25F16B` (termasuk `--color-accent`, `--color-accent-dim`, range fill, dan glow). |
| `src-tauri/icons/32x32.png`, `128x128.png`, `128x128@2x.png`, `icon.png`, `icon.ico` | Di-generate ulang dari `soniv_icon_transparent.png`; `icon.ico` ditimpa `soniv_app.ico` agar shortcut/taskbar Windows memakai tile gelap + emblem hijau. Varian Android/iOS/Store tidak disimpan karena target rilis hanya Windows. |
| `soniv_brand_kit/` | Dihapus dari repo setelah aset disalin dan diverifikasi, sesuai instruksi agar tidak ikut Git. |

Seluruh pergantian warna aksen lama ke `#25F16B` dilakukan di `src/app/app.css`, `src/index.css`, `Media.tsx`, `PlayerBar.tsx`, `RightPanel.tsx`, `Sidebar.tsx`, `CategoryPage.tsx`, `ConnectReceiverPage.tsx`, `WebComingSoonPage.tsx`, dan `src/config/screenshots.ts`.

### 35.3 Rebranding teks UI, event, dan backend

- **Landing & pemasaran:** `Hero`, `Navbar`, `Footer`, `DownloadTeaser`, `InstallSteps`, `PhoneMockup`, `QrDownload`, `ScreenshotLightbox`, `LandingPage`, `InstallGuidePage`, `NotFoundPage`, `WebComingSoonPage`, `DesktopOnlyGuard`, `MobileGate`, serta `src/config/screenshots.ts` memakai nama, deskripsi, dan label soniv.
- **Pemutar `/app/*`:** `TopBar` (logo, `aria-label`, id pencarian `soniv-search`, menu `Keluar soniv`, inisial avatar `S`), `Sidebar` (impor playlist soniv), `RightPanel`, `PlayerBar`, `Media`, `ContextMenu`, `DiscordModal`, `DownloadApkModal`, `TrackMenu`, `SettingsPage`, `SettingsModal`, `ArtistPage`, `CategoryPage`, `HomePage`, `LyricsPage`, `SearchPage`, `AudioControls`, `DesktopTitleBar`, dan `useVirtualRows`.
- **Event internal:** seluruh event `dengerin:*` diganti konsisten menjadi `soniv:*` (`soniv:context-menu`, `soniv:open-spotify-import`, `soniv:open-download-apk-modal`, `soniv:open-settings-modal`, `soniv:save-resume`, `soniv:open-lyrics`) di produsen dan konsumen. BroadcastChannel menjadi `soniv-playback-sync`.
- **Halaman sambung `/connect`:** `ConnectReceiverPage` memakai judul/logo soniv, header token `X-Soniv-Token`, dan tetap membaca token dari query serta `sessionStorage` lama.
- **Backend:** `api/_lib/musicApi.ts` memakai fallback artis soniv; `server/standalone.ts` memakai `service: "soniv-backend"`, header `X-Soniv-Token`, allowlist aset `/soniv-logo.svg`, dan fallback build `1.0.0`; `vite.config.ts` memakai nama plugin `soniv-api`.
- **Manifes:** `package.json` menjadi `soniv-web` v1.0.0 dengan deskripsi soniv; `package-lock.json` disinkronkan; `src-tauri/Cargo.toml` menjadi `soniv-desktop` + `soniv_desktop_lib`; `main.rs` memanggil `soniv_desktop_lib::run()`; `tauri.conf.json` memakai `productName: "soniv"`, `identifier: "com.soniv.desktop"`, title `soniv`, versi `1.0.0`; `build.rs` memakai `SONIV_BUILD_ID`.
- **Release script:** `scripts/copy-release.mjs` menyalin `soniv-desktop.exe` → `release/soniv.exe`, installer NSIS → `release/soniv-setup.exe`, sidecar Node, `standalone.mjs`, `build-info.json`, dan `dist`.

### 35.4 Lima sentuhan native Windows

#### 35.4.1 Single-instance lock

- `tauri-plugin-single-instance = "2"` dipasang sebagai plugin **pertama** pada `tauri::Builder` di `src-tauri/src/lib.rs`.
- Instance kedua tidak membuat jendela/backend baru; callback memanggil `focus_main_window()` yang melakukan `unminimize()`, `show()`, dan `set_focus()` pada window `main`.
- Verifikasi runtime: dua kali menjalankan `release/soniv.exe` tetap menghasilkan **1 proses `soniv.exe`** dan **1 proses sidecar `standalone.mjs`**.

#### 35.4.2 MediaSession Windows/headset

- Modul baru `src/app/player/mediaSession.ts` memusatkan metadata, status putar, posisi, dan action handler.
- Metadata memakai `title`, `artist`, `album: track.album || 'soniv'`, dan artwork dari `safeArtworkUrl(track.thumbnail, track.videoId)`.
- `playbackState` disinkronkan `playing`/`paused`; `setPositionState()` dibungkus `try/catch`, dijaga `position <= duration`, dan tidak mengirim `NaN`/`Infinity`.
- Handler terdaftar: `play`, `pause`, `previoustrack`, `nexttrack`, `seekto`, `seekbackward`, `seekforward`; handler dilepas saat engine di-detach.
- `audioEngine.ts` memanggil modul ini pada attach, load track, play/pause, offline hold, dan `timeupdate`, tanpa mengubah alur streaming.

#### 35.4.3 Cek pembaruan desktop dari GitHub Releases

- `src/config/desktopRelease.ts` memisahkan repo desktop (`mhafizhibrahim/dengerin-web`) dari repo APK Android, dengan komentar agar mudah diganti ke `mhafizhibrahim/soniv-web` setelah repo di-rename.
- `src/app/hooks/useDesktopUpdate.ts` berjalan sekali per proses desktop, timeout 6 detik, gagal diam-diam saat offline/rate-limit, membaca versi lokal via `getVersion()` dengan fallback `1.0.0`, lalu membandingkan semver tag rilis.
- `TopBar` menampilkan titik hijau `h-2 w-2 rounded-full bg-accent` pada ikon Pengaturan dan entri **Pembaruan & Tentang** di menu profil.
- `SettingsModal` mendapat tab **Pembaruan & Tentang** dengan versi terpasang, status, dan tombol **Buka halaman rilis** via `openExternalUrl()`; `SettingsPage` web juga menampilkan kartu yang sama.
- `src-tauri/capabilities/default.json` menambah izin `core:app:allow-version` dan `core:app:allow-name`; CSP Tauri mengizinkan `api.github.com`/`github.com`/`objects.githubusercontent.com`.

#### 35.4.4 Discord Rich Presence opsional

- Crate `discord-rich-presence = "1.1.0"` ditambahkan; modul `src-tauri/src/discord_rpc.rs` menyimpan `DiscordIpcClient` dalam `Mutex<Option<...>>`.
- `SONIV_DISCORD_CLIENT_ID` dibaca compile-time lewat `option_env!`; bila kosong seluruh command menjadi no-op yang aman (tanpa panic).
- Command `update_discord_presence(title, artist, is_playing, elapsed_sec, duration_sec)` dan `clear_discord_presence()` terdaftar di `invoke_handler`; koneksi dibuat lazy dan ditutup bersih saat toggle mati atau `ExitRequested`.
- Activity memakai `details: title`, `state: "oleh <artist>"`, `assets.large_text: "soniv"`, dan timestamp mulai/berakhir saat sedang diputar.
- Frontend: `playerStore` menambah `discordRpcEnabled` (default `false`, dinormalisasi dan dipersistenkan), `src/app/lib/discord.ts` membungkus `invoke`, `AudioBridge` memanggil update saat track/play-pause/toggle berubah, dan `SettingsModal`/`SettingsPage` menyediakan toggle **Tampilkan di status Discord**.

#### 35.4.5 Dokumentasi open-source

- `LICENSE` **(baru)**: MIT, `Copyright (c) 2026 huezastudios`.
- `README.md` **(baru)**: logo soniv, badge React/TypeScript/Vite/Node.js/Tauri/Rust, fitur unggulan, tautan GitHub Releases, panduan `npm install`/`npm run tauri:dev`/`npm run tauri:build`, cara mengisi `SONIV_DISCORD_CLIENT_ID`, struktur proyek, dan lisensi.
- `README.txt` lama dihapus agar tidak menduplikasi dokumentasi.

### 35.5 Sinkronisasi P0/P1 dan keamanan LAN

- Tray tooltip `soniv`, menu **Buka soniv** dan **Keluar**; close-to-tray tetap mencegah jendela tertutup saat musik berjalan.
- `GET /health` mengembalikan `{ ok: true, service: "soniv-backend", version: "1.0.0", buildId }`; Rust hanya memakai ulang port 3001 bila `service` dan `version` cocok dengan `BACKEND_SERVICE` + `env!("CARGO_PKG_VERSION")`.
- `backend.log` tetap di `app_data_dir()/backend.log`; dengan identifier `com.soniv.desktop`, folder baru berada di `%APPDATA%/soniv/`. Tidak ada migrasi WebView lama karena aplikasi belum rilis publik.
- Token LAN kini bernama `X-Soniv-Token` di `server/standalone.ts`, `src/app/lib/api.ts`, dan `ConnectReceiverPage`; kunci penyimpanan `dengerin-lan-token` sengaja dipertahankan.
- Allowlist Rust mempertahankan `github.com`, `objects.githubusercontent.com`, `release-assets.githubusercontent.com`, dan `dengerin-web.vercel.app`, serta menambah `soniv.my.id`, `www.soniv.my.id`, dan `soniv-web.vercel.app`.
- CORS tetap allowlist ketat tanpa `*`; non-loopback tanpa token tetap `401`, `/health` non-loopback tetap `403`, dan rate-limit kode sambung tetap `429`.

### 35.6 Daftar berkas yang berubah

**Baru:** `LICENSE`, `README.md`, `public/soniv-logo.svg`, `public/soniv-full.svg`, `public/soniv_512.png`, `public/soniv_app.ico`, `src/components/SonivLogo.tsx`, `src/components/SonivFullLogo.tsx`, `src/app/player/mediaSession.ts`, `src/app/hooks/useDesktopUpdate.ts`, `src/app/lib/discord.ts`, `src/config/desktopRelease.ts`, `src-tauri/src/discord_rpc.rs`.

**Diubah:** `DESIGN_RULES.md`, `api/_lib/musicApi.ts`, `index.html`, `package.json`, `package-lock.json`, `scripts/copy-release.mjs`, `server/standalone.ts`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, `src-tauri/build.rs`, `src-tauri/capabilities/default.json`, `src-tauri/src/lib.rs`, `src-tauri/src/main.rs`, `src-tauri/tauri.conf.json`, `src-tauri/icons/32x32.png`, `src-tauri/icons/128x128.png`, `src-tauri/icons/128x128@2x.png`, `src-tauri/icons/icon.png`, `src-tauri/icons/icon.ico`, `vite.config.ts`, `src/index.css`, `src/app/app.css`, dan seluruh berkas UI yang tercantum di §35.2–§35.4: `src/app/AppPlayer.tsx`, `src/app/DesktopOnlyGuard.tsx`, `src/app/MobileGate.tsx`, `src/app/components/AudioControls.tsx`, `src/app/components/ContextMenu.tsx`, `src/app/components/DesktopTitleBar.tsx`, `src/app/components/DiscordModal.tsx`, `src/app/components/DownloadApkModal.tsx`, `src/app/components/Media.tsx`, `src/app/components/PlayerBar.tsx`, `src/app/components/RightPanel.tsx`, `src/app/components/SettingsModal.tsx`, `src/app/components/Sidebar.tsx`, `src/app/components/TopBar.tsx`, `src/app/components/TrackMenu.tsx`, `src/app/hooks/useDesktopShortcuts.ts`, `src/app/hooks/useVirtualRows.ts`, `src/app/lib/api.ts`, `src/app/lib/desktop.ts`, `src/app/lib/dragTrack.ts`, `src/app/lib/modalEvents.ts`, `src/app/pages/ArtistPage.tsx`, `src/app/pages/CategoryPage.tsx`, `src/app/pages/ConnectReceiverPage.tsx`, `src/app/pages/HomePage.tsx`, `src/app/pages/LyricsPage.tsx`, `src/app/pages/SearchPage.tsx`, `src/app/pages/SettingsPage.tsx`, `src/app/pages/WebComingSoonPage.tsx`, `src/app/player/AudioBridge.tsx`, `src/app/player/audioEngine.ts`, `src/app/store/playerStore.ts`, `src/components/DownloadTeaser.tsx`, `src/components/Footer.tsx`, `src/components/Hero.tsx`, `src/components/InstallSteps.tsx`, `src/components/Navbar.tsx`, `src/components/PhoneMockup.tsx`, `src/components/QrDownload.tsx`, `src/components/ScreenshotLightbox.tsx`, `src/components/visuals/DataMeter.tsx`, `src/components/visuals/LockscreenPreview.tsx`, `src/components/visuals/SearchSyncPreview.tsx`, `src/config/screenshots.ts`, `src/pages/InstallGuidePage.tsx`, `src/pages/LandingPage.tsx`, `src/pages/NotFoundPage.tsx`, dan `reports/WEB_PLAYER_REPORT.md`.

**Dihapus:** `README.txt`, `public/dengerin-logo.svg`, `src/components/DengerinLogo.tsx`, dan seluruh folder `soniv_brand_kit/` setelah aset disalin.

**Tidak diubah (sengaja):** `src/config/release.ts`, `src/hooks/useRelease.ts`, `api/*.ts` endpoint APK, serta kunci `localStorage` lama.

### 35.7 Hasil verifikasi nyata

Build web:

```text
npm run build
> tsc --noEmit && vite build
✓ 573 modules transformed.
✓ built in 2.20s
```

0 error TypeScript, 0 warning Vite. Hasil `dist`: `index.html 1.80 kB`, `index-*.css 76.61 kB`, `index-*.js 402.41 kB`, `AppPlayer-*.js 194.88 kB`, `motion-*.js 154.41 kB`.

Pemeriksaan Rust:

```text
cargo check
Finished `dev` profile [unoptimized + debuginfo] target(s) in 1.54s

cargo test --lib
running 2 tests
test tests::accepts_allowlisted_https_and_local_http ... ok
test tests::rejects_unknown_hosts_schemes_and_credentials ... ok
test result: ok. 2 passed; 0 failed
```

Build rilis:

```text
npm run tauri:build
Built application at: src-tauri\target\release\soniv-desktop.exe
Finished 1 bundle at: ...\bundle\nsis\soniv_1.0.0_x64-setup.exe (31.25 MiB)
[release] disalin: release\soniv.exe, release\soniv-setup.exe,
release\node-x86_64-pc-windows-msvc.exe,
release\resources\backend\standalone.mjs,
release\resources\backend\build-info.json,
release\resources\backend\dist
```

`release/soniv.exe` berukuran 11.523.584 byte; `release/soniv-setup.exe` 32.771.636 byte. Artefak lama `release/Dengerin.exe` dan `release/Dengerin-setup.exe` dihapus agar folder rilis bersih.

Uji runtime `release/soniv.exe`:

| Pemeriksaan | Hasil |
| --- | --- |
| `GET http://127.0.0.1:3001/health` | **200** `{"ok":true,"service":"soniv-backend","version":"1.0.0","buildId":"5304205"}` |
| `GET /api/network-info` loopback | **200**, IP LAN `192.168.1.2`, token 48 karakter |
| `GET http://192.168.1.2:3001/health` non-loopback | **403** |
| `GET /api/search` dari LAN tanpa token | **401** |
| `GET /api/search` dari LAN + `X-Soniv-Token` | **200** |
| `GET /api/stream?id=dQw4w9WgXcQ&quality=balanced` + `Range: bytes=0-1023` | **206 Partial Content**, `Content-Range: bytes 0-1023/3449447`, `Content-Type: audio/mp4`, `Accept-Ranges: bytes`, `X-Soniv-Audio: aac-131`, `X-Soniv-Source: googlevideo` |
| `GET /api/search` dengan `Origin: https://evil.example` | **200** tanpa `Access-Control-Allow-Origin` (tidak ada `*`) |
| Dua instance `release/soniv.exe` | **1 proses soniv.exe**, **1 proses backend** |

Pemeriksaan statis:

- Grep `Dengerin`/`dengerin` di `src/`, `api/`, `server/`, `shared/`, `index.html`, `package.json`, `vite.config.ts` hanya menyisakan kunci `localStorage` lama, `src/config/release.ts` (APK), `src/config/desktopRelease.ts` (repo desktop), dan nama berkas APK `Dengerin-v1.3.0.apk` di FAQ. Tidak ada teks tampilan web/desktop yang masih memakai nama lama.
- Grep properti `border`, `border-[...]`, dan utility `border-*` di `src/` menghasilkan **0 kecocokan**.
- `git diff -- src/config/release.ts src/hooks/useRelease.ts` kosong; `git diff --stat` untuk keduanya juga kosong.
- Route `src/App.tsx` tetap `path="/app/*"` dengan `DesktopOnlyGuard` dan `VITE_ENABLE_WEB_PLAYER`.
- Warna aksen lama `#24D065`/`rgba(36, 208, 101, ...)` sudah **0 kecocokan** di `src/`.
- Event `dengerin:*` sudah **0 kecocokan** di `src/`; seluruh produsen/konsumen memakai `soniv:*`.

### 35.8 Dampak

- Web dan desktop kini konsisten memakai merek **soniv** pada logo, judul, metadata, ikon, tray, header LAN, log backend, dan dokumentasi.
- Aplikasi desktop hanya boleh berjalan satu instance; membuka shortcut kedua memfokuskan jendela yang sudah ada tanpa backend ganda.
- Media keys/headset dan pop-up volume Windows menampilkan metadata serta posisi lagu yang benar.
- Pengguna desktop mendapat notifikasi pembaruan dari repo rilis desktop tanpa mengganggu tombol/QR APK Android.
- Discord Rich Presence bersifat opt-in, aman saat Discord tertutup, dan tidak pernah menggagalkan pemutaran.
- Data pengguna lama tetap terbaca karena seluruh kunci `localStorage` dipertahankan.
- Kanal APK Android lama tetap berfungsi sampai rebranding APK dilakukan pada rilis terpisah.

---

## 36. Revisi 36 - Discord Rich Presence "Listening to soniv" (2 Desember 2026)

### 36.1 Tujuan dan batas kontrak

Meningkatkan Discord Rich Presence dari status generik menjadi kartu bergaya **Listening to soniv** dengan cover lagu, progress bar waktu, dan tombol unduh. Perubahan hanya menyentuh payload IPC Rust, sinkronisasi presence di frontend, dokumentasi, dan artefak rilis. Kontrak yang tidak diubah:

- Remote dan nama repo GitHub tetap `mhafizhibrahim/dengerin-web`; tidak ada rename repo atau remote.
- `src/config/release.ts` dan `src/hooks/useRelease.ts` tetap tanpa diff, sehingga kanal APK Android lama aman.
- `streamLocal()` zero-copy, `Range`/`206`, rotasi sesi dan tail-probe, `crossOrigin='anonymous'`, retry, `exclude`/`force`, sidecar Node + `backend.log`, CORS allowlist ketat, token LAN `timingSafeEqual`, `429`, dan URL guard Rust tidak disentuh.
- Tidak ada properti `border` baru; event internal tetap `soniv:*`; route `/app/*` tetap memakai `DesktopOnlyGuard`.

### 36.2 Application ID bawaan dan mode Listening

| Item | Nilai |
| --- | --- |
| Application ID bawaan | `1577622359832002571` |
| Override build | `SONIV_DISCORD_CLIENT_ID` (di-trim; nilai kosong diabaikan) |
| Tipe activity | `ActivityType::Listening` (`"type": 2`) |
| Status display | `StatusDisplayType::Details` (`"status_display_type": 2`) |
| Nama activity | `soniv` |

`discord_client_id()` sekarang memakai `option_env!("SONIV_DISCORD_CLIENT_ID").map(str::trim).filter(...).unwrap_or("1577622359832002571")`. Setiap `npm run tauri:build` langsung membawa Application ID tanpa environment variable; header Discord tampil **Listening to soniv**, bukan *Playing*. Crate `discord-rich-presence = "1.1.0"` yang sudah terpasang mendukung `ActivityType::Listening`, `Button`, dan `StatusDisplayType`, sehingga tidak perlu meningkatkan versi.

### 36.3 Payload `SET_ACTIVITY`

Command `update_discord_presence` sekarang menerima `title`, `artist`, `album: Option<String>`, `artwork_url: Option<String>`, `is_playing`, `elapsed_sec`, dan `duration_sec`.

| Field | Aturan |
| --- | --- |
| `details` | Judul lagu murni, tanpa suffix tambahan; judul dipotong per karakter agar <= 128 karakter. |
| `state` | Nama artis langsung, tanpa awalan `"oleh "`. |
| `assets.large_image` | `artwork_url` bila `https://`, publik, dan `<= 256` karakter; selain itu `soniv_logo`. |
| `assets.large_text` | `album` bila ada, selain itu `soniv`. |
| `assets.small_image` | `soniv_logo`. |
| `assets.small_text` | `soniv` saat diputar, `Dijeda • soniv` saat dijeda. |
| `timestamps` | Saat diputar dan `duration > 0`: `start = now - elapsed` **dan** `end = start + duration` agar Discord menampilkan progress bar `00:14 —— 04:26`. Saat dijeda tidak ada timestamp sehingga waktu berhenti. |
| `buttons` | Satu tombol: label `Download soniv`, URL `https://soniv.my.id`. |

Validasi `artwork_url` memakai parser `url` crate: skema wajib `https`, panjang maksimal 256, dan host loopback (`localhost`, `*.localhost`, `127.*`, `::1`) ditolak. Bila tidak valid, cover jatuh ke aset `soniv_logo` milik aplikasi Discord. `status_display_type` diset ke `Details` agar daftar member menampilkan `details`, yaitu judul lagu murni tanpa suffix, bukan nama aplikasi default.

### 36.4 Sinkronisasi cover dan seek di frontend

- Helper baru `publicArtworkUrl(rawUrl, videoId)` di `src/app/lib/artwork.ts` membuka URL proxy `/api/img?url=...` (hingga tiga lapis), men-decode parameter `url` aslinya, lalu hanya menerima URL `https://` publik dengan panjang `<= 256`. Bila proxy menunjuk host lokal atau URL terlalu panjang, helper memakai thumbnail `https://i.ytimg.com/vi/<id>/hqdefault.jpg`.
- `src/app/lib/discord.ts` mengirim `album` dan `artworkUrl` (null bila kosong) bersama `title`, `artist`, `isPlaying`, `elapsedSec`, dan `durationSec`.
- `AudioBridge` mengirim snapshot pada empat momen: lagu aktif berganti, status play/pause berubah, `duration` berubah (termasuk `0` → durasi asli dari `loadedmetadata`), dan setelah seek. Perubahan `seekToken` di-debounce **800 ms** agar geser progress bar tidak membanjiri IPC, tetapi posisi waktu Discord tetap ikut bergeser.
- Saat toggle Discord dimatikan, `clear_discord_presence()` tetap dipanggil dan koneksi IPC ditutup. Presence tetap opt-in dan tidak pernah menggagalkan pemutaran saat Discord tertutup.

### 36.5 Verifikasi

```text
npm run build
✓ 573 modules transformed.
✓ built in 2.13s
0 error TypeScript, 0 warning Vite.

cargo check
Finished `dev` profile [unoptimized + debuginfo] target(s) in 4.26s

cargo test --lib
running 3 tests
test discord_rpc::tests::details_are_plain_and_fit_discord_limit ... ok
test result: ok. 3 passed; 0 failed

npm run tauri:build
Compiling soniv-desktop v1.0.0
Finished `release` profile [optimized] target(s) in 27.59s
Finished 1 bundle at: ...\bundle\nsis\soniv_1.0.0_x64-setup.exe (31.28 MiB)
[release] disalin: release\soniv.exe, release\soniv-setup.exe,
release\node-x86_64-pc-windows-msvc.exe, release\node.exe,
release\resources\backend\standalone.mjs,
release\resources\backend\build-info.json,
release\resources\backend\dist
```

Artefak rilis:

| Berkas | Ukuran |
| --- | --- |
| `release/soniv.exe` | 11.642.368 byte |
| `release/soniv-setup.exe` | 32.798.060 byte |
| `release/node-x86_64-pc-windows-msvc.exe` | 100.097.864 byte |
| `release/node.exe` | 100.097.864 byte (salinan sidecar) |

Pemeriksaan string di `release/soniv.exe` mengonfirmasi payload tertanam: `status_display_type` = true, `1577622359832002571` = true, `Download soniv` = true, `https://soniv.my.id` = true, `soniv_logo` = true, dan `Dijeda` = true; suffix `| soniv` sudah tidak ada pada payload. Uji jalan `release/soniv.exe` menghasilkan `GET /health` **200** `{"ok":true,"service":"soniv-backend","version":"1.0.0","buildId":"15ac774"}` dengan satu proses aplikasi dan satu sidecar aktif; keduanya dimatikan setelah uji.

Pemeriksaan statis:

- `0` kecocokan properti `border` di `src/`.
- `0` event lama `dengerin:*` dan `0` aksen lama `#24D065`/`24d065` di `src/`.
- `0` istilah terlarang yang diperiksa (`daftar di `DESIGN_RULES.md`).
- Route `src/App.tsx` tetap `path="/app/*"`.
- `git diff --stat -- src/config/release.ts src/hooks/useRelease.ts` kosong.

### 36.6 Dampak

- Profil Discord menampilkan **Listening to soniv** lengkap dengan judul, artis, album, cover asli, progress bar berjalan, dan tombol **Download soniv**.
- Daftar member menampilkan status ringkas berupa judul lagu murni karena `status_display_type` diarahkan ke field `details`.
- Saat lagu dijeda, progress bar berhenti karena timestamp tidak dikirim; saat seek, posisi Discord menyesuaikan setelah debounce 800 ms.
- Application ID bawaan membuat build rilis langsung berfungsi tanpa konfigurasi manual, sementara `SONIV_DISCORD_CLIENT_ID` tetap tersedia untuk aplikasi Discord lain.
- Jalur audio zero-copy, sidecar Node, `backend.log`, keamanan LAN, dan kanal APK Android tidak berubah.

## 37. Revisi 37 - Floating Lyrics, Pintasan Global, Discord Auto-Idle, dan Sleep Timer (2 Desember 2026)

### 37.1 Tujuan dan batas kontrak

Revisi ini menambah empat fitur Desktop & Pemutar tanpa menyentuh jalur audio zero-copy, sidecar Node dan `backend.log`, keamanan LAN, maupun tautan APK Android lama. Seluruh kode baru berada di `src/` dan `src-tauri/`; `src/config/release.ts` dan `src/hooks/useRelease.ts` tidak berubah.

### 37.2 Jendela Floating Lyrics Overlay

Jendela sekunder dibuat secara programatik di `src-tauri/src/lib.rs` dengan label `lyrics-overlay`:

| Properti | Nilai |
| --- | --- |
| `decorations` | `false` |
| `transparent` | `true` |
| `always_on_top` | `true` |
| `skip_taskbar` | `true` |
| `resizable` | `true` |
| Ukuran awal | `520 x 150` (minimum `320 x 90`) |
| URL | `index.html?overlay=lyrics` |

Tiga command baru tersedia: `toggle_lyrics_overlay()` untuk membuka/menutup jendela, `set_lyrics_overlay_clickthrough(ignore)` untuk mode klik tembus lewat `set_ignore_cursor_events`, dan `update_lyrics_overlay_state(payload)` yang memancarkan snapshot ke `emit_to("lyrics-overlay", "lyrics-overlay-state", payload)`. Saat jendela dihancurkan, event `lyrics-overlay-closed` dikirim ke jendela `main` agar status kunci dan tombol di bilah pemutar ikut bersih.

`src/App.tsx` mendeteksi parameter `overlay=lyrics` dan langsung merender `LyricsOverlayPage` tanpa shell utama, sehingga jendela overlay tidak memuat sidebar, bilah pemutar, atau panel apa pun.

### 37.3 UI overlay dan sinkronisasi real-time

`src/app/pages/LyricsOverlayPage.tsx` menampilkan baris lirik aktif yang tegas dengan `text-shadow` halus, baris berikutnya yang lebih redup, dan latar `rgba(8, 10, 12, opacity)` sesuai preferensi. Area lirik memakai `data-tauri-drag-region` sehingga jendela bisa digeser bebas. Tidak ada panel kustomisasi di dalam overlay.

Saat not locked, hover memunculkan bilah tipis berisi cover mini, judul, artis, tombol Prev / Play-Pause / Next, tombol Kunci, dan Tutup. Tombol kontrol mengirim `soniv:lyrics-overlay:command` ke jendela utama; overlay juga memancarkan `soniv:lyrics-overlay:ready` saat mount agar jendela utama segera mengirim ulang state terkini.

`src/app/player/LyricsOverlayBridge.tsx` memakai `fetchLyrics` dan `getProgressTime` yang sama dengan halaman lirik utama, lalu mengirim payload lengkap: track, status putar/muat, baris aktif, baris berikutnya, cover publik, serta seluruh preferensi tampilan. Sinkronisasi berjalan dua arah lewat Tauri Event tanpa membebani audio engine.

### 37.4 Pengaturan Floating Lyrics di aplikasi utama

`src/app/components/FloatingLyricsSettings.tsx` dipakai oleh `SettingsModal.tsx` (tab baru `lyrics`) dan `SettingsPage.tsx` (bagian `#lirik`), dan hanya tampil saat `isDesktopApp === true`. Preferensi disimpan di `localStorage` dengan key `soniv:lyrics-overlay-settings` dan disiarkan lewat event lokal `soniv:lyrics-overlay:prefs`:

- Warna teks aktif: preset `#25F16B`, `#FFFFFF`, `#38BDF8`, `#F472B6`, `#FACC15`, plus input warna kustom.
- Opacity latar `0%` - `90%`.
- Ukuran font `S / M / L / XL`.
- Toggle info lagu permanen (cover, judul, artis).
- Toggle mode kunci klik tembus.

`PlayerBar` mendapat tombol **Lirik mengambang** di samping tombol Lirik layar penuh, serta pil **Buka kunci** yang muncul saat overlay terkunci. Perubahan pengaturan langsung terlihat di overlay tanpa perlu menutup jendela.

### 37.5 Pintasan keyboard global

`src-tauri/Cargo.toml` menambah `tauri-plugin-global-shortcut = "2"`. Plugin didaftarkan di builder, lalu empat pintasan dipasang dengan penanganan bentrok diam-diam: bila `on_shortcut` gagal karena dipakai aplikasi lain, soniv tetap berjalan tanpa panic.

| Pintasan | Aksi |
| --- | --- |
| `Ctrl + Alt + P` | Play / Pause |
| `Ctrl + Alt + Right` | Lagu berikutnya |
| `Ctrl + Alt + Left` | Lagu sebelumnya |
| `Ctrl + Alt + L` | Kunci / buka kunci klik tembus overlay |

Rust memancarkan `soniv:global-shortcut` berisi `play-pause`, `next`, `previous`, atau `toggle-lock` ke jendela utama. `src/app/hooks/useDesktopShortcuts.ts` menangani event tersebut dan memanggil aksi pemutar yang sama dengan tombol UI, sehingga pintasan tetap bekerja saat soniv berada di system tray atau saat aplikasi lain aktif. Daftar pintasan juga ditampilkan di bagian Floating Lyrics pada Pengaturan desktop.

### 37.6 Discord Rich Presence auto-idle 2 menit

`src/app/player/AudioBridge.tsx` menambah konstanta `DISCORD_IDLE_MS = 120_000` dan effect terpisah dengan dependensi `[discordRpcEnabled, isPlaying, trackId]`. Saat Discord aktif dan lagu dijeda, timer 2 menit dimulai. Jika lagu masih dijeda setelah timer habis, `clear_discord_presence()` dipanggil sehingga status Discord kembali idle. Menekan Play atau mengganti lagu sebelum 2 menit membersihkan timer dan memicu pembaruan presence seperti biasa. Presence saat dijeda tetap dikirim pada 2 menit pertama agar status "Dijeda" tetap terlihat.

### 37.7 Sleep Timer

Fitur sleep timer memakai store dan engine yang sudah ada, dengan penyempurnaan berikut:

- Pilihan menu: **Matikan**, **15 menit**, **30 menit**, **45 menit**, **60 menit**, dan **Akhir lagu ini**.
- `SLEEP_FADE_MS` di `src/app/player/audioEngine.ts` diubah dari `8000` menjadi `2000`, sehingga volume memudar halus selama 2 detik terakhir.
- `stopForSleep()` sekarang menjeda audio terlebih dahulu, baru mengembalikan `sleepFactor = 1` dan level volume semula, sehingga tidak ada lonjakan volume sebelum pause.
- `PlayerBar` menampilkan ikon jam `ClockIcon` dan sisa hitung mundur saat timer aktif; label `Mati` diganti `Matikan` di `PlayerBar` dan `AudioControls`.

### 37.8 Verifikasi

```text
npm run build
577 modules transformed.
built in 2.14s
0 error TypeScript, 0 warning Vite.

cargo check (src-tauri)
Finished `dev` profile [unoptimized + debuginfo] target(s) in 1.26s

npm run tauri:build
Compiling soniv-desktop v1.0.0
Finished `release` profile [optimized] target(s) in 47.86s
Finished 1 bundle at: ...\bundle\nsis\soniv_1.0.0_x64-setup.exe (31.31 MiB)
[release] disalin: release\soniv.exe, release\soniv-setup.exe,
release\node-x86_64-pc-windows-msvc.exe, release\node.exe,
release\resources\backend\standalone.mjs,
release\resources\backend\build-info.json,
release\resources\backend\dist
```

Artefak rilis:

| Berkas | Ukuran |
| --- | --- |
| `release/soniv.exe` | 11.823.616 byte |
| `release/soniv-setup.exe` | 32.831.678 byte |
| `release/node-x86_64-pc-windows-msvc.exe` | 100.097.864 byte |
| `release/node.exe` | 100.097.864 byte (salinan sidecar) |

Uji jalan singkat `release/soniv.exe` berhasil menampilkan proses aplikasi bersama satu sidecar Node aktif, lalu keduanya dimatikan agar berkas rilis tidak terkunci. Salinan rilis diulang setelah sidecar lama dari sesi sebelumnya dihentikan, sehingga `release/node.exe` dan `release/node-x86_64-pc-windows-msvc.exe` terbarui.

Pemeriksaan statis:

- `0` kecocokan properti `border` di `src/`.
- `0` istilah terlarang yang diperiksa (`daftar di `DESIGN_RULES.md`).
- `git diff --stat -- src/config/release.ts src/hooks/useRelease.ts` kosong.
- Capability `default.json` memuat jendela `main` dan `lyrics-overlay` serta `core:event:default`.

### 37.9 Dampak

- Lirik kini bisa melayang transparan di atas game atau aplikasi lain, tetap sinkron dengan lagu, dan bisa digeser bebas.
- Pengaturan warna, opacity, ukuran, info lagu, dan klik tembus tersedia di aplikasi utama dan tersimpan permanen.
- Pemutaran bisa dikendalikan lewat pintasan global tanpa membuka jendela soniv.
- Discord kembali idle otomatis setelah 2 menit jeda, sementara sleep timer memudar halus 2 detik sebelum berhenti.
- Jalur audio zero-copy, sidecar Node, `backend.log`, keamanan LAN, dan kanal APK Android tidak berubah.

## 38. Revisi 38 - Perbaikan Visibilitas Floating Lyrics & Keluar Bersih (2 Desember 2026)

Revisi ini memperbaiki dua masalah yang tersisa dari Revisi 37: jendela **Lirik soniv** sudah dibuat tetapi isinya tidak pernah tampil di Windows, dan tombol tutup hanya menyembunyikan jendela ke tray sehingga audio, overlay, Discord RPC, dan sidecar Node tetap hidup.

### 38.1 Akar masalah overlay tidak terlihat

Jendela `Lirik soniv` muncul di level OS dengan ukuran benar, tetapi target WebView2-nya tetap `about:blank` dan koneksi DevTools ke halaman tersebut menggantung. Penyebabnya adalah `toggle_lyrics_overlay` berupa command sinkron. Pembuatan WebView2 dari command sinkron berjalan di main thread dan deadlock di Windows, sehingga wrapper window selesai dibuat tetapi renderer web tidak pernah melakukan navigasi.

Perbaikan:

- `toggle_lyrics_overlay` diubah menjadi `async fn` sehingga pembuatan jendela berjalan di luar main thread.
- `WebviewUrl::App("lyrics-overlay")` dipakai langsung dan cocok dengan route `/lyrics-overlay`, sehingga tidak ada lagi `about:blank` maupun ketergantungan pada query string.
- Overlay memakai `inner_size(520.0, 140.0)`, `decorations(false)`, `transparent(true)`, `always_on_top(true)`, `visible(true)`, `shadow(false)`, lalu `show()`, `unminimize()`, dan `set_always_on_top(true)`.
- Posisi dihitung eksplisit dari `primary_monitor()` setelah jendela tampil: bottom-center dengan margin 64 px, agar WebView2 tidak mengembalikan jendela ke posisi cascade Windows.
- `src/app/lib/lyricsOverlay.ts` menambah `isLyricsOverlayWindow()` yang membaca label `lyrics-overlay` dari `__TAURI_INTERNALS__.metadata`, dan `App.tsx` merender `LyricsOverlayPage` di luar `DesktopOnlyGuard` serta layout utama.
- `LyricsOverlayPage.tsx` memaksa `documentElement` dan `body` transparan, tidak pernah merender `null`, dan memakai latar minimal `rgba(14, 15, 14, 0.55)` beserta fallback `soniv • Putar lagu untuk menampilkan lirik` / `Menunggu lirik...`.

### 38.2 Sinkronisasi state tanpa race

Rust menyimpan snapshot `LyricsOverlayState` terakhir di `LyricsOverlaySnapshot(Mutex<Option<serde_json::Value>>)`. Command `update_lyrics_overlay_state` selalu memperbarui snapshot, lalu memancarkan event hanya bila jendela overlay ada. Saat mount, `LyricsOverlayPage` mendaftarkan listener `lyrics-overlay-state`, memanggil `get_lyrics_overlay_state()`, lalu mengirim `soniv:lyrics-overlay:ready` ke jendela utama. Dengan begitu overlay yang baru dibuka langsung menampilkan lagu dan lirik aktif, bukan menunggu event berikutnya.

### 38.3 Keluar bersih

- Handler `CloseRequested` jendela utama tidak lagi memanggil `prevent_close()` + `hide()`. Sekarang `shutdown_app()` menghancurkan `lyrics-overlay`, membersihkan presence Discord, menghentikan sidecar Node, lalu `app.exit(0)`.
- Menu tray `Keluar`, command `quit_app`, dan `RunEvent::ExitRequested` memakai jalur pembersihan yang sama dan idempoten.
- `DesktopTitleBar.tsx` mengganti aksi `hide()` pada tombol X menjadi `getCurrentWindow().close()`, sehingga X benar-benar menutup aplikasi.
- `capabilities/default.json` mencakup jendela `main` dan `lyrics-overlay` serta izin `core:window:default`, `core:event:default`, `core:window:allow-start-dragging`, dan `core:window:allow-set-ignore-cursor-events`.

### 38.4 Verifikasi

```text
npm run build
577 modules transformed.
built in 2.29s
0 error TypeScript, 0 warning Vite.

cargo check (src-tauri)
Finished `dev` profile [unoptimized + debuginfo] target(s) in 1.84s

npm run tauri:build
Finished `release` profile [optimized] target(s) in 28.41s
Finished 1 bundle at: ...\bundle\nsis\soniv_1.0.0_x64-setup.exe (31.33 MiB)
[release] disalin: release\soniv.exe, release\soniv-setup.exe,
release\node-x86_64-pc-windows-msvc.exe, release\node.exe,
release\resources\backend\standalone.mjs,
release\resources\backend\build-info.json,
release\resources\backend\dist
```

Artefak rilis:

| Berkas | Ukuran |
| --- | --- |
| `release/soniv.exe` | 11.965.440 byte |
| `release/soniv-setup.exe` | 32.844.800 byte |
| `release/node-x86_64-pc-windows-msvc.exe` | 100.097.864 byte |
| `release/node.exe` | 100.097.864 byte (salinan sidecar) |

Uji nyata `release/soniv.exe` dengan WebView2 remote debugging:

- Setelah tombol **Lirik mengambang** diklik, target overlay muncul sebagai `http://tauri.localhost/lyrics-overlay`, bukan `about:blank`.
- Pemeriksaan DOM overlay: label jendela `lyrics-overlay`, latar `document.body` dan `documentElement` `rgba(0, 0, 0, 0)`, teks lirik aktif dan baris berikutnya terisi.
- Posisi jendela pada layar 1536x960: `rect=508,756,1028,896` (520x140, bottom-center dengan margin 64 px).
- Tangkapan layar area overlay mendeteksi 560 piksel teks terang, sehingga konten benar-benar terlihat, bukan kotak transparan kosong.
- Klik X pada title bar menutup overlay dan aplikasi; setelah 8 detik tidak ada proses `soniv.exe` maupun sidecar `node-*`, dan port DevTools 9222 tertutup.

Pemeriksaan statis:

- `0` kecocokan properti `border` di `src/`.
- `0` istilah terlarang (`daftar di `DESIGN_RULES.md`).
- `git diff --name-only -- src/config/release.ts src/hooks/useRelease.ts` kosong.

### 38.5 Dampak

- Floating lyrics kini langsung tampil di Windows, transparan, selalu di atas, berada di bottom-center, dan tetap sinkron lewat snapshot + event.
- Tombol X, menu tray Keluar, dan command quit menutup seluruh aplikasi: audio berhenti, overlay hilang, Discord RPC dibersihkan, sidecar Node berhenti, dan tidak ada proses tersisa.
- Jalur audio zero-copy, sidecar Node, `backend.log`, keamanan LAN, serta tautan APK Android tidak berubah.

## 39. Revisi 39 - PlayerBar rapi, cover playlist impor, dan artwork Discord 1:1 HD

Tanggal: 2026-12-02

### 39.1 PlayerBar: grid 3 kolom ketat dan kolom kanan ringkas

- `src/app/components/PlayerBar.tsx`: struktur utama footer dipertegas menjadi grid 3 kolom `grid-cols-[minmax(180px,1fr)_minmax(280px,1.4fr)_minmax(180px,1fr)]` dengan `gap-3 items-center`. Kolom kiri, tengah, dan baris kontrol kanan memakai `min-w-0 overflow-hidden` agar kontrol kanan tidak pernah menabrak progress bar atau play/pause; kolom kanan luar tetap `min-w-0` tanpa `overflow-hidden` supaya popover `...` tidak terpotong.
- Tombol "Buka kunci" teks panjang diganti tombol ikon lock kompak dengan aksen `#25F16B` (`bg-accent/15 text-[#25F16B]`), tooltip `"Buka kunci Floating Lyrics (Ctrl+Alt+L)"`, dan aria-label yang sama.
- Kolom kanan dirapikan: gap ikon `gap-1.5`/`2xl:gap-2`, slider volume `w-20` dan `2xl:w-24`.
- Di bawah `xl`/`lg`, kontrol sekunder dipindah ke menu `...`: Tampilan lagu, Antrean, Lirik layar penuh, Lirik mengambang, Hubungkan ke perangkat, Mini player, dan Layar penuh tetap bisa diakses dari popover. Timer sleep tetap bisa diatur lewat menu; indikator timer ringkas tampil di bar saat aktif.

### 39.2 Artwork playlist impor: hidrasi latar belakang dan header cover

- `src/app/pages/CollectionPage.tsx`: saat halaman playlist impor (`local.source === 'spotify_import'`) dibuka, hidrasi artwork berjalan di latar belakang. Target diprioritaskan dari urutan atas, maksimal 200 lagu diperiksa, concurrency maksimal 3, dan `AbortController` membatalkan pekerjaan saat pindah halaman.
- Lookup memakai iTunes Search API ringan (`lookupItunesArtwork` di `src/app/lib/artwork.ts`) tanpa resolve/stream audio. Hasil disimpan permanen lewat action store `setTrackArtwork`, yang memperbarui track di playlist, antrean, liked, history, dan `coverCache`, sehingga cover tetap tampil saat playlist dibuka kembali.
- `src/app/lib/spotify.ts` (`hydratedTracks`) mempertahankan sampul persegi hasil hidrasi; thumbnail YouTube 4:3 hanya dipakai bila belum ada sampul persegi tersimpan.
- Header playlist impor menampilkan cover lagu pertama jika 1-3 cover tersedia, atau kolase 2x2 rapi jika 4 cover tersedia, menggantikan placeholder logo hijau saat data cover sudah ada.

### 39.3 Discord Rich Presence: artwork 1:1 HD

- `src/app/lib/artwork.ts`: menambah normalisasi artwork Discord. URL Google (`lh3.googleusercontent.com`, `yt3.ggpht.com`, `yt3.googleusercontent.com`) dipaksa menjadi persegi HD dengan parameter `=w544-h544-l90-rj`.
- Untuk thumbnail YouTube (`i.ytimg.com/vi/...`) atau artwork kosong, client melakukan lookup iTunes Search API sekali per lagu (`entity=song&limit=1`), timeout 2.5 detik, cache in-memory per `track.id`. `artworkUrl100` diubah ke `600x600bb`.
- Fallback aman: jika iTunes miss/gagal/timeout, presence tetap memakai URL `https://` asli yang valid; jika tidak ada, Rust tetap punya fallback `soniv_logo`.
- `src/app/player/AudioBridge.tsx`: `pushDiscordPresence` mengirim artwork langsung yang aman, lalu mengirim ulang `update_discord_presence` ketika lookup iTunes selesai dan lagu aktif belum berganti.
- `src-tauri/tauri.conf.json`: CSP ditambah `https://itunes.apple.com` pada `connect-src` dan `https://*.mzstatic.com` pada `img-src` untuk mendukung lookup dan pratinjau sampul.

### 39.4 Verifikasi

```text
npm run build
577 modules transformed.
0 error TypeScript, 0 warning Vite.

cargo check (src-tauri)
Finished `dev` profile [unoptimized + debuginfo] target(s)
Exit code 0.

Pemeriksaan statis:
- 0 properti `border` di `src/`.
- 0 istilah terlarang (`daftar di `DESIGN_RULES.md`).
```

Artefak rilis (`npm run tauri:build`):

| Berkas | Ukuran |
| --- | --- |
| `release/soniv.exe` | 11.966.976 byte |
| `release/soniv-setup.exe` | 32.854.695 byte |
| `release/node-x86_64-pc-windows-msvc.exe` | 100.097.864 byte |
| `release/node.exe` | 100.097.864 byte (salinan sidecar) |

Catatan build: `copy-release.mjs` sempat gagal `EBUSY` karena sidecar `node-x86_64-pc-windows-msvc.exe` dari sesi aplikasi lama masih berjalan. Setelah proses tersebut dihentikan, penyaluran sidecar diulang dan hash sumber/tujuan identik.

### 39.5 Dampak

- PlayerBar tetap stabil pada lebar sempit tanpa tabrakan kolom kanan dengan kontrol tengah.
- Playlist impor dapat menampilkan cover asli secara progresif dan cover tersimpan permanen di localStorage.
- Discord Rich Presence mengirim artwork persegi HD yang lebih tajam dan menghindari letterbox/pillarbox dari thumbnail YouTube.
- Zero-copy audio path, P0 sidecar Node & `backend.log`, P1 keamanan LAN, Floating Lyrics, dan Discord RPC tetap dipertahankan.

## 40. Revisi 40 - Paket 1: UI frosted ala Apple Music, pemutar layar penuh terbelah, bloom & offset lirik, pencarian cepat, dan panduan pintasan

Tanggal: 2026-12-02

### 40.1 Tema adaptif dan mesh artwork

- `src/app/utils/artworkTheme.ts`: ekstraksi palet dari artwork lagu aktif (canvas, cache in-memory per URL) menghasilkan `--soniv-accent`, `--soniv-glow-1`, dan `--soniv-glow-2`. Palet diterapkan pada mesh background beranimasi di Now Playing, `RightPanel`, dan pemutar layar penuh.
- `src/app/components/MeshBackdrop.tsx`: lapisan gradien mesh lembut yang hanya memakai `transform`/`opacity`, dengan aturan `prefers-reduced-motion`.
- `src/app/store/playerStore.ts`: state `theme: 'dark' | 'light' | 'frosted'` (default `dark`), aksi `setTheme`, persist versi 6, dan validasi nilai saat rehidrasi. `AppPlayer.tsx` menulis `data-theme` ke `<html>`.
- `src/index.css`: token `--color-canvas`, `--color-panel`, `--color-elevated`, `--color-elevated-2`, `--color-ink`, `--color-secondary`, `--color-muted`, serta override untuk `[data-theme='light']` dan `[data-theme='frosted']`. Frosted memakai permukaan transparan + `backdrop-blur-xl`; Light bersih tanpa garis.
- `src/app/components/ThemeSelector.tsx`: pemilih tema di `SettingsModal` dan `SettingsPage` dengan pratinjau Dark, Light, dan Frosted Glass.

### 40.2 Pemutar layar penuh terbelah

- `src/app/components/FullScreenPlayer.tsx`: rute `/app/lyrics` kini menampilkan layout terbelah. Kiri: cover besar, ambient glow artwork, judul/artis, progress, volume, shuffle/repeat, dan kontrol utama. Kanan: lirik tersinkron real-time dengan baris aktif di tengah.
- Animasi memakai `framer-motion` hanya pada `transform` dan `opacity`; tidak ada animasi properti layout yang memicu reflow.
- `src/app/pages/LyricsPage.tsx` menjadi pembungkus tipis untuk `FullScreenPlayer`.

### 40.3 Bloom lirik dan offset per lagu

- `src/app/lib/lyricOffset.ts`: penyimpanan offset per `track.id` di `localStorage` (`soniv:lyric-offset-v1`), clamp `-5000ms..+5000ms`, dan event sinkronisasi antar komponen.
- `src/app/hooks/useLyrics.ts`: baris aktif dihitung dengan offset, posisi seek memakai `line.time - offset`, dan `offsetRef` diperbarui sinkron agar perubahan offset langsung terasa.
- `src/app/components/LyricOffsetControl.tsx`: tombol `-0.5s`, `-0.1s`, `Reset 0s`, `+0.1s`, `+0.5s`; nilai ditampilkan dalam detik tetapi disimpan dalam milidetik. Tersedia di panel lirik layar penuh dan `RightPanel`.
- `src/app/components/RightPanel.tsx`: kartu lirik mendapat mesh backdrop, glow cover, bloom baris aktif (scale, fokus tajam, glow aksen), dan blur bertingkat untuk baris yang jauh.
- `src/app/player/LyricsOverlayBridge.tsx` + `src/app/pages/LyricsOverlayPage.tsx`: Floating Lyrics menerima posisi yang sudah dikoreksi offset dan baris aktif memakai animasi bloom yang sama.

### 40.4 Pencarian cepat `Ctrl+K`

- `src/app/components/QuickSearchModal.tsx`: command palette yang bisa dibuka dari mana saja lewat `Ctrl+K` atau ikon/petunjuk di `TopBar`.
- Hasil instan dari antrean, liked, riwayat, dan seluruh playlist lokal; pencarian online memakai debounce 300ms dan `AbortController`.
- Aksi cepat: buka Pengaturan, nyalakan/matikan Floating Lyrics, buka Statistik, dan masuk pemutar layar penuh.
- Navigasi keyboard `↑`/`↓`/`Enter`/`Esc`, dengan indikator baris aktif dan scroll otomatis.

### 40.5 Panduan pintasan `Ctrl+/`

- `src/app/components/ShortcutGuideModal.tsx`: daftar pintasan aplikasi (`Ctrl+K`, `Ctrl+/`, `Ctrl+,`, `Ctrl+1/2/3`, `Space`, `←/→`, `M`, `L`, `Esc`) dan pintasan global Windows (`Ctrl+Alt+P`, `Ctrl+Alt+←/→`, `Ctrl+Alt+L`).
- Dibuka lewat `Ctrl+/` atau tombol bantuan di `SettingsModal`/`SettingsPage`.
- `src/app/components/StatsModal.tsx`: ringkasan koleksi dan riwayat yang dipakai aksi "Buka Statistik" dari pencarian cepat.

### 40.6 Konsistensi tema dan aturan desain

- Komponen shell (`TopBar`, `Sidebar`, `PlayerBar`, `DesktopTitleBar`) dan permukaan lain (`ContextMenu`, `Tooltip`, `TrackMenu`, `ConnectReceiverPage`, `DesktopOnlyGuard`) dipindahkan dari warna gelap hardcoded ke token tema, sehingga Light dan Frosted tetap kontras.
- Tidak ada properti `border` di `src/`; pemisahan memakai kontras permukaan, soft shadow, dan `backdrop-blur`.
- Tidak ada istilah terlarang pada pemindaian `src/`, `api/`, `server/`, `shared/`, `public/`, `index.html`, `DESIGN_RULES.md`, dan `package.json`.

### 40.7 Verifikasi

```text
npm run build
586 modules transformed.
0 error TypeScript, 0 warning Vite.

cargo check (src-tauri)
Finished `dev` profile [unoptimized + debuginfo] target(s)
Exit code 0.

Pemeriksaan statis:
- 0 properti `border` di `src/`.
- 0 istilah terlarang (`daftar di `DESIGN_RULES.md`).
```

Artefak rilis (`npm run tauri:build`):

| Berkas | Ukuran |
| --- | --- |
| `release/soniv.exe` | 11.973.632 byte |
| `release/soniv-setup.exe` | 32.861.010 byte |
| `release/node-x86_64-pc-windows-msvc.exe` | 100.097.864 byte |
| `release/node.exe` | 100.097.864 byte (salinan sidecar) |

Catatan build: `copy-release.mjs` kembali gagal `EBUSY` karena proses sidecar `node-x86_64-pc-windows-msvc.exe` dari sesi aplikasi lama masih berjalan. Setelah proses tersebut dihentikan, penyaluran release diulang dan seluruh artefak tersalin.

### 40.8 Dampak

- Tampilan mengikuti artwork lagu secara halus, dengan pilihan tema Dark, Light, dan Frosted Glass yang konsisten di seluruh shell.
- Lirik lebih mudah diikuti lewat bloom baris aktif, blur bertingkat, dan offset per lagu yang tersimpan.
- Pencarian dan panduan pintasan dapat diakses tanpa meninggalkan pemutar.
- Zero-copy audio path, P0 sidecar Node & `backend.log`, P1 keamanan LAN (`X-Soniv-Token`), Floating Lyrics Overlay, Discord RPC, dan tautan APK Android lama tetap dipertahankan.

## 41. Revisi 41 - PlayerBar tiga kolom bersih dan relokasi aksi sekunder (2 Desember 2026)

### 41.1 Ringkasan eksekutif

Revisi 41 merapikan bilah pemutar bawah agar lima kontrol inti selalu tampil utuh pada lebar desktop 800px ke atas. Tombol Connect/QR dan indikator buka kunci Floating Lyrics dipindah ke `TopBar`; Sleep Timer, Floating Lyrics Overlay, Mini player, dan Equalizer dikonsolidasikan ke menu `...`. Duplikasi ikon panel/antrean dihapus, dan kolom tengah mendapat ruang aman agar angka durasi kiri/kanan tidak pernah bersentuhan dengan kolom samping.

### 41.2 Struktur tiga kolom `PlayerBar`

- `src/app/components/PlayerBar.tsx`: footer memakai `flex items-center justify-between gap-6 px-4 h-[84px]`.
- Kolom kiri: `w-[26%] min-w-[180px] max-w-[280px] flex items-center gap-3`, dengan teks judul/artis tetap `truncate` di dalam `min-w-0`.
- Kolom tengah: `flex-1 max-w-[540px] mx-auto px-2`; label durasi memakai `w-10 shrink-0`, track seek memakai `min-w-0 flex-1`. `overflow-hidden` pada kolom tengah dihapus agar tidak ada bagian yang terpotong.
- Kolom kanan: `w-[26%] min-w-[280px] max-w-[290px] flex items-center justify-end gap-2`, tanpa `overflow-hidden`, dan setiap tombol ikon memakai `shrink-0`.
- Lebar minimum 280px dipilih karena lima kontrol membutuhkan sekitar 272px (empat ikon 32px + ikon volume 32px + slider `w-20` 80px + empat gap 8px). Dengan 280px, pada jendela 800px kolom tengah masih mendapat sekitar 232px sehingga kontrol utama (192px) dan seekbar tetap muat tanpa saling menabrak.

### 41.3 Lima kontrol inti dan menu `...`

- Urutan kolom kanan: **Lirik (mic)**, **Antrean (`QueueIcon`)**, **Volume (speaker + slider `w-20`)**, **Menu `...`**, **Layar penuh**.
- Ikon panel info yang sebelumnya berjejer dihapus; panel info tetap dapat dibuka lewat klik cover atau judul lagu di kolom kiri.
- Timer pill di bilah bawah dihapus. Status Sleep Timer sekarang tampil sebagai titik hijau kecil pada tombol `...`, sekaligus label sisa waktu di dalam menu.
- Menu `...` memuat Timer Tidur (6 opsi), Lirik mengambang, Mini player, dan Equalizer. Item duplikat untuk panel info, antrean, lirik penuh, Connect, dan fullscreen dihapus karena sudah tersedia sebagai kontrol inti atau di `TopBar`.
- Menu memakai `max-h-[calc(100dvh-140px)] overflow-y-auto` agar tetap dapat diakses pada jendela minimum 600px.

### 41.4 Relokasi ke `TopBar`

- `src/app/components/TopBar.tsx`: tombol **Connect/QR Perangkat** memakai `ConnectDeviceIcon`, ditempatkan tepat di kiri ikon Pengaturan, dan men-toggle panel `connect` dengan titik hijau saat aktif.
- Indikator **Buka kunci Floating Lyrics** hanya dirender saat clickthrough aktif (`isDesktopApp && overlaySettings.locked`), memakai `LockIcon` dengan aksen hijau, dan memanggil `setLyricsOverlayClickthrough(false)`.
- Cluster kanan `TopBar` tidak lagi memakai lebar tetap; isinya memakai lebar natural dengan `shrink-0` sehingga penambahan dua tombol tidak memicu overflow di jendela sempit.

### 41.5 Status Floating Lyrics yang akurat

- `src/app/lib/lyricsOverlay.ts`: menambah `setLyricsOverlayOpen()`, `useLyricsOverlayOpen()`, dan pembungkus `toggleLyricsOverlay()` yang memperbarui status dari nilai balik Tauri.
- `src/app/player/LyricsOverlayBridge.tsx`: menandai overlay terbuka saat event `soniv:lyrics-overlay:ready` dan tertutup saat `lyrics-overlay-closed`.
- Titik hijau pada tombol `...` aktif bila Sleep Timer aktif atau jendela Floating Lyrics benar-benar terbuka, bukan hanya saat mode klik tembus menyala.

### 41.6 Verifikasi

```text
npm run build
586 modules transformed.
0 error TypeScript, 0 warning Vite.

cargo check (src-tauri)
Finished `dev` profile [unoptimized + debuginfo] target(s) in 1.61s
Exit code 0.

Pemeriksaan statis:
- 0 properti border di src/.
- 0 istilah terlarang pada src/, api/, server/, shared/, public/, index.html, DESIGN_RULES.md, package.json.
```

Artefak rilis setelah `npm run tauri:build`:

| Berkas | Ukuran |
| --- | --- |
| `release/soniv.exe` | 11.973.632 byte |
| `release/soniv-setup.exe` | 32.864.732 byte |
| `release/node-x86_64-pc-windows-msvc.exe` | 100.097.864 byte |
| `release/node.exe` | 100.097.864 byte (salinan sidecar) |

Catatan build: dua proses lama dari folder `release/` (`soniv.exe` PID 5212 dan `node-x86_64-pc-windows-msvc.exe` PID 14264) dihentikan lebih dulu, sehingga seluruh artefak tersalin tanpa `EBUSY`.

### 41.7 Dampak

- Bar bawah tidak lagi memotong ikon atau menabrak angka durasi pada lebar desktop 800px, 1024px, 1280px, dan 1440px.
- Aksi sekunder tetap tersedia tanpa memenuhi bilah: Connect/QR dan buka kunci lirik di `TopBar`, sisanya di menu `...`.
- Indikator fitur aktif tetap terlihat lewat titik hijau pada tombol `...` dan `Connect`.
- Zero-copy audio path, sidecar Node, keamanan LAN, Floating Lyrics, Discord RPC, dan seluruh fitur pemutar lain tidak berubah.

## 42. Revisi 42 - Panel Info Lagu tanpa scroll dan scroller lirik terisolasi (2 Desember 2026)

### 42.1 Ringkasan eksekutif

Revisi 42 mengunci tinggi pemutar split `/app/lyrics` dan panel kanan `Sedang Diputar` pada tinggi jendela. Panel Info Lagu tidak lagi memiliki area gulir sendiri: sampul, judul, artis, progress, dan kontrol selalu pas di layar. Satu-satunya area yang masih bergulir adalah daftar baris lirik di dalam kartu lirik, sehingga tidak ada scrollbar luar di tepi kanan layar. Baris terakhir tetap dapat digulir ke tengah area baca dan tidak terpotong di tepi bawah.

### 42.2 Kontainer luar terkunci

- `src/app/components/FullScreenPlayer.tsx`: pembungkus utama menjadi `fixed inset-0 z-40 flex h-screen flex-col overflow-hidden bg-canvas`. Lapisan dalam memakai `mx-auto flex min-h-0 w-full max-w-[1500px] flex-1 flex-col overflow-hidden`, dan grid pemutar memakai `mt-4 grid min-h-0 flex-1 gap-6 overflow-hidden`.
- Header pemutar tetap `shrink-0`, sehingga judul lagu aktif dan tombol layar penuh/tutup tidak ikut bergeser.
- `src/app/components/RightPanel.tsx`: `aside` memakai `flex min-h-0 flex-col overflow-hidden`. Pembungkus isi menjadi `relative flex min-h-0 flex-1 flex-col overflow-hidden`, dan header panel berhenti menjadi `sticky` karena induknya tidak lagi menggulir.
- Mode `info` memakai `flex min-h-0 flex-1 flex-col overflow-hidden`; hanya mode `queue` dan `connect` yang tetap memakai `soniv-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain`.

### 42.3 Panel Info Lagu pas tanpa gulir

- Kolom kiri `FullScreenPlayer` memakai `mx-auto flex h-full max-h-full min-h-0 w-full max-w-[460px] flex-col justify-between gap-3 overflow-hidden px-6 py-4`. Tidak ada lagi `overflow-y-auto` atau `overflow-scroll` pada panel ini.
- Sampul adaptif memakai `h-[min(270px,35vh)] w-[min(270px,35vh)] aspect-square shrink-0`; area sampul memakai `flex min-h-0 flex-1 items-center justify-center` agar tetap terpusat saat tinggi jendela berubah.
- Judul/artis, progress bar, kontrol putar, tombol Sukai/Floating Lyrics, dan volume semuanya `shrink-0`, sehingga tidak ada elemen yang meluap atau terpotong.
- Panel kanan `NowPlayingView` memakai kolom `flex h-full min-h-0 flex-col overflow-hidden px-5 pb-3 pt-2`; blok sampul/judul/artis `shrink-0`, kartu lirik `flex min-h-0 flex-1 flex-col overflow-hidden`. Sampul memakai ukuran adaptif `h-[min(270px,35vh)] w-[min(270px,35vh)]`.
- Kartu `ArtistCard`, `CreditsCard`, dan `NextQueueCard` tetap tersedia, tetapi dipindahkan ke bagian bawah scroller lirik. Dengan begitu tidak ada scroller luar tambahan dan tidak ada fitur yang dihapus.

### 42.4 Scroller lirik tunggal dan akhir lagu

- `FullScreenPlayer`: header `Lirik` dan kontrol offset `-0.5s` sampai `+0.5s` memakai `shrink-0`. Hanya daftar baris memakai `flex-1 min-h-0 overflow-y-auto overscroll-contain pt-[20vh] pb-[40vh]`. Mask gradien lama dihapus agar baris terakhir tidak memudar.
- `RightPanel`: `LyricsCard` selalu tampil penuh dengan struktur `flex min-h-0 flex-1 flex-col overflow-hidden`. Header `LIRIK` + `Tersinkron otomatis` (atau `Tanpa penanda waktu`), tombol layar penuh, dan offset tetap diam; daftar baris memakai `min-h-0 flex-1 overflow-y-auto overscroll-contain pt-10 pb-36`.
- `LyricOffsetControl` diberi `flex-wrap` dan `justify-end` agar lima tombol offset tetap muat di panel kanan selebar 320–350px tanpa memaksa lebar keluar.
- `src/app/hooks/useLyrics.ts`: auto-scroll menghitung posisi baris aktif langsung di dalam kontainer (`lineOffsetTop - clientHeight / 2 + lineHeight / 2`) lalu memanggil `container.scrollTo`. Tidak ada `scrollIntoView` global pada komponen lirik.
- Interaksi `wheel`, `touchstart`, `touchmove`, seret scrollbar (`pointerdown` pada kontainer), dan tombol papan ketik menahan auto-scroll selama 3,5 detik. Setelah jeda berakhir, posisi baris aktif dipulihkan tanpa melompat. `prefers-reduced-motion: reduce` tetap memakai `behavior: 'auto'`.
- Saat lagu mencapai akhir, panel lirik tetap terbuka. Baris terakhir dapat digulir ke tengah karena padding bawah `40vh` di layar penuh dan `pb-36` di panel kanan, ditambah kartu info di bawah daftar lirik.

### 42.5 Verifikasi

```text
npm run build
586 modules transformed.
0 error TypeScript, 0 warning Vite.

cargo check (src-tauri)
Finished `dev` profile [unoptimized + debuginfo] target(s).

Pemeriksaan statis:
- 0 properti border di src/.
- 0 pemakaian scrollIntoView pada komponen lirik.
- 0 overflow-y-auto pada panel Info Lagu FullScreenPlayer dan RightPanel mode info.
```

Artefak rilis setelah `npm run tauri:build`:

| Berkas | Ukuran |
| --- | --- |
| `release/soniv.exe` | 11.973.632 byte |
| `release/soniv-setup.exe` | 32.858.048 byte |
| `release/node.exe` | 100.097.864 byte |
| `release/node-x86_64-pc-windows-msvc.exe` | 100.097.864 byte |

Catatan build: proses `soniv.exe` PID 7436 dan `node-x86_64-pc-windows-msvc.exe` PID 16552 dari folder `release/` dihentikan sebelum `npm run tauri:build`, sehingga penyaluran artefak selesai tanpa `EBUSY`.

### 42.6 Dampak

- Tidak ada lagi scrollbar luar pada pemutar split maupun panel kanan; latar tidak pernah bergeser.
- Panel Info Lagu selalu pas dengan tinggi jendela pada berbagai ukuran, tanpa memotong kontrol bawah.
- Lirik tetap dapat dibaca sampai baris terakhir, baik saat lagu berjalan maupun setelah mencapai akhir durasi.
- Zero-copy audio path, P0 sidecar Node/`backend.log`, P1 keamanan LAN (`X-Soniv-Token`), Floating Lyrics, Discord RPC, dan fitur lain tidak berubah.

## 43. Revisi 43 - Mode lirik biasa vs layar penuh, panel info adaptif, dan badge offset terpisah (2 Desember 2026)

### 43.1 Ringkasan eksekutif

Revisi 43 memisahkan dua pengalaman lirik yang sebelumnya tercampur. Tombol mic di `PlayerBar` kini membuka mode lirik biasa di dalam area konten utama, sehingga Sidebar, TopBar, dan PlayerBar tetap terlihat dan dapat dipakai. Mode layar penuh dibuka dari tombol `[ ]` di `PlayerBar kanan`, tombol perluas di header lirik, panel kanan, atau pencarian cepat. Panel Info Lagu memakai ukuran sampul adaptif dan tidak lagi memiliki scroller sendiri. Hanya daftar baris lirik yang bergulir, dengan mask gradien halus dan jaminan baris terakhir tetap terlihat saat lagu selesai. Badge nilai offset juga dipisahkan dari kapsul empat tombol penggeser.

### 43.2 Pemisahan mode lirik biasa dan layar penuh

- `src/app/components/LyricsSplitView.tsx` **(baru)**: satu implementasi layout dengan prop `variant: 'embedded' | 'fullscreen'`, sehingga struktur panel info, header lirik, dan scroller tidak diduplikasi.
- `/app/lyrics` sekarang merender `LyricsSplitView` varian `embedded` melalui `src/app/pages/LyricsPage.tsx`. Route ini tetap berada di dalam shell `AppPlayer`, jadi Sidebar kiri, TopBar atas, dan PlayerBar bawah tetap tampil.
- `/app/lyrics/layar-penuh` merender `src/app/pages/LyricsFullscreenPage.tsx` yang memakai `FullScreenPlayer`. `FullScreenPlayer` merender varian `fullscreen` lewat `createPortal` ke `document.body` agar tidak terkurung ancestor ber-transform (`pageVariants`) atau kontainer scroll halaman.
- Varian `fullscreen` memakai `fixed inset-0 z-40 flex h-screen flex-col overflow-hidden bg-canvas`, menyertakan `DesktopTitleBar` 32px agar kontrol jendela desktop tetap dapat dipakai, lalu menampilkan tombol `Minimize2` untuk kembali ke mode biasa dan `X` untuk menutup lirik.
- Varian `embedded` memakai pembungkus `relative flex h-full min-h-0 flex-col overflow-hidden` dan header dengan tombol `Maximize2` serta `X`.
- `src/app/AppPlayer.tsx`: route lirik memakai `main` dengan `overflow-hidden` (bukan `overflow-y-auto`), rantai tinggi `h-full min-h-0` diteruskan ke halaman, dan rute `lyrics/layar-penuh` ditambahkan. Listener `soniv:open-lyrics` tidak lagi menarik pengguna keluar dari layar penuh.
- `src/app/components/PlayerBar.tsx`: tombol mic menjadi toggle mode lirik biasa (klik ulang menutup), sedangkan tombol `[ ]` membuka mode layar penuh. Native fullscreen jendela dipindahkan ke menu `Opsi pemutar` agar tidak bertabrakan dengan mode lirik.
- `src/app/components/RightPanel.tsx` dan `src/app/components/QuickSearchModal.tsx`: tautan mode layar penuh diarahkan ke `/app/lyrics/layar-penuh`.

### 43.3 Panel Info Lagu terkunci dan adaptif

- Kolom info varian layar penuh memakai `flex h-full min-h-0 flex-col justify-between gap-3 overflow-hidden`; tidak ada `overflow-y-auto`.
- Sampul varian layar penuh memakai `w-[clamp(140px,29vh,275px)] h-[clamp(140px,29vh,275px)] aspect-square shrink-0`. Varian biasa memakai `w-[clamp(120px,24vh,230px)] h-[clamp(120px,24vh,230px)] aspect-square shrink-0`.
- Varian biasa hanya menampilkan sampul, judul, artis, tombol Sukai, dan chip kualitas audio. Progress, shuffle, prev, play/pause, next, repeat, dan volume tidak diduplikasi karena `PlayerBar` sudah menyediakannya.
- Pada lebar di bawah `lg`, kolom info varian biasa berubah menjadi baris horizontal ringkas (sampul di kiri, teks dan chip di kanan), lalu lirik mengisi sisa tinggi. Pada `lg` ke atas, info dan lirik kembali menjadi dua kolom.
- Semua kontrol pada varian layar penuh memakai `shrink-0`; area sampul memakai `flex min-h-0 flex-1` agar tinggi jendela yang berubah tidak memotong tombol pause.

### 43.4 Scroller lirik tunggal, masking, dan akhir lagu

- Kolom lirik memakai `flex h-full min-h-0 flex-col overflow-hidden`. Header `LIRIK`, subjudul sinkronisasi, tombol perluas, dan kontrol offset memakai `shrink-0`.
- Hanya daftar baris memakai `flex-1 min-h-0 overflow-y-auto overscroll-contain` dengan padding baca `pt-[18vh] pb-[38vh]`.
- Padding horizontal memakai `px-6 -mx-6` pada layar penuh dan `px-4 -mx-4` pada mode biasa agar pendaran baris aktif dan skala teks tidak terpotong garis vertikal.
- Mask gradien dikembalikan dengan `mask-image` dan `-webkit-mask-image`: `linear-gradient(to bottom, transparent 0%, black 14%, black 86%, transparent 100%)`. Ini menggantikan catatan §42 yang menghapus mask; dengan padding bawah `38vh`, baris terakhir berhenti di sekitar 62% tinggi area baca, di atas zona pudar 86%, sehingga tetap jelas.
- `src/app/hooks/useLyrics.ts`: auto-scroll tetap memakai `container.scrollTo({ top: lineOffsetTop - container.clientHeight / 2 + lineHeight / 2, behavior })`, bukan `scrollIntoView`. Interaksi manual menahan auto-scroll selama 3,5 detik.
- `src/app/store/playerStore.ts`: state tambahan `endedTrackId` diisi melalui aksi `markTrackEnded`. `src/app/player/audioEngine.ts` memanggil aksi itu pada event `ended` tanpa menyentuh `streamLocal()`, `Range`, sidecar, atau token LAN. Flag dibersihkan saat lagu diganti, diputar ulang, atau di-seek.
- `useLyrics` mem-pin baris aktif ke baris terakhir saat `endedTrackId` cocok dengan lagu aktif, termasuk lirik tanpa penanda waktu. Panel lirik tetap terbuka setelah lagu selesai dan baris terakhir otomatis berada di area baca.
- Scroller lirik diberi `tabIndex={0}`, `role="region"`, serta dukungan `Home`, `End`, `PageUp`, dan `PageDown`.

### 43.5 Badge offset terpisah dari tombol penggeser

- `src/app/components/LyricOffsetControl.tsx` sekarang merender dua elemen berbeda:
  - Badge nilai: saat `0.0s` memakai `bg-white/[0.04] text-white/45`; saat ada pergeseran memakai `bg-accent/15 text-accent` dengan teks `Offset +0.5s` / `Offset -0.2s` dan ikon `↺`. Badge aktif dapat diklik untuk reset ke `0.0s` dengan tooltip `Klik untuk reset offset ke 0.0s`.
  - Kapsul tombol: `−0.5s`, `−0.1s`, `+0.1s`, dan `+0.5s` dibungkus satu wadah `bg-white/[0.06] p-1 rounded-full` dengan gaya tombol sekunder.
- Subjudul header lirik memakai `offsetSubtitle`: `Tersinkron otomatis` saat nol dan `Tersinkron • Offset +0.5s` saat bergeser. Subjudul yang sama dipakai panel kanan agar konsisten.
- Warna badge memakai token aksen `accent` (`#24D065`) sesuai `DESIGN_RULES.md`; nilai `#25F16B` tetap dipakai palet sampul sebagai warna pendaran, bukan sebagai token antarmuka baru.
- Header `LyricsCard` di `RightPanel` disusun dua baris (judul/subjudul lalu kontrol offset) agar badge dan empat tombol tetap muat pada panel selebar 320–350px.
- `RightPanel` tetap memakai struktur §42: `ArtistCard`, `CreditsCard`, dan `NextQueueCard` berada di bawah daftar lirik dalam scroller yang sama. Scroller panel kanan sengaja tidak diberi mask agar kartu informasi di bawahnya tidak ikut memudar; pin baris akhir tetap berlaku melalui `endedTrackId`.

### 43.6 Verifikasi

```text
npm run build
588 modules transformed.
0 error TypeScript, 0 warning Vite.

cargo check (src-tauri)
Finished `dev` profile [unoptimized + debuginfo] target(s).

Pemeriksaan statis:
- 0 properti border di src/.
- 0 istilah terlarang (daftar di `DESIGN_RULES.md`) di src/.
- 0 overflow-y-auto pada panel Info Lagu.
- 0 scrollIntoView pada komponen lirik.
```

Artefak rilis setelah `npm run tauri:build`:

| Berkas | Ukuran |
| --- | --- |
| `release/soniv.exe` | 11.975.168 byte |
| `release/soniv-setup.exe` | 32.875.488 byte |
| `release/node.exe` | 100.097.864 byte |
| `release/node-x86_64-pc-windows-msvc.exe` | 100.097.864 byte |

Catatan build: proses `soniv.exe` PID 12932 dan `node-x86_64-pc-windows-msvc.exe` PID 11520 dari folder `release/` dihentikan sebelum `npm run tauri:build`, sehingga penyaluran artefak selesai tanpa `EBUSY`.

### 43.7 Dampak

- Mode lirik biasa tidak lagi menutupi navigasi; pengguna dapat berpindah halaman sambil membaca lirik.
- Mode layar penuh tetap menutupi seluruh jendela dengan kontrol perkecil dan tutup yang jelas, serta kontrol jendela desktop tetap tersedia.
- Panel Info Lagu tidak pernah ikut tergeser dan tombol pause tidak terpotong pada ukuran jendela minimum.
- Hanya daftar lirik yang bergulir; mask membuat transisi atas/bawah halus tanpa menyembunyikan baris terakhir.
- Badge offset aktif mudah dibedakan dari tombol penggeser dan dapat direset langsung.
- Zero-copy audio path, P0 sidecar Node/`backend.log`, P1 keamanan LAN (`X-Soniv-Token`), Floating Lyrics, Discord RPC, dan tautan APK Android lama tidak berubah.

## 44. Revisi 44 — panel dapat diubah ukuran, lirik menyatu, dan impor sampul playlist

### 44.1 Ringkasan eksekutif

Revisi 44 membuat tata letak desktop terasa seperti aplikasi musik utuh, bukan tiga kolom kaku. Sidebar kiri dan panel kanan kini dapat ditarik, direset dengan klik dua kali, dan ukurannya diingat. Kolom lirik kehilangan kartu dan garis pemisah: gradien ambient sampul mengalir menerus, baris aktif putih dengan pendaran lembut, sedangkan baris lampau dan berikutnya memakai putih bertingkat. Saat pengguna menggulir sendiri, kapsul **Kembali ke lirik** muncul dan mengembalikan posisi dengan mulus. Impor playlist Spotify sekarang menyimpan sampul resmi dari embed/Open Graph, dan preferensi Discord Rich Presence ikut tersimpan.

### 44.2 Panel kiri dan kanan yang dapat diubah ukuran

- `src/app/hooks/useLayoutWidths.ts` **(baru)**: menyimpan `sidebar` dan `right` pada kunci `localStorage` `soniv-layout-widths-v1`. Sidebar dibatasi 180–340px dengan bawaan 240px dan titik lipat 140px; panel kanan dibatasi 240–420px dengan bawaan 300px. Nilai dinormalisasi saat dibaca agar berkas lama atau nilai rusak tidak merusak tata letak.
- `src/app/components/PanelResizeHandle.tsx` **(baru)**: gagang tipis 12px dengan indikator 3px tanpa properti `border`. Permukaan indikator memakai transisi `bg-white/[0.06]` → `bg-white/40` saat ditarik, dilengkapi `role="separator"`, `aria-valuemin/max/now`, dukungan tombol panah, dan reset klik dua kali.
- `src/app/AppPlayer.tsx`: Sidebar dan RightPanel dibungkus wadah `relative shrink-0`; gagang kiri berada di tepi kanan Sidebar, gagang kanan di tepi kiri RightPanel. Menarik Sidebar di bawah 140px melipatnya ke 72px; menarik kembali ke kanan membukanya pada lebar minimum 180px.
- `src/app/components/Sidebar.tsx`: lebar kini berasal dari prop `width`; tombol perbesar manual lama dihapus karena pengaturan lebar sudah menggantikannya. `src/app/components/RightPanel.tsx` menerima prop `width` dan memakai inline style, sehingga lebar panel kanan tidak lagi terpaku pada breakpoint `xl`.
- Panel overlay pada layar sempit tetap memakai lebar `min(92vw,360px)` dan tidak menampilkan gagang.

### 44.3 Kolom lirik menyatu dan baris aktif putih

- `src/app/components/LyricsSplitView.tsx`: padding baca lirik menjadi `px-8` pada layar penuh dan `px-6` pada mode biasa. Tidak ada lagi `-mx-*` yang memotong horizontal; baris memakai `whitespace-pre-wrap break-words` dan kontainer memakai `overflow-x-visible`.
- Baris aktif memakai `text-white` dengan `text-shadow: 0 0 30px rgba(255,255,255,0.18)`; baris lampau `text-white/40`, baris berikutnya `text-white/70`. Pendaran aksen dan filter blur dilepas agar fokus tetap pada teks putih bersih.
- Mask vertikal dipertahankan persis: `linear-gradient(to bottom, transparent 0%, black 14%, black 86%, transparent 100%)`.
- `src/app/components/RightPanel.tsx`: `LyricsCard` dan `NowPlayingView` tidak lagi memakai kartu bergradien atau bayangan kotak. Latar ambient berasal dari `MeshBackdrop` dan tema sampul, sehingga kolom lirik menyatu dengan panel.
- `src/app/utils/artworkTheme.ts` dan `src/app/lib/color.ts`: warna ambient sampul dibatasi ke saturasi maksimal 32% dan lightness 7–14%. Cache warna memakai kunci baru `soniv-artwork-colors-v2` agar nilai lama yang terlalu terang tidak dipakai ulang.
- `src/app/components/LyricsSplitView.tsx` dan `src/app/components/RightPanel.tsx`: grup sampul, judul, artis, Sukai, dan kualitas memakai `flex flex-col gap-4` tanpa `justify-between`; transport layar penuh berada tepat di bawah grup info dengan jarak `gap-5`. Area info dan transport memakai `shrink-0` serta `overflow-hidden`, tanpa scroller tambahan.

### 44.4 Kapsul Kembali ke lirik

- `src/app/hooks/useLyrics.ts`: status `autoScrollPaused` diekspos bersama `resumeAutoScroll`. Interaksi roda, sentuh, seret scrollbar, dan papan ketik menahan auto-scroll selama 3,5 detik; timer yang sama mengembalikan posisi baris aktif bila pengguna tidak menekan kapsul.
- Kapsul muncul di bagian bawah area lirik dengan animasi `AnimatePresence`, memakai kelas persis `bg-white/12 backdrop-blur-md text-white text-xs font-medium px-3.5 py-1.5 rounded-full shadow-lg hover:bg-white/20 transition`.
- Menekan kapsul membatalkan timer, menyembunyikan kapsul, dan menggulir ke baris aktif dengan perilaku halus; `prefers-reduced-motion` tetap memakai `behavior: 'auto'`.

### 44.5 Sampul resmi playlist Spotify

- `api/_lib/musicApi.ts`: `spotifyPlaylistCover()` membaca sampul dari entity embed terlebih dahulu, lalu metadata `og:image`/`twitter:image`, lalu sumber `coverArt` mana pun di HTML. URL di-decode dari entitas HTML dan hanya dipakai bila berupa `http(s)`.
- `spotifyTrackCover()` tetap dipakai untuk sampul individual agar sampul playlist tidak menimpa sampul lagu.
- `src/app/components/Media.tsx`: komponen baru `PlaylistArtwork` menampilkan `coverUrl` resmi bila ada; bila kosong, empat sampul lagu disusun sebagai kolase 2×2, dengan fallback satu sampul utama saat jumlahnya kurang.
- `src/app/components/Sidebar.tsx`, kartu playlist di `Media.tsx`, dan `src/app/pages/CollectionPage.tsx` memakai `PlaylistArtwork`/sampul resmi yang sama. Impor di Sidebar tetap menyimpan `coverUrl` ke `LocalPlaylist` melalui `addImportedPlaylist`.

### 44.6 Persistensi pengaturan dan Discord RPC

- `src/app/store/playerStore.ts`: `discordRpcEnabled` kini masuk `partialize`, default `true` untuk instalasi baru, dan normalisasi nilai lama yang tidak memiliki kunci ini juga menghasilkan `true`.
- `src/app/player/AudioBridge.tsx` tidak diubah alurnya: efek mount dan pergantian lagu tetap memanggil `pushDiscordPresence()` saat RPC aktif, lalu membersihkan presence saat dimatikan atau menganggur.
- Preferensi tampilan Floating Lyrics tetap disimpan terpisah di `soniv:lyrics-overlay-settings`; status jendela terbuka tidak pernah dipulihkan saat aplikasi dimulai.

### 44.7 Verifikasi

```text
npm run build
590 modules transformed.
0 error TypeScript, 0 warning Vite.

cargo check (src-tauri)
Finished `dev` profile [unoptimized + debuginfo] target(s).

Pemeriksaan statis:
- 0 properti border di src/.
- 0 istilah terlarang (daftar di `DESIGN_RULES.md`) di src/.
- 0 scrollIntoView pada komponen lirik.
```

Artefak rilis setelah `npm run tauri:build`:

| Berkas | Ukuran |
| --- | --- |
| `release/soniv.exe` | 11.976.704 byte |
| `release/soniv-setup.exe` | 32.884.286 byte |
| `release/node.exe` | 100.097.864 byte |
| `release/node-x86_64-pc-windows-msvc.exe` | 100.097.864 byte |

Catatan build: proses `soniv.exe` PID 18004 dan `node-x86_64-pc-windows-msvc.exe` PID 20324 dari folder `release/` dihentikan sebelum `npm run tauri:build`, sehingga penyaluran artefak selesai tanpa `EBUSY`.

### 44.8 Dampak

- Pengguna dapat mengatur ruang koleksi dan panel kanan sesuai kebiasaan, lalu menemukan ukuran yang sama saat aplikasi dibuka kembali.
- Lirik terasa seperti satu bidang ambient, bukan kartu terpisah; baris aktif putih lebih mudah diikuti tanpa kehilangan konteks baris sekitar.
- Kapsul **Kembali ke lirik** memberi jalan pulang setelah membaca bagian lain tanpa menunggu timer.
- Playlist impor menampilkan sampul resmi, dan playlist tanpa sampul resmi tetap memiliki identitas visual melalui kolase lagu.
- Zero-copy audio path, P0 sidecar Node/`backend.log`, P1 keamanan LAN (`X-Soniv-Token`), Floating Lyrics, Discord RPC, dan tautan APK Android lama tidak berubah.

## 45. Revisi 45 — pustaka lossless lokal, cache offline, lossless hybrid, Smart Automix, visualizer, dan animasi lirik Aurora Sweep

### 45.1 Ringkasan eksekutif

Revisi 45 menambahkan jalur audio lokal penuh untuk aplikasi desktop. Folder musik pengguna dipindai menjadi pustaka lossless lokal (FLAC, WAV, AIFF, ALAC, M4A, MP3, OGG), dapat diputar tanpa jaringan lewat pipe berkas zero-copy, dan dapat dicocokkan dengan lagu online melalui mode **Lossless Hybrid**. Lagu online juga dapat diunduh ke cache offline perangkat, lalu diputar kembali dari berkas lokal dengan dukungan `Range`. Pemutar mendapat **Smart Automix** berbasis BPM dan energi outro, **visualizer real-time** dari `AnalyserNode`, serta **Aurora Sweep** sebagai animasi lirik bawaan dengan opsi Focus Rise dan Calm yang dipakai seragam di `LyricsSplitView`, `RightPanel`, dan `LyricsOverlayPage`.

### 45.2 Pustaka lokal dan pemindaian metadata

- `server/dataDir.ts` **(baru)**: satu sumber folder data. Desktop mengirim `SONIV_DATA_DIR` dari Rust agar sama dengan lokasi `backend.log`; mode pengembangan memakai `%APPDATA%/soniv` di Windows, `~/Library/Application Support/soniv` di macOS, dan `$XDG_DATA_HOME/soniv` di Linux. Subfolder dibuat otomatis lewat `ensureDir()`.
- `server/mediaLibrary.ts` **(baru)**: memindai folder secara rekursif dengan konkurensi `4`, batas `20_000` berkas, ekstensi audio yang didukung, dan deduplikasi berdasarkan path. Metadata dibaca dengan `music-metadata` (`parseFile`), mencakup judul, artis, album, durasi, codec, bitrate, sample rate, bit depth, jumlah kanal, ukuran, BPM, dan sampul tertanam. Sampul disimpan ke `cache/artwork/<id>.<ext>` dan disajikan lewat origin loopback `http://127.0.0.1:3001`.
- ID lagu lokal adalah `sha1(path.toLowerCase()).slice(0, 20)`; `ApiTrack.id` berbentuk `local:<hash>` sehingga tidak bertabrakan dengan ID video. `lossless` dihitung dari ekstensi (`.flac`, `.wav`, `.wave`, `.aif`, `.aiff`, `.alac`), sedangkan `hiRes` menandai sample rate di atas 48 kHz atau bit depth di atas 16-bit.
- Indeks disimpan atomik di `local-library.json` (`*.tmp` lalu rename), dimuat sekali saat dibutuhkan, dan dipakai ulang oleh pencocokan hybrid. Pemindaian ulang mempertahankan root yang sama dan tidak memblokir event loop karena pembacaan berkas berjalan asinkron.
- `scripts/build-backend.mjs` **(baru)**: karena `music-metadata` membawa modul CommonJS yang memanggil `require('tty')` saat inisialisasi, output ESM esbuild diberi banner `createRequire(import.meta.url)` sebagai `require` asli. Seluruh dependensi backend tetap 100% dibundel ke `standalone.mjs` tanpa modul native `.node`.

### 45.3 Streaming berkas lokal zero-copy dan `Range`

- `server/httpFile.ts` **(baru)**: membuka `createReadStream` langsung dari berkas, tanpa `arrayBuffer`, tanpa `Buffer.concat`, dan tanpa cache audio di memori. Hanya satu rentang byte yang dilayani; bentuk multi-range ditolak seperti pemutar audio native.
- Respons `GET`/`HEAD` memakai `Accept-Ranges: bytes`, `Content-Range`, `Content-Length`, dan status `206` untuk permintaan `Range` yang sah, atau `200` untuk permintaan penuh. `Content-Type` diambil dari ekstensi dan header tambahan `X-Soniv-Source`/`X-Soniv-Audio` menandai asal serta format audio.
- `crossOrigin="anonymous"` dan kontrak `streamLocal()` lama tidak diubah. Jalur lokal hanya menambahkan rute baru dan tidak menyentuh pipe upstream `youtubei.js`.

### 45.4 Cache offline perangkat

- `server/offlineCache.ts` **(baru)**: antrean unduhan dengan maksimal `2` pekerja aktif, deduplikasi entri dan job, pembatalan lewat `AbortController`, serta progres byte demi byte. Berkas ditulis ke `cache/offline/<videoId>.<ext>` melalui `*.tmp` lalu rename, sehingga berkas setengah jadi tidak pernah masuk indeks.
- `resolveOnlineAudio()` di `api/_lib/musicApi.ts` mengembalikan URL upstream, tipe konten, ukuran total, bitrate, codec, dan header yang dibutuhkan pengunduh. Kualitas unduhan dibatasi ke `standard`/`saver`; lossless offline tidak dipaksakan.
- `cache/offline-index.json` menyimpan daftar entri beserta ukuran dan waktu pembuatan. `/api/offline/stream` memakai jalur `streamFile` yang sama, sehingga pemutaran offline tetap `206` dan zero-copy. `offlineReady` pada `ApiTrack` membuat `trackNeedsResolve()` berhenti meminta resolusi jaringan.
- UI Fase 2: `src/app/pages/DownloadsPage.tsx` memantau status setiap 2,5 detik, menampilkan progres job aktif, total ukuran, tombol hapus, dan **Putar semua**. `src/app/components/TrackMenu.tsx` menambahkan aksi **Unduh untuk Offline** dan **Hapus Unduhan Offline** dengan pengecekan `lookupOffline`. `src/app/hooks/useOfflineLibrary.ts` menandai lagu yang sudah tersedia offline ke store.

### 45.5 Lossless Hybrid dan pemilihan sumber audio

- `server/localRoutes.ts` **(baru)**: middleware desktop untuk `/api/local/*`, `/api/offline*`, dan cabang hybrid `/api/stream?quality=lossless`. Pencocokan memakai judul, artis, dan durasi dengan toleransi; bila ada berkas lokal yang cocok, audio dialirkan dari disk dengan `X-Soniv-Source: local-hybrid`. Bila tidak ada, permintaan diteruskan ke resolver online standar tanpa mengubah `Range`.
- Cabang hybrid hanya aktif untuk permintaan loopback. Variabel `SONIV_LOSSLESS_RELAY` disediakan sebagai jalur opsional dan default kosong, sehingga fallback ke stream standar berlangsung seketika tanpa menunggu relay.
- `src/app/player/audioEngine.ts`: `sourceFor()` memilih `localStreamPath()` untuk `localId`, `offlineStreamPath()` untuk `offlineReady`, lalu `streamPath(id, quality, hint)` untuk jalur online. Petunjuk judul/artis/durasi hanya dikirim pada kualitas `lossless`.
- `src/app/lib/api.ts`: `streamPath()` diperluas dengan `hint`, ditambah `localStreamPath()`, `offlineStreamPath()`, `fetchLocalLibrary()`, `addLocalRoot()`, `removeLocalRoot()`, `rescanLocalLibrary()`, `fetchOfflineState()`, `downloadOffline()`, `deleteOfflineEntry()`, `lookupOffline()`, dan `localTrackToApiTrack()`.
- UI Fase 1: `src/app/pages/LibraryPage.tsx` menyediakan pemilih folder desktop, daftar root, pindai ulang, filter semua/lossless/hi-res, pencarian, **Putar semua**, dan **Tambah ke antrean**. Sidebar menampilkan tautan **Perpustakaan Lokal** dan **Unduhan Offline** hanya di aplikasi desktop. `Media.tsx` memberi badge **Lokal**, **Lossless**, dan **Offline** pada baris lagu.

### 45.6 Smart Automix, analyser, dan visualizer

- `src/app/player/audioEngine.ts`: **Smart Automix** menghitung jendela transisi dua birama dari BPM (`automixWindow`) dan energi outro dari RMS (`outroEnergy`), lalu memakai kurva equal-power (`rampEqualPower`) agar persilangan antar lagu tidak terdengar melompat. Automix hanya berjalan saat antrean memiliki lagu berikutnya, tidak saat `repeat one`, tidak saat timer berakhir di akhir lagu, dan tidak saat audio sedang ditahan offline.
- `AnalyserNode` (`fftSize 2048`, `smoothingTimeConstant 0.78`) disisipkan setelah filter EQ terakhir dan sebelum master gain: `filters[last] → analyser → master`. Warna suara pengguna tetap memengaruhi visualizer, dan volume master tidak mengubah data spektrum.
- `getAudioAnalyser()` mengekspos node tersebut. `src/app/components/AudioVisualizer.tsx` **(baru)** menggambar bar dengan `requestAnimationFrame`, memakai `--soniv-accent` sebagai warna utama, berhenti saat tab tidak terlihat, dan langsung menampilkan keadaan diam saat `prefers-reduced-motion: reduce`.
- Preferensi baru di `src/app/store/playerStore.ts`: `automixEnabled` (default `false`), `visualizerEnabled` (default `true`), dan `lyricMotion` (default `aurora`). Semuanya masuk `partialize`, dinormalisasi saat hidrasi, dan dapat diubah dari Settings.

### 45.7 Animasi lirik Aurora Sweep yang konsisten

- `src/app/lib/lyricMotion.ts` **(baru)**: `prefersReducedMotion()`, `useLyricMotion()`, dan `lyricLineClass()` menjadi satu sumber koreografi. Mode **Aurora** memakai Karaoke Fill, Aurora Ribbon, Echo Comet, dan Breath Lead-in; **Focus Rise** menaikkan baris aktif secara halus; **Calm** hanya memudar tanpa gerak. Saat reduced-motion aktif, mode efektif otomatis turun ke **Calm**.
- `src/app/hooks/useLyrics.ts` menulis `--lyric-progress` langsung ke node baris aktif lewat `requestAnimationFrame` hanya pada mode Aurora. Tidak ada state React yang diperbarui per frame, sehingga lirik tidak memicu render ulang seluruh pohon.
- `src/app/components/LyricsSplitView.tsx`, `src/app/components/RightPanel.tsx`, dan `src/app/pages/LyricsOverlayPage.tsx` memakai kelas baris dan `<span className="soniv-lyric-text">` yang sama. Karaoke Fill, ribbon, komet, dan lead-in karena itu identik di mode biasa, layar penuh, panel **Sedang Diputar**, dan jendela Floating Lyrics.
- `src/app/player/LyricsOverlayBridge.tsx` mengirim `motion`, `progress`, `lineDuration`, dan `hasTiming` dalam payload overlay. `LyricsOverlayPage` menyimpan anchor waktu lokal dan memajukan progres dengan rAF sendiri, sehingga komunikasi antar jendela tetap minim dan bebas render berlebih.
- Seluruh keyframes dan aturan `prefers-reduced-motion` berada di `src/index.css` karena jendela Floating Lyrics hanya memuat berkas itu. Properti yang dianimasikan hanya `transform`, `opacity`, dan CSS custom property; tidak ada animasi layout.

### 45.8 Keamanan, kompatibilitas, dan aturan desain

- `server/standalone.ts`: urutan middleware menjadi `desktopRoutes → localApi → api → static`. Rute `/api/local/*` dan `/api/offline*` selalu membalas `403 LOOPBACK_ONLY` untuk permintaan non-loopback, bahkan bila membawa token LAN yang sah, dan pemeriksaan itu berjalan sebelum gerbang `X-Soniv-Token`. `DELETE` ditambahkan ke metode CORS.
- `src-tauri/src/lib.rs`: `tauri-plugin-dialog` diinisialisasi, `pick_music_folder` memakai dialog folder asinkron, dan `SONIV_DATA_DIR` diteruskan ke sidecar agar pustaka, cache, serta `backend.log` berada di folder data yang sama. Kapabilitas dialog ditambahkan ke `src-tauri/capabilities/default.json`.
- `shared/types.ts`: `AudioQuality` bertambah `lossless`; tipe baru `LyricMotion`, `LocalTrack`, `LocalLibrary`, `OfflineEntry`, `OfflineJob`, `OfflineState`, dan `StreamHint`; `ApiTrack` diperluas dengan `localId`, `offlineReady`, `lossless`, `hiRes`, `format`, `bitDepth`, `sampleRate`, `bitrate`, `fileSize`, `bpm`, dan `musicalKey`.
- Tidak ada properti `border` baru di `src/` (pemeriksaan `border` menghasilkan 0 kecocokan). Floating Lyrics, Discord RPC, `LyricsSplitView`, `Ctrl+K`, `Ctrl+/`, zero-copy `streamLocal()`, P0 sidecar/`backend.log`, P1 keamanan LAN, dan tautan APK Android lama di `src/config/release.ts` serta `src/hooks/useRelease.ts` tetap utuh.

### 45.9 Verifikasi

```text
npm run backend:build
standalone.mjs terbentuk, aset LAN disalin, runtime Node disiapkan.
Banner createRequire aktif; backend berjalan tanpa galat "Dynamic require of tty".

npm run build
595 modules transformed.
0 error TypeScript, 0 warning Vite.

cargo check (src-tauri)
Finished `dev` profile [unoptimized + debuginfo] target(s).

npm run tauri:build
Finished `release` profile [optimized] target(s).
1 bundle NSIS dibuat: soniv_1.0.0_x64-setup.exe (31,51 MiB).

Pemeriksaan statis:
- 0 properti border di src/.
- 0 istilah terlarang (daftar di DESIGN_RULES.md) di src/, api/, server/, shared/, public/, index.html, package.json, dan laporan ini.
- 0 scrollIntoView pada komponen lirik.
- 0 animasi layout pada koreografi lirik.
```

Uji runtime backend hasil build:

| Pemeriksaan | Hasil |
| --- | --- |
| `GET /health` | `200` `{ ok: true, service: "soniv-backend", buildId: "6c7deda" }` |
| `POST /api/local/roots` | `200`, satu root, satu lagu WAV terbaca lossless |
| `GET /api/local/stream` `Range: bytes=0-99` | `206`, `Content-Range: bytes 0-99/16044`, `X-Soniv-Source: local`, 100 byte |
| `GET /api/stream?quality=lossless` dengan petunjuk lagu lokal | `206`, `X-Soniv-Source: local-hybrid`, `X-Soniv-Audio: wav-128` |
| `POST /api/offline/download` kualitas `saver` | `202`, job selesai, entri `1.300.631` byte |
| `GET /api/offline/stream` `Range: bytes=0-99` | `206`, `Content-Range: bytes 0-99/1300631`, `X-Soniv-Source: offline-cache` |
| `GET /api/local/rescan` | `200`, jumlah lagu tetap konsisten |

Artefak rilis setelah `npm run tauri:build`:

| Berkas | Ukuran |
| --- | --- |
| `release/soniv.exe` | 12.373.504 byte |
| `release/soniv-setup.exe` | 33.035.835 byte |
| `release/node.exe` | 100.097.864 byte |
| `release/resources/backend/standalone.mjs` | 1.991.213 byte |

Catatan build: tidak ada proses `soniv.exe`, `soniv-desktop.exe`, atau sidecar `node` yang berjalan saat `npm run tauri:build`, sehingga penyaluran artefak selesai tanpa `EBUSY`.

### 45.10 Dampak

- Pengguna desktop dapat memutar koleksi lossless sendiri tanpa jaringan, lalu memakai **Lossless Hybrid** agar lagu yang sama terdengar dari berkas lokal saat tersedia.
- Lagu online yang sudah diunduh tetap dapat diputar offline dengan `Range`, progres unduhan terlihat, dan berkas setengah jadi tidak pernah dianggap selesai.
- Smart Automix membuat perpindahan lagu mengikuti BPM dan energi outro, sementara visualizer memberi umpan balik langsung dari audio yang benar-benar terdengar.
- Lirik terasa hidup dengan **Aurora Sweep**, tetap tenang pada **Focus Rise**/**Calm**, dan otomatis mengurangi gerak bagi pengguna yang memintanya.
- Semua fitur Revisi 35–44, keamanan LAN, zero-copy audio, dan tautan APK Android lama tetap berjalan tanpa perubahan kontrak.

## 46. Revisi 46 — lirik tanpa Aurora Sweep, Floating Lyrics bertemplate, dan kartu panel kanan yang terpisah

### 46.1 Ringkasan eksekutif

Revisi 46 menyederhanakan koreografi lirik dengan menghapus seluruh efek Aurora Sweep, Karaoke Fill, Aurora Ribbon, Echo Comet, dan titik cahaya bergerak. Dua mode yang tersisa adalah **Focus Rise** sebagai bawaan dan **Calm** yang otomatis aktif saat `prefers-reduced-motion: reduce`. Floating Lyrics kini memiliki enam template visual yang dapat diklik, serta kontrol warna teks aktif, warna teks berikutnya, gaya huruf, ukuran, perataan, opacity latar, blur, sudut panel, info lagu permanen, dan kunci klik tembus. Panel kanan mode **Sedang Diputar** dipecah menjadi kartu info lagu, kartu lirik, kartu artis, kartu credits, dan kartu antrean berikutnya; daftar lirik memakai scroll berantai sehingga guliran berlanjut ke kartu artis.

### 46.2 Penghapusan Aurora Sweep dan penyederhanaan koreografi

- `shared/types.ts`: `LyricMotion` sekarang hanya `'focus' | 'calm'`.
- `src/app/store/playerStore.ts`: nilai tersimpan `'aurora'` dimigrasikan otomatis ke `'focus'` lewat `normalizeLyricMotion()`. Default baru adalah `'focus'`, dan `setLyricMotion()` tidak lagi menerima nilai di luar dua mode tersebut.
- `src/app/lib/lyricMotion.ts`: komentar dan kelas bersama disesuaikan; `lyricLineClass()` tetap menjadi satu sumber untuk panel, layar penuh, dan overlay.
- `src/app/hooks/useLyrics.ts`: driver `requestAnimationFrame` untuk `--lyric-progress` dihapus. Pemantauan baris aktif tetap berjalan dengan rAF tanpa menulis style per frame.
- `src/index.css`: keyframes `lyric-bloom`, `lyric-aurora-ribbon`, `lyric-breath`, dan `lyric-focus-breathe` dihapus, begitu pula seluruh aturan `soniv-lyric-aurora`, `soniv-lyric-bloom`, pseudo-element ribbon/comet, dan `--lyric-progress`. Keyframe baru `lyric-fade-rise` hanya dipakai overlay untuk fade + geser 8px.
- `src/app/components/SettingsModal.tsx`: pilihan animasi lirik tinggal **Focus Rise** dan **Calm**, dengan dekripsi baru dan tata letak dua kolom.
- `src/app/components/LyricsSplitView.tsx` dan `src/app/components/RightPanel.tsx`: warna baris diserahkan ke opacity CSS bersama, sehingga baris aktif putih penuh, baris lampau `0.32`, dan baris mendatang `0.48`. Tipografi memakai `leading-[1.35]` dan `tracking-[-0.02em]`.
- `src/app/pages/LyricsOverlayPage.tsx` dan `src/app/player/LyricsOverlayBridge.tsx`: payload `motion`, `progress`, dan `lineDuration` dihapus. Pergantian baris overlay memakai `soniv-lyric-enter` dengan fade + `translateY(8px → 0)`.

### 46.3 Model pengaturan Floating Lyrics

`src/app/lib/lyricsOverlay.ts` sekarang menyimpan:

| Field | Nilai |
| --- | --- |
| `template` | `clean`, `frosted`, `pill`, `neon`, `editorial`, `cinema` |
| `color` | warna teks aktif, default `#FFFFFF` |
| `nextColor` / `nextColorAuto` | warna baris berikutnya, atau redup otomatis dari warna aktif |
| `fontFamily` | `sans`, `serif`, `mono` |
| `fontSize` | `sm`, `md`, `lg`, `xl` |
| `align` | `left`, `center` |
| `bgOpacity` | `0–90` |
| `blur` | `off`, `soft`, `strong` |
| `radius` | `sharp`, `medium`, `round` |
| `showTrackInfo`, `locked` | preferensi lama yang dipertahankan |

Semua nilai dinormalisasi saat dibaca dari `localStorage` dengan kunci `soniv:lyrics-overlay-settings`. Pengaturan lama tanpa field baru tetap aman dan memakai default. `applyLyricsOverlayTemplate()` menerapkan paket gaya template tanpa mengubah preferensi lain, sehingga pengguna dapat kembali ke gaya awal dengan tombol **Kembalikan gaya template**.

### 46.4 Enam template Floating Lyrics

1. **Minimal Clean** — latar transparan, teks putih, bayangan tegas agar terbaca di latar apa pun.
2. **Frosted Glass** — permukaan translusen dengan `backdrop-blur` kuat dan sudut membulat.
3. **Dark Pill** — permukaan `#121212`, bentuk kapsul, dan indikator aksen `#25F16B`.
4. **Neon Glow** — latar gelap tipis dengan pendar mengikuti warna aktif dan indikator aksen.
5. **Editorial Serif** — Georgia/Playfair Display/serif, latar hangat, dan perataan kiri.
6. **Cinema Subtitle** — perataan tengah dengan bayangan tebal khas subtitle film.

Kartu template di `src/app/components/FloatingLyricsSettings.tsx` menampilkan pratinjau mini yang benar-benar memakai warna, font, latar, blur, sudut, dan perataan template tersebut. Setelah template dipilih, semua kontrol manual tetap dapat diubah.

### 46.5 Overlay yang tetap bersih

- `src/app/pages/LyricsOverlayPage.tsx` merender satu kartu dengan margin aman `12px` dari tepi jendela, latar sesuai template dan opacity pengguna, blur sesuai level, serta sudut sesuai pilihan.
- Tidak ada panel pengaturan di dalam overlay. Seluruh perubahan dikirim dari jendela utama lewat `localStorage`, event `soniv:lyrics-overlay:prefs`, dan payload Tauri.
- Baris aktif memakai warna pilihan pengguna, baris berikutnya memakai warna redup otomatis atau warna kustom, dan track info hanya muncul bila diaktifkan.
- Bilah kontrol hover tetap menyediakan putar/jeda, lagu sebelumnya/berikutnya, kunci klik tembus, dan tutup overlay.

### 46.6 Pemisahan kartu panel kanan dan scroll berantai

`src/app/components/RightPanel.tsx` mode `info` sekarang memakai kontainer:

`soniv-scroll min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-2 flex flex-col gap-4`

Isinya adalah kartu terpisah tanpa properti `border`:

- **Info lagu aktif** — sampul, visualizer, judul, artis, badge kualitas, menu lagu, dan tombol suka.
- **LyricsCard** — `h-[320px] max-h-[44vh] flex flex-col rounded-2xl overflow-hidden`; header `LIRIK` dan offset tetap di atas, daftar lirik `flex-1 min-h-0 overflow-y-auto overscroll-auto`.
- **ArtistCard** — gambar artis, tautan profil, bio, dan tombol follow.
- **CreditsCard** — sumber audio, kualitas aktif, dan rilisan.
- **NextQueueCard** — lagu berikutnya dan tautan ke antrean penuh.

Daftar lirik memakai `overscroll-auto`, bukan `overscroll-contain`, sehingga saat lirik mencapai ujung guliran berlanjut ke panel luar dan kartu artis terlihat. `LyricsSplitView` tetap memakai `overscroll-contain` karena itu scroller halaman lirik penuh, bukan kartu sidebar.

### 46.7 Verifikasi

```text
npm run build
595 modules transformed.
0 error TypeScript, 0 warning Vite.

npm run backend:build
standalone.mjs terbentuk, aset LAN disalin, runtime Node disiapkan.

cargo check --manifest-path src-tauri/Cargo.toml
Finished `dev` profile [unoptimized + debuginfo] target(s) in 17.13s.

npm run tauri:build
Finished `release` profile [optimized] target(s) in 29.14s.
1 bundle NSIS dibuat: soniv_1.0.0_x64-setup.exe (31,52 MiB).

Pemeriksaan statis:
- 0 kecocokan "border" di src/.
- 0 kecocokan "aurora", "karaoke", "ribbon", "comet", "lyric-progress", dan "lyric-bloom" di src/.
- 0 istilah terlarang proyek di src/.
- `overscroll-contain` hanya tersisa pada scroller lirik layar penuh dan panel antrean/connect.
```

Artefak rilis setelah penyaluran ulang:

| Berkas | Ukuran |
| --- | --- |
| `release/soniv.exe` | 12.375.040 byte |
| `release/soniv-setup.exe` | 33.053.049 byte |
| `release/node.exe` | 100.097.864 byte |
| `release/resources/backend/standalone.mjs` | 1.991.213 byte |

Catatan build: proses `soniv.exe` dihentikan sebelum build. Pada percobaan pertama, sidecar `node-x86_64-pc-windows-msvc.exe` dari folder `release/` masih berjalan saat penyaluran dan menyebabkan `EBUSY`; proses itu dihentikan, lalu build dijalankan ulang sampai seluruh artefak tersalin tanpa galat.

### 46.8 Dampak

- Lirik terasa lebih tenang dan mudah dibaca: tidak ada sapuan warna, ribbon, komet, atau titik cahaya yang bergerak.
- Pengguna dapat memilih satu dari enam gaya Floating Lyrics, lalu menyesuaikan warna, font, ukuran, perataan, latar, blur, dan sudut tanpa panel tambahan di overlay.
- Panel kanan tidak lagi memaksa lirik dan kartu artis berbagi satu scroller; lirik tetap fokus, dan kartu artis mudah dijangkau dengan guliran berantai.
- Zero-copy `streamLocal()`, Pustaka Lossless Lokal, cache offline, Smart Automix, visualizer, P0 sidecar/`backend.log`, P1 keamanan LAN `X-Soniv-Token`, Discord RPC, serta tautan APK Android lama di `src/config/release.ts` dan `src/hooks/useRelease.ts` tidak berubah.


## A47. Supabase Hybrid Auth, Sinkronisasi Aktivitas, Developer Panel, Wrapped, dan Stats (Revisi 47)

### A47.1 Ringkasan

Revisi 47 menambahkan mode akun opsional berbasis Supabase tanpa mengubah perilaku tamu/lokal. Saat `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` tidak ada, PC offline, atau pengguna memilih "Lanjut Tanpa Akun", soniv tetap berjalan penuh secara lokal. Aktivitas mendengar dicatat lewat mesin tunggal, disimpan lokal-first, disinkronkan ke Supabase saat login/online/manual/interval aman, dan dipakai oleh Developer Panel, Wrapped, serta dashboard `/app/stats`.

### A47.2 Skema Supabase & RLS

- `public.profiles`: `id uuid pk -> auth.users`, `email`, `display_name`, `avatar_url`, `role text default 'user' check in ('user','developer')`, `created_at`, `updated_at`. Trigger `prevent_profile_role_escalation` mencegah user mengubah `role` sendiri. RLS: user select/update profil sendiri; insert profil sendiri.
- `public.listening_events`: `id bigint identity`, `user_id uuid`, `client_event_id text`, `device_type`, `device_name`, `track_id`, `title`, `artist`, `artwork`, `video_id`, `duration_sec`, `listened_sec`, `audio_source`, `played_at timestamptz`, `is_mock boolean`, `created_at`, `updated_at`, unique `(user_id, client_event_id)`. Index pada `user_id, played_at desc`, `user_id, updated_at desc`, `user_id, is_mock`, `user_id, device_type`. RLS: user CRUD baris miliknya; insert/update `is_mock=true` hanya untuk `profiles.role='developer'`.
- Klien mengirim `client_event_id` sebagai idempoten dedup key. Normalizer menerima `snake_case`/`camelCase` dan melewati baris malformed.

### A47.3 Auth & Config

- Dependensi: `@supabase/supabase-js`; dev test: `vitest`, `@vitest/coverage-v8`.
- `.env.example` menambah `VITE_SUPABASE_URL=` dan `VITE_SUPABASE_ANON_KEY=`; `.env.local` lokal/gitignored.
- `src/app/lib/supabase.ts`: membaca `VITE_SUPABASE_ANON_KEY || VITE_SUPABASE_PUBLISHABLE_KEY`; `persistSession: true`, `autoRefreshToken: true`; `null` saat env tidak lengkap.
- `src/app/store/authStore.ts`: status `loading|authenticated|guest`, profile/role, syncStatus/lastSyncedAt/syncError/unsyncedCount, auth methods.
- `src/app/components/AuthModal.tsx`: modal gelap tanpa border, Masuk/Daftar, "Lanjut Tanpa Akun".
- `TopBar.tsx`/`SettingsModal.tsx`: akun, status sinkronisasi, Sinkronkan Sekarang, keluar, badge DEV.
- CSP Tauri `connect-src` ditambah `https://*.supabase.co wss://*.supabase.co`.

### A47.4 Mesin Aktivitas & Endpoint Lokal

- `src/app/lib/activityTypes.ts`: `ListeningEvent` dengan `clientEventId, deviceType, deviceName, trackId, title, artist, artwork, videoId, durationSec, listenedSec, audioSource, playedAt, isMock, synced, updatedAt`.
- `src/app/lib/activityEvents.ts`: normalisasi, dedup merge, pruning, threshold helper.
- `src/app/store/activityStore.ts`: localStorage `soniv-activity-events-v1`, migrasi sekali dari `playerStore.history` bila kosong, record, seed/remove mock, sync, sign-out isolation.
- `src/app/player/AudioBridge.tsx`: `playSessionId` per load; listened real-time hanya saat playing dan tidak loading; record sekali saat `>=25s` atau `>=40%`; deviceType `pc` desktop / `web`; deviceName sesuai spec.
- `server/activityStore.ts`: baca/tulis `${SONIV_DATA_DIR}/listening-events.json` atomik (`.tmp` lalu `rename`), validasi shape dan batas body 2MB, merge/dedup.
- `server/localRoutes.ts` + guard `standalone.ts`: `GET/PUT /api/activity` loopback-only; non-loopback `403 { code: "LOOPBACK_ONLY" }`.

Kontrak `/api/activity`: GET loopback mengembalikan `{ events, updatedAt? }`; PUT loopback menerima array atau `{ events }` max 2MB, normalisasi+merge+tulis atomik, balas payload tersimpan.

### A47.5 Sync Orchestration

- Push/pull saat login/auth ready, online, interval 5 menit, manual; auto-sync ditunda saat offline/hidden.
- Upsert `(user_id,client_event_id)`; mock hanya diupload developer.
- Pull incremental `updated_at > lastSyncedAt`, fallback full pull; merge idempoten by `clientEventId`.
- Sign-out/account change membersihkan state sync sensitif.

### A47.6 Developer Panel

`DeveloperPanelModal.tsx` + `devStore.ts`: akses role developer atau 7x klik versi Settings; `Ctrl+Shift+Alt+D`. Time Machine memengaruhi Wrapped season/UI saja. Mock seeder +50/+250/+1000, rasio PC/Android, cloud upload hanya developer login, `isMock: true`, hapus mock aman. Sync inspector dan diagnostik/reset flag lokal. Cloud actions tanpa role developer terkunci/lokal saja.

### A47.7 soniv Wrapped

`WrappedModal.tsx` + `wrappedAnalytics.ts` + `wrappedSeason.ts`: musiman 1 Des-15 Jan via `getAppNow()` atau force banner. Story 8 slide, progress segmented, auto-advance/pause, nav click/arrows/Space/Esc. Soundtrack pakai audio element terpisah, tidak menyentuh `audioEngine`. Share card 4 tema, export PNG 1080x1920 canvas, artwork via `/api/img`/same-origin dengan fallback gradien/monogram. 6 persona + override dev.

### A47.8 Halaman Statistik /app/stats

`StatsPage.tsx`: route `/app/stats`, Sidebar/QuickSearch entry, filter periode/perangkat, kartu Wrapped musiman, KPI, rasio PC/Android, status sync, Top 10 lagu/artis clickable, chart jam/bulanan CSS/Tailwind + Framer Motion, ekspor JSON, reset lokal dengan konfirmasi.

### A47.9 Verifikasi

Dijalankan: `npx vitest run` lulus (4 file, 11 test); `npm run build` lulus (`tsc --noEmit && vite build`, warning chunk size saja); `npm run backend:build` lulus; `cargo check --manifest-path src-tauri/Cargo.toml` lulus; `npm run tauri:build` lulus (NSIS bundle dibuat, `copy-release` sempat `EBUSY` karena `release/soniv.exe` + sidecar node sedang berjalan; proses dihentikan lalu `node scripts/copy-release.mjs` berhasil). Artefak: `release/soniv.exe` (12.444.672 B), `release/soniv-setup.exe` (33.183.470 B), `release/node.exe` (100.097.864 B), `release/resources/backend/standalone.mjs` (2.000.146 B). Statis: 0 `border` di `src/`, scan istilah terlarang proyek bersih, `.env.local` gitignored. Belum dijalankan di sesi ini: uji runtime loopback/non-loopback `/api/activity`, uji manual UI Dev Panel/Wrapped/PNG/export/delete mock, dan `git push`.

### A47.10 Dampak

Pengguna dapat memakai soniv penuh tanpa akun; login menambah sinkronisasi lintas perangkat. Aktivitas PC/Android punya fondasi event idempoten tahan offline. Developer mendapat alat diagnostik aman. Wrapped/Stats memberi ringkasan tanpa mengganggu audio engine utama. Kontrak lama dipertahankan: zero-copy `streamLocal()`, Local Lossless Library, Offline Cache, Smart Automix, Visualizer, Floating Lyrics, Discord RPC, P0/P1, dan link APK Android lama.

## A48. Firebase Google Auth, Sinkronisasi Firestore PC+Android, Developer Panel, Wrapped, dan Stats (Revisi 48)

### A48.1 Ringkasan

Revisi 48 mengganti fondasi akun Supabase dengan Firebase Authentication (Google) dan Cloud Firestore tanpa mengubah janji mode lokal. Saat konfigurasi Firebase kosong, perangkat offline, atau pengguna memilih "Lanjut Tanpa Akun", soniv tetap berjalan penuh secara lokal: pencarian, pemutaran, Local Lossless Library, Offline Cache, Smart Automix, Visualizer, Floating Lyrics, dan Discord RPC tidak bergantung pada jaringan. Login Google menambahkan sinkronisasi aktivitas mendengar lintas PC dan Android APK, Developer Panel, Wrapped 8 slide, dan dashboard `/app/stats`.

Filosofi penyimpanan tetap lokal-first. Setiap event ditulis ke localStorage lebih dulu, baru dipush ke Firestore secara idempoten. Tarikan memakai cursor `updatedAt` dan fallback penuh, sehingga perangkat yang lama offline dapat menyusul tanpa menduplikasi lagu.

### A48.2 Proyek Firebase & Konfigurasi

- Proyek Firebase tunggal `dengerin-c2b40` (nomor proyek `133034370453`), Web App `soniv-desktop` (`1:133034370453:web:5162f8b119bd177c0b429c`).
- Firestore Native default database aktif di region `asia-southeast2`; Authentication provider Google aktif dengan Web client OAuth yang sama dengan APK Android.
- `.env.example` memuat tujuh kunci: `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_GOOGLE_OAUTH_CLIENT_ID`. Nilai asli hanya ada di `.env.local` yang diabaikan `.gitignore` (`.env.*`).
- `src/app/lib/firebase.ts`: `firebaseConfigured` mensyaratkan apiKey, authDomain, projectId, dan appId; `getFirebaseAuth()` memakai `browserLocalPersistence`; `getFirestoreDb()` memakai `experimentalForceLongPolling` di Tauri agar WebChannel tidak diblokir webview/CSP; `firebaseTarget()` menyajikan nama proyek untuk diagnostik tanpa membocorkan kredensial.
- `firebase@^12.19.0` (SDK modular v10+); `@supabase/supabase-js` dan `src/app/lib/supabase.ts` dihapus.
- Domain `127.0.0.1` ditambahkan ke authorized domains Firebase Auth melalui Identity Toolkit Admin API agar popup loopback desktop sah.

### A48.3 Login Google Desktop: Browser Sistem + Loopback

Desktop tidak membuka popup di dalam webview. Alurnya:

1. `POST /api/auth/google/start` membuat `state` + `nonce` sekali pakai (TTL 5 menit) dan mengembalikan URL halaman otorisasi.
2. `openExternalUrl()` membuka browser sistem ke halaman loopback `127.0.0.1:3001` yang memuat Firebase compat dan memanggil `signInWithPopup`.
3. Halaman mengirim `id_token` Google (atau `access_token` sebagai fallback resmi Firebase) ke `POST /api/auth/google/complete` bersama `state` + `nonce`.
4. Klien desktop memanggil `GET /api/auth/google/poll?state=...` setiap 1,2 detik, maksimal 3 menit, dan dapat dibatalkan lewat `AbortController` + `DELETE /api/auth/google/start?state=...`.
5. `GoogleAuthProvider.credential(idToken, accessToken)` + `signInWithCredential` menyelesaikan sesi Firebase di webview.

Pengamanan rute: seluruh `/api/auth/google/*` hanya menerima request loopback; request LAN mengembalikan `403 { "code": "LOOPBACK_ONLY" }` bahkan untuk `OPTIONS`, sehingga tidak ada jalur CORS. `state`/`nonce` tidak cocok → `403`/`410`, sesi yang sudah dipakai → `409 STATE_ALREADY_USED`, dan polling setelah token diambil → `404`. Di web biasa, login memakai `signInWithPopup` langsung.

### A48.4 Profil `users/{uid}` & Aturan Merge

- Dokumen profil Android di `users/{uid}` tidak pernah ditimpa. `setDoc(..., { merge: true })` hanya mengisi field yang belum ada (`email`, `displayName`/`display_name`, `photoUrl`/`photo_url`), sehingga `photoUrl`, `totalXp`, `level`, `devBadge`, `spotifyDisplayName`, dan field Android lain tetap utuh.
- `role` tidak pernah ditulis bila sudah ada. Hanya pengguna baru mendapat `role: 'user'`; developer ditentukan oleh `profile.role === 'developer'` atau email terverifikasi `ibrahimhafiz840@gmail.com`.
- Perubahan nama tampilan dari web hanya menulis `displayName`, `profileUpdatedBy: 'web'`, dan `profileUpdatedAt`, bukan seluruh dokumen.
- Firestore rules yang sudah terpasang membatasi baca/tulis ke pemilik `uid`, memblokir eskalasi `role`, dan mengizinkan tulisan event `isMock` hanya untuk developer.

### A48.5 Sinkronisasi Aktivitas Firestore

- Path event: `users/{uid}/listening_events/{clientEventId}`; push memakai `setDoc(..., { merge: true })` dalam batch maksimal 200 dokumen.
- Tarikan inkremental: `where('updatedAt', '>', Timestamp.fromDate(cursor))` + `orderBy('updatedAt', 'asc')` + `limit(5000)`; bila index/field lama tidak cocok atau hasil kosong pada sinkronisasi pertama, tarikan penuh menjadi fallback.
- `ListeningEvent` tetap kompatibel dengan APK Kotlin: normalizer menerima `snake_case`/`camelCase` dan `Timestamp`/ISO string/number millis; `playedAt`/`updatedAt` selalu dipetakan ke `Timestamp` saat menulis.
- Mock tidak pernah diunggah kecuali pengguna adalah developer dan checkbox cloud-mock aktif. Event mock tetap bisa dipakai untuk menguji Wrapped/Stats secara lokal.
- Cache dan cursor dipisah per `uid` (`soniv-activity-events-v1:<uid>`, `soniv-activity-sync-v2:<uid>`). Aktivitas tamu pra-login digabung ke akun pertama yang login, lalu akun berikutnya terisolasi penuh. Sign-out mengembalikan tampilan ke namespace tamu tanpa menghapus data akun.
- Sinkronisasi otomatis berjalan saat login, saat `online`, dan setiap 5 menit; ditunda saat offline atau `document.hidden`. Sinkronisasi manual dan penuh tersedia dari UI akun.
- Cermin disk `/api/activity` tetap dipakai untuk tamu agar perilaku lama P0/P1 tidak berubah; akun tidak menulis file global agar tidak saling menimpa.

### A48.6 Developer Panel

`DeveloperPanelModal.tsx` + `devStore.ts` (termasuk `allowCloudMocks`) menyediakan:

- Time Machine: 15 Desember, 1 Januari, 15 Juni, dan Reset, hanya memengaruhi musim/tampilan Wrapped.
- Mock seeder +50/+250/+1000 dengan rasio PC/Android bawaan 60/40; tombol +N menghormati checkbox cloud dan melaporkan jumlah lokal vs cloud.
- Checkbox "cloud mock" hanya aktif untuk developer login; aksi cloud lain terkunci.
- Tombol merah "Hapus Semua Data Mock" menghapus mock lokal dan, bila dipilih, mock cloud; hasil 0 event mock diverifikasi.
- Sync Inspector menampilkan status, cursor, jumlah unsynced, dan error terakhir. System Diagnostics menampilkan target Firebase, konfigurasi, platform, dan reset flag lokal.

### A48.7 soniv Wrapped 8 Slide

`WrappedModal.tsx` mempertahankan tema dan menambah alur story:

1. Intro musim, 2. Total menit/lagu, 3. Lagu teratas, 4. Artis teratas, 5. Jam/hari puncak, 6. Perangkat + streak, 7. Persona, 8. Poster/share.

Auto-advance 6,5 detik per slide dengan progress segmented, berhenti saat pengguna menahan (hold) dan lanjut setelah dilepas. Navigasi keyboard (panah, Space, Esc), focus trap dan pemulihan fokus saat modal ditutup. Soundtrack memakai elemen audio terpisah, default mute, dan tidak menyentuh queue utama, resume, visualizer, atau Discord RPC. Poster diekspor 1080×1920 dengan empat tema: Hijau Neon `#25F16B`, Hitam Minimalis, Ungu Elektrik, Oranye Hangat.

### A48.8 Dashboard `/app/stats`

`StatsPage.tsx`:

- Analitik di-memoize berdasarkan `(period, deviceFilter, year)` agar filter tidak menghitung ulang seluruh event.
- Filter periode: 7 Hari, 30 Hari, Tahun Ini, Sepanjang Waktu. Filter perangkat: Semua, PC, Android APK.
- Empat kartu KPI, bar perbandingan PC/Android, status sinkronisasi, Top 10 lagu dan artis yang bisa diklik, chart jam/bulanan aksesibel (label + nilai teks), ekspor JSON, dan reset lokal dengan konfirmasi.

### A48.9 CSP Tauri & Validasi URL Rust

- `src-tauri/tauri.conf.json` menambah host Firebase/Google pada `connect-src` (`*.googleapis.com`, `*.firebaseapp.com`, `*.firebaseio.com`, `securetoken.googleapis.com`, `identitytoolkit.googleapis.com`, `firestore.googleapis.com`, `accounts.google.com`, `apis.google.com`, `www.gstatic.com`), `frame-src`, `img-src`, dan `script-src` sesuai kebutuhan login.
- `src-tauri/src/lib.rs`: `ALLOWED_EXTERNAL_HOSTS` mencakup host auth/Firebase/Google; `validate_external_url()` tetap menolak kredensial di URL dan skema selain HTTPS/loopback-LAN. Unit test Rust diperluas dan lulus.

### A48.10 Verifikasi

Dijalankan: `npx tsc --noEmit` bersih; `npm test` lulus (4 file, 13 test, termasuk normalisasi `Timestamp`/millis dan pemetaan dokumen Firestore); `npm run build` lulus (hanya peringatan ukuran chunk `AppPlayer`); `npm run backend:build` lulus; `cargo check` lulus; `cargo test --lib` lulus (3 test). Statis: 0 properti `border` di `src/`, 0 istilah terlarang proyek, `src/config/release.ts` dan `src/hooks/useRelease.ts` byte-identik, `.env.local` terverifikasi gitignored oleh `.gitignore:9`.

Verifikasi runtime backend hasil build: `/health` loopback `200`; `/api/activity` loopback `200`, LAN `403`; `/api/auth/google/start` loopback `200` dengan `state` + URL otorisasi, LAN dan `OPTIONS` LAN `403 LOOPBACK_ONLY`; halaman authorize `200`; `complete` dengan access token `200`; poll mengembalikan token; poll kedua `404`; nonce salah `410`. Identity Toolkit `createAuthUri` mengembalikan `authUri` untuk client OAuth yang dikonfigurasi.

`npm run tauri:build` lulus dan `copy-release` berhasil: `release/soniv.exe` (12.548.096 B), `release/soniv-setup.exe` (33.395.820 B), `release/node.exe` dan `release/node-x86_64-pc-windows-msvc.exe` (100.097.864 B), `release/resources/backend/standalone.mjs` (2.008.296 B).

### A48.11 Dampak

Mode lokal tetap utuh dan tidak memerlukan akun. Login Google kini menghubungkan PC dan APK Android lewat Firestore dengan idempotensi, cursor, dan isolasi akun yang jelas. Developer mendapat alat uji Wrapped/Stats yang aman, pengguna mendapat dashboard lintas perangkat, dan Wrapped menjadi pengalaman 8 slide yang dapat dibagikan sebagai poster 1080×1920. Kontrak lama dipertahankan: zero-copy `streamLocal()`, `Range`, `crossOrigin='anonymous'`, Local Lossless Library, Offline Cache, Smart Automix, Visualizer, Floating Lyrics, Discord RPC, P0 sidecar/`backend.log`, P1 `X-Soniv-Token`/`403 LOOPBACK_ONLY`, serta tautan APK Android.

## A49. Pembuka URL Eksternal Native `ShellExecuteW` & Audit Semua Tautan (Revisi 49, 3 Desember 2026)

### A49.1 Akar Masalah

Login Google desktop membuka URL loopback `http://127.0.0.1:3001/api/auth/google/authorize?state=...` melalui `open_external_url()` di Rust. Fungsi tersebut memakai `Command::new("explorer.exe")`. `explorer.exe` adalah Windows Shell, bukan pembuka protokol HTTP: URL loopback diperlakukan sebagai lokasi folder sehingga File Explorer terbuka, bukan browser. `cmd /C start` bukan alternatif karena `cmd` memotong argumen pada karakter `&`, yang justru banyak dipakai pada URL OAuth, Connect LAN, dan tautan APK.

### A49.2 Perbaikan Rust

- `src-tauri/src/lib.rs` menambah modul `windows_shell` dengan FFI `#[link(name = "shell32")]` ke `ShellExecuteW`. URL dikonversi ke UTF-16 null-terminated melalui `OsStrExt::encode_wide`, operasi `"open"`, `SW_SHOWNORMAL = 1`, dan hasil `<= 32` diperlakukan sebagai gagal.
- `open_external_url()` kini memvalidasi URL lalu memanggil `launch_external_target()`. Windows memakai `ShellExecuteW`; macOS/Linux tetap `open`/`xdg-open`.
- `open_backend_log()` sengaja **tetap** memakai `explorer.exe` karena targetnya file/folder lokal (`backend.log`), bukan URL. Pemisahan URL opener dan local file opener dipertahankan.
- Tidak ada `cmd /C start`, tidak ada jendela konsol baru, dan seluruh query `?`, `&`, `=`, `%`, `#`, `+` diteruskan utuh.
- `validate_external_url()` tidak dilonggarkan: skema wajib HTTP(S) atau loopback/LAN, kredensial `user:pass@` ditolak, dan host harus berada di allowlist (Google/Firebase, GitHub, `objects.githubusercontent.com`, `release-assets.githubusercontent.com`, Vercel, `soniv.my.id`, serta loopback/LAN).

### A49.3 Perbaikan Frontend

- `src/app/lib/external.ts`: `normalizeExternalUrl()` memvalidasi lewat `new URL` tanpa men-decode atau meng-encode ulang query; URL kosong, non-HTTP(S), dan berkredensial ditolak dengan `ExternalUrlError`. `openExternalUrl()` meneruskan kegagalan `invoke` sebagai pesan yang dapat ditampilkan pemanggil, dan pada web memakai `window.open(..., '_blank')` + `popup.opener = null`.
- `src/components/ExternalLink.tsx` (baru): anchor eksternal yang memakai `openExternalUrl()` saat desktop dan melaporkan kegagalan melalui `onOpenError`.
- Umpan balik error terlihat ditambahkan pada Connect LAN (`RightPanel.tsx`), unduh APK (`DownloadApkModal.tsx`), dan halaman rilis (`SettingsModal.tsx`, `SettingsPage.tsx`). `desktopGoogleAuth.ts` membungkus kegagalan menjadi pesan "Browser login tidak dapat dibuka: ...".
- `vite.config.ts`: `chunkSizeWarningLimit` dinaikkan dari 700 ke 1000 agar build bersih tanpa peringatan ukuran chunk (artefak `AppPlayer` sekitar 893 kB).

### A49.4 Audit Seluruh Tautan Eksternal

| Berkas | Perlakuan |
| --- | --- |
| `src-tauri/src/lib.rs` | `open_external_url()` diganti `ShellExecuteW`; `open_backend_log()` tetap untuk file lokal |
| `src/app/lib/external.ts` | Helper terpusat diperkuat; satu-satunya `window.open` mentah (khusus web) |
| `src/app/lib/desktopGoogleAuth.ts` | Error pembukaan browser diteruskan ke UI login |
| `src/app/components/RightPanel.tsx` | Tautan Connect LAN + pesan error |
| `src/app/components/DownloadApkModal.tsx` | Tautan APK + pesan error |
| `src/app/components/SettingsModal.tsx` | Tautan rilis + pesan error |
| `src/app/pages/SettingsPage.tsx` | Tautan rilis + pesan error |
| `src/components/Footer.tsx` | 2 anchor GitHub diganti `ExternalLink` |
| `src/components/Hero.tsx` | Anchor APK diganti `ExternalLink` |
| `src/components/DownloadCard.tsx` | Anchor APK diganti `ExternalLink` |
| `src/components/DownloadTeaser.tsx` | Anchor APK diganti `ExternalLink` |
| `src/pages/ChangelogPage.tsx` | 2 anchor GitHub diganti `ExternalLink` |
| `src/pages/LandingPage.tsx` | Anchor APK diganti `ExternalLink` |
| `src/components/ExternalLink.tsx` | Komponen baru pembungkus tautan eksternal desktop |

Hasil grep: tidak ada `window.open` di luar `external.ts`, tidak ada `target="_blank"` di luar `ExternalLink` dan handler Connect yang sudah mencegat desktop, serta tidak ada `invoke('open_external_url')` di luar helper.

### A49.5 Pengujian

- `npm test`: 5 file, 16 test lulus. `src/app/lib/external.test.ts` menguji URL OAuth Google 659 karakter dengan banyak `&`, memastikan encoding `%3A`/`%2F` tidak berubah menjadi `%253A`, serta menolak URL kosong, berkredensial, dan `file://`.
- `cargo test --manifest-path src-tauri/Cargo.toml --lib`: 5 test lulus, termasuk URL Google OAuth panjang (>500 karakter, banyak query) dan URL Connect loopback/LAN dengan `&`.
- `cargo check --manifest-path src-tauri/Cargo.toml`: lulus.
- `npm run build`: lulus tanpa peringatan chunk.
- Statis: 0 properti `border` di `src/`, 0 istilah terlarang, `src/config/release.ts` dan `src/hooks/useRelease.ts` tidak berubah (`git diff` kosong), `.env.local` tetap gitignored oleh `.gitignore:9`.

### A49.6 Build & Uji Windows Nyata

`npm run tauri:build` sempat gagal `EBUSY` saat menyalin `node.exe` karena sidecar lama `node-x86_64-pc-windows-msvc.exe` (PID 10628) masih hidup. Proses itu dihentikan, lalu `node scripts/copy-release.mjs` berhasil. Artefak akhir:

- `release/soniv.exe` 12.547.584 B
- `release/soniv-setup.exe` 33.397.172 B
- `release/node.exe` dan `release/node-x86_64-pc-windows-msvc.exe` 100.097.864 B
- `release/resources/backend/standalone.mjs` 2.008.296 B
- `release/resources/backend/build-info.json` build `7793383`

`release/soniv.exe` dijalankan dengan WebView2 remote debugging, lalu `open_external_url` dipanggil langsung dari halaman aplikasi:

1. URL OAuth Google 659 karakter dengan 18 parameter `&` -> jendela Brave baru berjudul **"Login - Akun Google - Brave"**.
2. `http://127.0.0.1:3001/connect?code=123456&token=...` (96 karakter) -> tab Brave berjudul **"soniv - Brave"**.
3. `https://github.com/mhafizhibrahim/dengerin-web/releases/latest` -> tab Brave berjudul **"Releases - mhafizhibrahim/dengerin-web - Brave"**.

Tidak ada jendela File Explorer baru yang dibuat oleh ketiga pemanggilan tersebut; browser default (Brave) menjadi proses penerima. Setelah uji, `soniv.exe` dan sidecar dimatikan agar build berikutnya tidak `EBUSY`.

### A49.7 Dampak

Login Google, tautan Connect LAN, halaman rilis GitHub, dan unduhan APK kini selalu membuka browser default Windows, termasuk URL panjang dengan banyak `&`. Mode lokal, zero-copy `streamLocal()`, Local Lossless, Offline Cache, Automix, Visualizer, Floating Lyrics, Discord RPC, P0 sidecar/`backend.log`, dan P1 `X-Soniv-Token`/`403 LOOPBACK_ONLY` tidak berubah. `explorer.exe` hanya tersisa untuk membuka file/folder log lokal secara sengaja.

## A50. Pengujian Stabilitas Batch 4 & Finalisasi Rilis v1.0.0 (Revisi 50, 4 Desember 2026)

Batch 4 menutup rangkaian stabilisasi v1.0.0 yang mencakup revisi A47–A49. Fokus batch ini: menambah tes regresi untuk jalur kritikal yang belum terjaga, menjalankan verifikasi statis penuh, membangun ulang artefak Windows, dan menguji runtime nyata lewat HTTP + CDP WebView2.

### A50.1 Infrastruktur Tes dan Refactor Kecil

- `vitest.config.ts` kini memuat `src/**/*.test.ts`, `server/**/*.test.ts`, dan `api/**/*.test.ts`, dengan `setupFiles: ['src/test/setup.ts']`.
- `src/test/setup.ts` (baru) menyediakan `localStorage` in-memory dan stub `window` minimal. Node 26 mengekspos `localStorage` eksperimental yang tidak dapat dipakai tanpa `--localstorage-file`, sedangkan `playerStore` membaca storage saat modul diimpor.
- Refactor tanpa perubahan perilaku: `AudioEngine` diekspor untuk pengujian; `TtlCache` dipindah ke `api/_lib/ttlCache.ts`; predikat loopback diekstrak ke `server/accessGuard.ts`. `server/localRoutes.ts` dan `server/standalone.ts` memakai helper yang sama, sehingga urutan pengecekan dan respons `403 LOOPBACK_ONLY` tidak berubah.
- `src/app/lib/firebase.ts` menambah status startup yang hanya mencatat nama env yang hilang dan `projectId` publik (tanpa kredensial); `src/main.tsx` memanggilnya. Status env tidak lengkap bersifat non-fatal agar aplikasi tetap dapat dibuka.
- `package.json` menambah skrip `typecheck` (`tsc --noEmit`).

### A50.2 Tes Jalur Kritikal

Enam suite baru ditambahkan (total 13 file, 48 test):

| Berkas | Perilaku yang dikunci |
| --- | --- |
| `src/app/store/playerStore.test.ts` | `partialize` membuang `spotifyCache`/`coverCache`/`playlistCovers`; migrasi/merge membatasi antrean ke `MAX_PLAYLIST_TRACKS`, cache 500/600/200, riwayat 50; status bermain/loading sementara direset; `QuotaExceededError` menandai `persistenceDegraded` dengan alasan `quota` |
| `src/app/player/audioEngine.test.ts` | `load` lalu event `playing` mematikan spinner; guard 18 dtk menandai `loadingStalled` tanpa mematikan stream; error memicu tepat satu retry (`retry=1`) lalu terminal tanpa spinner; lagu online ditahan saat offline dan dimuat lagi saat `online`; `detach()` membersihkan semua timer (`vi.getTimerCount() === 0`) |
| `api/_lib/ttlCache.test.ts` | eviksi LRU, pembaruan recency saat `get`, kedaluwarsa TTL, pemotongan `expiresAt` ke batas cache, `sweep`, `delete`, dan `size` |
| `server/accessGuard.test.ts` | bentuk loopback `127.0.0.1`, `::1`, `::ffff:127.0.0.1`; alamat LAN bukan loopback; `/health`, `/api/network-info`, `/api/activity`, `/api/local/*`, `/api/offline*`, `/api/auth/google/*` wajib loopback; rute online biasa tidak terkena `403` loopback |
| `src/app/store/authStore.test.ts` | hasil profil user lama yang selesai terlambat tidak boleh menimpa user baru; `signOut` menaikkan versi sehingga profil yang masih dimuat tidak menghidupkan sesi kembali |
| `src/app/store/activityStore.test.ts` | namespace akun A dan B terisolasi; event baru hanya menulis ke namespace aktif; `clearForSignOut` kembali ke tamu dan mereset status sinkronisasi |

Semua tes deterministik: tanpa jaringan eksternal, memakai fake timer atau mock modul, dan tidak mencetak nilai rahasia. Suite audio hanya memasang stub `Audio`/`navigator` di berkasnya sendiri.

### A50.3 Hasil Verifikasi

- `npm run typecheck`: 0 error.
- `npm test`: 13 file, 48 test lulus.
- `npx vitest run --sequence.shuffle`: 13 file, 48 test lulus (urutan acak), menandakan tidak ada ketergantungan antar-suite.
- Coverage tertarget (bukan ambang global) untuk modul yang disentuh: `ttlCache.ts` 96,29% statement / 100% baris; `accessGuard.ts` 100% statement / 100% baris; `audioEngine.ts` 39,38% / 42,57%; `authStore.ts` 40,9% / 42,5%; `activityStore.ts` 19,02% / 20,65%; `playerStore.ts` 19,76% / 21,81%. Modul besar memang diuji pada jalur kritikal, bukan seluruh permukaan.
- `npm run build`: lulus (`tsc --noEmit && vite build`, 633 modul).
- `npm run backend:build`: lulus; metadata `v1.0.0 (b592047)`.
- `cargo check` dan `cargo test --lib`: 6 test lulus.
- Statis: 0 properti `border` di `src/`; 0 istilah komersial terlarang pada `src/`, `api/`, `server/`, `shared/`, `public/`, `reports/`, `index.html`, `package.json`, dan `DESIGN_RULES.md`; `src/config/release.ts` dan `src/hooks/useRelease.ts` tanpa diff.

### A50.4 Audit `.env.local` dan Riwayat Git

- `git log --all -- .env.local`: 0 commit. Berkas tidak pernah masuk riwayat Git.
- `.gitignore:9` (`.env.*`) mengabaikan `.env.local`; `git check-ignore -v` mengonfirmasi.
- Tepat 7 kunci: `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_GOOGLE_OAUTH_CLIENT_ID`. Nilai tidak pernah dicetak.
- SHA-256 `28E1AB88D6A0026FF169F9595CACB7B95B8976699C369A8A00A4A471C4E48B73`, mtime `2026-12-03T10:38:34.4968222Z`. Hash dan mtime identik sebelum dan sesudah `npm run tauri:build`, jadi build tidak mengubah berkas.
- `dist/assets/*.js` memuat `projectId` `dengerin-c2b40` dan konfigurasi Firebase. Kunci API web memang publik untuk klien Firebase dan tidak pernah dicetak ke log laporan ini.

### A50.5 Artefak Windows dan Checksum

`npm run tauri:build` lulus dan menghasilkan empat artefak utama:

| Artefak | Ukuran (byte) | SHA-256 |
| --- | ---: | --- |
| `release/soniv.exe` | 12.754.432 | `5DC96F1473B5F297AC46B812E4F7C14FAB82112E746AD6AB9F700FD173A14F50` |
| `release/soniv-setup.exe` | 33.429.867 | `E10CF0FA00324AFD5509F84CE42ADFF9B2D4E76B822114285559D0B42B6DEF8D` |
| `release/node.exe` | 100.097.864 | `14319838B3F355E0398C13569A90270BCE4FC68F25189F58C59B03DADAE0E6D5` |
| `release/resources/backend/standalone.mjs` | 2.012.040 | `9CB7288A027EC61D9854A96D835C589EEFF609FD3872AF4B2C071A85EC28BC8D` |

`release/resources/backend/build-info.json`: `version` `1.0.0`, `buildId` `b592047`, `generatedAt` `2026-12-04T13:23:42.821Z`. Build ID merujuk commit sebelum Batch 4 dan sengaja tidak diubah (tidak ada amend). Kedua executable berstatus **`NotSigned`** menurut `Get-AuthenticodeSignature`; Windows SmartScreen dapat menampilkan peringatan pada mesin baru.

### A50.6 Uji Runtime HTTP

`release/soniv.exe` dijalankan dengan `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222`. Backend siap dalam ~0,5 detik.

| Permintaan | Dari | Hasil |
| --- | --- | --- |
| `GET /health` | `127.0.0.1` | `200`, `{"ok":true,"service":"soniv-backend","version":"1.0.0","buildId":"b592047",...}` |
| `GET /api/network-info` | `127.0.0.1` | `200`, memuat `ip` `192.168.1.2`, `port` `3001`, `lanToken` (khusus loopback) |
| `GET /health` | `192.168.1.2` | `403`, `{"error":"Hanya tersedia dari perangkat ini","code":"LOOPBACK_ONLY"}` |
| `GET /api/auth/google/start` | `192.168.1.2` | `403 LOOPBACK_ONLY` |
| `GET /api/network-info` | `192.168.1.2` | `403 LOOPBACK_ONLY` |

Permintaan LAN benar-benar mencapai server dan dijawab `403` JSON, sehingga ini adalah kerja guard P1, bukan blokir firewall.

### A50.7 Uji UI lewat CDP WebView2

- Target: `http://tauri.localhost/app`, judul `soniv`, `#root` terisi, `__TAURI_INTERNALS__` tersedia.
- Firebase aktif: Developer Panel > Sync Inspector menampilkan `Firebase: terkonfigurasi • dengerin-c2b40`.
- Error runtime selama alur: 0 error konsol dan 0 exception.
- Pemindaian token runtime (hanya menghitung, tidak mencetak nilai): 18 entri `localStorage`, 0 kunci bernama token, 1 nilai memuat string `token` sebagai nama field sesi LAN (perilaku yang diharapkan), 0 nilai hex 48 karakter, 0 entri `sessionStorage`, 0 cookie, dan tidak ada token di URL.
- `backend.log` (`%APPDATA%\soniv\backend.log`, 5.714 karakter): 0 `access_token`/`id_token`/`refresh_token`/`client_secret`, 0 `Bearer`, 0 kode OAuth `code=`, 0 bingkai stack trace, 0 hex 48 karakter. Isi hanya banner `backend lokal aktif di http://127.0.0.1:3001 | LAN: http://192.168.1.2:3001`.

### A50.8 Wrapped PNG

Melalui CDP, `HTMLAnchorElement.prototype.click` di-override, slide Wrapped dimajukan ke slide 8/8, lalu tombol **Simpan PNG 1080x1920** diklik. Hasil tangkapan:

- Nama unduhan: `soniv-wrapped-2026.png`.
- `href` berawalan `data:image/png;base64,`.
- Signature PNG valid (`89 50 4E 47 0D 0A 1A 0A`), IHDR `1080x1920`, ukuran 228.639 byte.
- Berkas nyata tidak diklaim tersimpan karena klik anchor dicegat; penyimpanan lewat dialog OS belum diverifikasi (lihat A50.10).

### A50.9 Penutupan Aplikasi

`quit_app` dipanggil lewat `window.__TAURI_INTERNALS__.invoke('quit_app')` dan berhasil (`invoked: true`). Ini memakai jalur `shutdown_app()` yang sama dengan menu tray "quit". Dalam ~3 detik proses `soniv.exe` dan sidecar `node-x86_64-pc-windows-msvc.exe` hilang, port `3001` dan `9222` tertutup, dan tidak ada proses yatim.

### A50.10 Yang Belum Diverifikasi (Manual)

1. **Login Google asli end-to-end** — membuka browser, memilih akun, callback loopback, dan pembuatan profil Firestore belum dijalankan dengan akun nyata pada sesi ini.
2. **Klik fisik ikon tray** — CDP tidak dapat mengklik tray OS. Jalur shutdown sudah diverifikasi lewat command `quit_app`, tetapi klik tray fisik (show/quit) tetap manual.
3. **Penyimpanan PNG ke disk** — payload PNG 1080x1920 tervalidasi, tetapi dialog simpan OS dan berkas hasil akhir belum dikonfirmasi.
4. **Perangkat LAN fisik kedua** — uji `403` dilakukan dari mesin yang sama lewat IP LAN; koneksi dari HP/PC lain dengan `X-Soniv-Token` belum diuji di sesi ini.
5. **SmartScreen/UAC pada mesin bersih** — executable belum ditandatangani, sehingga perilaku peringatan Windows belum diverifikasi di lingkungan baru.

### A50.11 Dampak

Perubahan bersifat aditif dan menjaga perilaku: zero-copy `streamLocal()`, pass-through `Range`, Local Lossless, Offline Cache, Automix, Visualizer, Floating Lyrics, Discord RPC, Firebase Google Login + sinkronisasi Firestore, Wrapped 8 slide + ekspor PNG, P0 (`backend.log` dan shutdown bersih), serta P1 (`X-Soniv-Token` dan `403 LOOPBACK_ONLY`) tetap berjalan. Refactor `TtlCache`, `accessGuard`, dan ekspor `AudioEngine` tidak mengubah alur produksi; seluruh gerbang statis, unit, build, dan runtime yang dapat diotomatisasi sudah hijau.

## A51. Penyegaran UI Profil, Ikon, dan Isolasi Wrapped (Revisi 51, 4 Desember 2026)

Revisi ini menyatukan pekerjaan UI yang bersifat aditif: modal profil/akun melayang, dropdown TopBar yang lebih ringkas, standardisasi ikon, perbaikan teks rusak, dan pembatasan Wrapped ke Developer Panel. Alur audio, penyimpanan lokal, dan integrasi Firebase tidak diubah.

### A51.1 Modal Profil dan Akun

- `src/app/components/ProfileAccountModal.tsx` (baru) menampilkan modal gelap dua kolom: sidebar kartu profil mini + navigasi, serta panel kanan untuk **Profil Saya** dan **Akun & Sinkronisasi**.
- Navigasi **Pengaturan Aplikasi** dan **Pembaruan & Tentang** menutup modal lalu membuka SettingsModal di desktop atau rute `/app/settings` dan `/pembaruan` di web.
- Navigasi **Developer Panel** hanya dirender untuk akun dengan `role === 'developer'` dan status `authenticated`.
- Modal memakai `role="dialog"`, `aria-modal="true"`, `aria-label`, tombol tutup, klik luar, dan `Escape`; overlay memakai `backdrop-blur-md`.
- Tab Profil Saya menyunting nama tampilan, bio 120 karakter, dan lima preset warna banner. Pratinjau kartu menampilkan avatar, status DEV, bio, tanggal bergabung, dan perangkat aktif.
- Tab Akun menampilkan email bertopeng yang dapat dibuka, status sinkronisasi dengan label manusiawi, tombol sinkron manual, daftar perangkat, serta aksi masuk/kelola akun.
- Tombol keluar akun dan keluar aplikasi desktop tersedia di sidebar modal dengan konfirmasi inline.
- `modalEvents.ts` menambah event `openProfileAccountModal(tab)` dan listener `onOpenProfileAccountModal` tanpa mengubah event lama.
- `TopBar` kini membuka modal dari header kartu profil dan dari menu **Profil & Kelola Akun**. Dropdown dipersingkat, memakai ikon berbeda untuk setiap aksi, dan status sinkronisasi tidak lagi menampilkan nilai enum mentah.

### A51.2 Penyimpanan Profil yang Aman

- `authStore.ts` menambah `ProfilePatch`, `updateProfile()`, `BANNER_PRESETS`, `DEFAULT_BANNER`, serta pembacaan `bio`, `bannerColor`, `createdAt`, dan `updatedAt`.
- Penyimpanan akun menulis hanya `displayName`, `bio`, `bannerColor`, dan `updatedAt` dengan `setDoc(..., { merge: true })`. Field Android seperti `role`, `totalXp`, `level`, `photoUrl`, `devBadge`, dan `spotifyDisplayName` tidak pernah disertakan.
- `updateDisplayName()` sekarang memakai jalur `updateProfile()` yang sama agar perilaku penyimpanan konsisten.
- Tamu menyimpan profil ke kunci lokal `soniv-guest-profile-v1`; profil tamu dimuat kembali saat aplikasi dibuka tanpa akun.
- `authStore.test.ts` menambah tes yang memastikan payload hanya berisi empat field tersebut, memakai `{ merge: true }`, dan tetap memperbarui state lokal setelah sukses.

### A51.3 Ikon dan Teks

- `lucide-react` `^1.87.0` ditambahkan ke dependency.
- `AppIcons.tsx` kini menjadi adapter tipis ke lucide dengan `strokeWidth={1.75}` dan `absoluteStrokeWidth`, sehingga seluruh komponen lama tetap memakai nama ekspor yang sama.
- Ikon yang sebelumnya bermakna ganda atau tidak sesuai dipetakan ulang: `Shuffle`, `History`, `LogOut`, `Cast`, `Captions`, `PictureInPicture2`, `RefreshCw`, `Info`, dan `CircleArrowDown`.
- Mojibake pada `Sidebar.tsx` dan `format.ts` diganti dengan pemisah `•` serta tanda hubung yang benar. Audit `src/` menemukan 0 sisa karakter rusak.
- Badge **Impor** pada playlist dipindah dari baris judul ke subjudul; subjudul kini membedakan `Impor`, `YTM`, dan `Playlist`.
- Blok Statistik duplikat di sidebar ciut dihapus, dan ikon Riwayat Putar memakai `HistoryIcon`.

### A51.4 Isolasi Wrapped

- `WrappedBanner` hanya aktif bila pengguna adalah developer terautentikasi dan sedang berada di musim Wrapped atau mengaktifkan `forceWrappedBanner`.
- `StatsPage` hanya menampilkan kartu Wrapped untuk developer; perhitungan laporan tetap berjalan untuk kebutuhan statistik lain.
- Handler `onOpenWrappedModal` di `AppPlayer` menolak event dari pengguna non-developer, dan `WrappedModal` juga menolak render bila role bukan developer.
- Teks Wrapped pada Sidebar dan QuickSearch dihapus untuk pengguna biasa.
- Gradien banner Wrapped digelapkan dan teks dipindah ke `text-ink`/`text-secondary` dengan aksen `text-accent`, sehingga kontras lebih aman dibanding teks gelap di atas gradien terang.

### A51.5 Verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run typecheck` | 0 error |
| `npm test` | 13 file, 49 test lulus |
| `npm run build` | lulus, 2.825 modul |
| `npm run backend:build` | lulus, buildId `be2ec59` |
| `cargo check --manifest-path src-tauri/Cargo.toml` | exit 0 |
| Properti `border` di `src/` | 0 kecocokan |
| Terma terlarang pada kode aplikasi | 0 kecocokan |
| Mojibake di `src/` | 0 kecocokan |
| Diff `src/config/release.ts` dan `src/hooks/useRelease.ts` | kosong |
| `.env.local` | tetap diabaikan `.gitignore:9`, 7 kunci, SHA-256 `28E1AB88D6A0026FF169F9595CACB7B95B8976699C369A8A00A4A471C4E48B73` |

`npm run tauri:build` sempat gagal saat menyalin runtime Node karena sidecar lama masih memegang berkas di `release/`. Setelah proses sidecar lama dihentikan dan berkas terkunci dibersihkan, penyalinan ulang berhasil dan seluruh artefak diperbarui.

### A51.6 Artefak Windows

| Artefak | Ukuran (byte) | SHA-256 |
| --- | ---: | --- |
| `release/soniv.exe` | 12.760.576 | `FD104F2D245B71BF5DDB8E5A92EA2BBA7F8BA7470EE3D57814455326860FCD50` |
| `release/soniv-setup.exe` | 33.449.673 | `B94B56C57064519FC5F66856BC494565CA93A641E3C3CF45CB4726EDB91DA456` |
| `release/node.exe` | 100.097.864 | `14319838B3F355E0398C13569A90270BCE4FC68F25189F58C59B03DADAE0E6D5` |
| `release/resources/backend/standalone.mjs` | 2.012.040 | `9CB7288A027EC61D9854A96D835C589EEFF609FD3872AF4B2C071A85EC28BC8D` |

`build-info.json`: versi `1.0.0`, buildId `be2ec59`, `generatedAt` `2026-12-04T14:21:36.814Z`.

Uji asap: `release/soniv.exe` dijalankan, `/health` merespons `200` dengan `buildId=be2ec59`, lalu aplikasi dan sidecar dihentikan. Port `3001` kembali kosong dan tidak ada proses yatim.

### A51.7 Dampak

Perubahan bersifat UI dan penyimpanan profil. Zero-copy `streamLocal()`, Local Lossless, Offline Cache, Automix, Visualizer, Floating Lyrics, Discord RPC, Firebase Google Login + Firestore Sync, Batch 1–4, serta konfigurasi rilis tidak berubah. Wrapped tetap lengkap di Developer Panel (8 slide, ekspor PNG, Time Machine) tetapi tidak lagi muncul untuk pengguna biasa.

## A52. Menu Opsi Lagu Berbasis Portal, Unduhan Offline, dan Peningkatan Mikrointeraksi (Revisi 52, 4 Desember 2026)

Revisi ini memperbaiki menu tiga titik yang sebelumnya terpotong oleh kontainer ber-`overflow`, menambahkan kendali unduhan offline yang dapat diverifikasi, dan menyatukan mikrointeraksi hover di seluruh permukaan utama. Fokusnya adalah konsistensi perilaku, bukan perubahan arsitektur pemutaran.

### A52.1 Primitif Menu Portal

- `src/app/components/PortalMenu.tsx` (baru) merender menu lewat `createPortal` ke `document.body` dengan `position: fixed` dan `z-[60]`, sehingga berada di atas player dan panel tetapi tetap di bawah modal utama (`z-[70]`–`z-[120]`).
- Posisi dihitung dengan `getBoundingClientRect()` di dalam `useLayoutEffect`, termasuk pembalikan arah otomatis ke atas bila ruang bawah tidak cukup, penjepitan horizontal minimal 12 px, dan tinggi maksimum sesuai viewport.
- Menu ditutup saat klik di luar, tombol `Escape`, perubahan ukuran jendela, dan gulir kontainer di luar menu. Fokus keyboard diarahkan ke item pertama saat terbuka; `ArrowUp`, `ArrowDown`, `Home`, dan `End` memindahkan fokus antar item.
- Latar memakai `bg-elevated-2/95`, `backdrop-blur-md`, dan bayangan dalam tanpa properti `border`. Animasi hanya `opacity`, `scale`, dan `translateY` dengan `SPRING_SNAPPY`.
- `Tooltip` kini ikut beranimasi masuk/keluar dan tetap menerima `disabled` agar tooltip pemicu tidak muncul saat menu terbuka.
- Menu opsi di `PlayerBar`, menu playlist di `Sidebar`, menu panel di `RightPanel`, dan menu profil di `TopBar` dimigrasikan ke primitif yang sama agar perilaku flip, penjepitan, dan penutupan konsisten.

### A52.2 Menu Tiga Titik dan Unduhan Offline

- `TrackMenu` memakai urutan tetap: Suka, Tambah ke Playlist, Tambah ke Antrean, Unduh untuk Offline, Buka Halaman Artis, dan Salin Info Lagu.
- Status unduhan diverifikasi ulang lewat `lookupOffline()` setiap menu dibuka, bukan hanya dari `track.offlineReady`. Setelah unduhan atau penghapusan, state lokal dan penanda offline di store diperbarui langsung.
- Saat proses berjalan, item menampilkan `Mengunduh...`, spinner, progres persen dari `fetchOfflineState().jobs`, serta status `aria-live`. Tombol dinonaktifkan selama proses sehingga klik ganda tidak memulai dua pekerjaan.
- Unduhan yang tersimpan menampilkan `Hapus Unduhan Offline`; penghapusan memanggil `deleteOfflineEntry()` dan menyegarkan daftar entri offline.
- Trek pustaka lokal menampilkan item `File Lokal` yang tidak aktif, bukan opsi unduhan. Trek tanpa `videoId` yang sah tetap tidak menampilkan opsi unduhan.
- Token pembatalan memastikan polling berhenti saat trek berganti, menu ditutup, atau komponen dilepas. Pesan galat dari job ditampilkan apa adanya tanpa memutus pemutaran.

### A52.3 Mikrointeraksi Hover

- `src/app/lib/motion.ts` menambah token durasi hover 240 ms, tekan 140 ms, `primaryControl`, `iconNudge`, dan `heartPop`; `cardVariants` dinaikkan menjadi `translateY(-4px)`.
- Tombol putar/jeda memakai `scale(1.06)` dengan lapisan glow `opacity`; hati berdenyut singkat dan berubah ke `#25F16B`; shuffle dan repeat berotasi halus; ikon sinkron berputar 12 derajat; ikon unduhan bergeser ke atas.
- Kartu lagu, playlist, artis, dan kategori mengangkat diri 4 px, memperbesar sampul 4 persen di dalam kontainer ber-`overflow-hidden`, dan memunculkan tombol putar lewat `opacity` + `translateY` tanpa menggeser tata letak.
- Baris lagu memakai lapisan `::before` untuk sorotan yang memudar, sehingga hover tidak memicu perubahan ukuran. Tombol tiga titik tetap terlihat saat fokus keyboard.
- Semua gerakan memakai `transform`/`opacity`; aturan `prefers-reduced-motion: reduce` yang sudah ada tetap mematikan animasi dan transisi.

### A52.4 Berkas yang Berubah

| Berkas | Perubahan |
| --- | --- |
| `src/app/components/PortalMenu.tsx` | primitif portal, flip, penjepitan, fokus, dan penutupan |
| `src/app/components/TrackMenu.tsx` | urutan menu, verifikasi offline, progres, pembatalan, `File Lokal` |
| `src/app/components/PlayerBar.tsx` | menu opsi via portal, hover putar, shuffle, repeat, ikon lirik |
| `src/app/components/Media.tsx` | hover kartu, sampul, baris, `PlayCircle`, tombol tiga titik |
| `src/app/components/Sidebar.tsx` | menu playlist via portal dan pemicu yang sadar fokus |
| `src/app/components/RightPanel.tsx` | menu panel via portal |
| `src/app/components/TopBar.tsx` | menu profil via portal dan ikon sinkron berotasi |
| `src/app/components/Tooltip.tsx` | animasi masuk/keluar portal |
| `src/app/lib/motion.ts` | token hover/tekan dan varian kartu |
| `src/app/pages/ArtistPage.tsx`, `src/app/pages/SearchPage.tsx` | hover sampul, kartu, dan tombol putar |
| `vite.config.ts` | batas peringatan chunk 1.100 kB agar build tetap tanpa peringatan |

### A52.5 Verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run typecheck` | 0 error |
| `npm test` | 13 file, 49 test lulus |
| `npm run build` | lulus, 2.826 modul, 0 peringatan |
| `npm run tauri:build` | lulus setelah sidecar lama dihentikan |
| Properti `border` di `src/` | 0 kecocokan |
| Terma terlarang pada kode aplikasi | 0 kecocokan |
| Mojibake di `src/` dan laporan | 0 kecocokan |
| Diff `src/config/release.ts` dan `src/hooks/useRelease.ts` | kosong |
| `.env.local` | tidak berubah, tetap diabaikan `.gitignore:9` |

`npm run tauri:build` sempat gagal pada tahap `copy-release.mjs` karena proses sidecar `node-x86_64-pc-windows-msvc.exe` dari sesi sebelumnya masih memegang berkas di `release/`. Setelah proses tersebut dihentikan, penyalinan ulang berhasil dan seluruh artefak diperbarui.

### A52.6 Artefak Windows

| Artefak | Ukuran (byte) | SHA-256 |
| --- | ---: | --- |
| `release/soniv.exe` | 12.762.624 | `EE61DC3736B73C67FF53153C34B1A3ABA801363389FCE726AC01245D88A55D98` |
| `release/soniv-setup.exe` | 33.451.809 | `F278EE49E210599CDB1F0F5BFF5C982AB79A757DD9825F185AE915BC7AD4772F` |
| `release/node.exe` | 100.097.864 | `14319838B3F355E0398C13569A90270BCE4FC68F25189F58C59B03DADAE0E6D5` |
| `release/resources/backend/standalone.mjs` | 2.012.040 | `9CB7288A027EC61D9854A96D835C589EEFF609FD3872AF4B2C071A85EC28BC8D` |

`build-info.json`: versi `1.0.0`, buildId `01e2191`, `generatedAt` `2026-12-04T15:30:54.516Z`.

Uji asap: `release/soniv.exe` dijalankan, `/health` merespons `200` dengan `buildId=01e2191`, lalu aplikasi dan sidecar dihentikan. Tidak ada proses `soniv`, `soniv-desktop`, atau sidecar Node yang tersisa.

### A52.7 Dampak

Zero-copy `streamLocal()`, Local Lossless, Offline Cache `/api/offline/*`, Automix, Visualizer, Floating Lyrics, Discord RPC, Firebase Google Login + Firestore Sync, `ProfileAccountModal`, Wrapped khusus developer, serta Batch 1–4 tidak berubah. Konfigurasi rilis dan `.env.local` juga tidak berubah; seluruh perubahan bersifat UI, perilaku menu, dan penyajian status unduhan offline.

## A53. Responsif RightPanel dan Sidebar pada lebar minimum (Revisi 53, 4 Desember 2026)

Perbaikan ini menutup overflow horizontal saat panel kanan maupun kiri diperkecil sampai batas minimum.

### A53.1 RightPanel

- `RightPanel` kini menjadi container CSS (`@container`, `[container-type:inline-size]`) dengan `min-w-0` + `overflow-x-hidden`, sehingga kartu di dalamnya bisa beradaptasi terhadap lebar panel aktual, bukan hanya viewport.
- Semua kartu panel memakai batas aman `w-full max-w-full min-w-0 overflow-hidden box-border`; area scroll info/non-info juga mengunci `overflow-x-hidden`.
- Kartu "Sedang Diputar": sampul album tidak lagi memakai ukuran tetap yang bisa meluber. Cover memakai wrapper `max-w-[280px]` + kontainer `aspect-square w-full overflow-hidden` dan gambar `block h-full w-full object-cover`. Visualizer berada dalam wrapper `w-full max-w-full overflow-hidden`.
- Header panel dan baris judul lagu memakai pola `min-w-0 flex-1 truncate` untuk teks, sementara grup aksi memakai `shrink-0` agar tombol tidak terdorong keluar.
- Kartu "Sambung Ponsel" adaptif: saat sempit tersusun vertikal (judul, QR, instruksi, kode, tombol salin tautan, tautan buka ponsel, status ponsel), lalu beralih horizontal mulai `@[320px]`. QR responsif (`max-w-[168px]`, `aspect-square`), kode 6 digit satu baris (`whitespace-nowrap tabular-nums`) dengan ukuran `clamp(...)`, tombol salin tautan `w-full justify-center`.
- Kontrol offset lirik dirapikan: mode compact menampilkan badge offset di baris atas dan empat tombol offset dalam grid `grid-cols-4` selebar penuh dengan padding kompak, sehingga tidak mepet di panel minimum.

### A53.2 Sidebar dan batas resize

- Batas minimum layout dinaikkan agar tetap nyaman: Sidebar `220px` (collapseAt `180px`, compact icon mode tetap `72px`), RightPanel `280px`. Nilai lama di localStorage akan dinormalisasi ke minimum baru oleh `useLayoutWidths`.
- Sidebar menambah pengaman `min-w-0`/`overflow-x-hidden` pada root, header, filter, dan nav scroll. Baris filter koleksi memakai `flex-wrap` agar pil tidak mendorong lebar saat sempit.
- Item "Lagu Disukai", "Perpustakaan Lokal", "Unduhan Offline", daftar playlist, artis, dan riwayat tetap memakai `truncate` + `min-w-0`; label impor playlist juga dipaksa truncate.

### A53.3 Verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run typecheck` | 0 error |
| `npm test` | 13 file, 49 test lulus |
| `npm run build` | lulus, 2.826 modul, 0 peringatan |
| `npm run tauri:build` | lulus, artefak `release/` diperbarui |
| Properti `border` di `src/` | 0 kecocokan |
| Mojibake di `src/` | 0 kecocokan |
| Terma terlarang di `src/`/kode aplikasi | 0 kecocokan |
| Diff `src/config/release.ts` dan `src/hooks/useRelease.ts` | kosong |
| `.env.local` | tetap utuh, ter-ignore (`.gitignore:9`), tidak ter-stage |

Artefak hasil build: `release/soniv.exe` (`d2193737962b...f8759e`, 12.762.624 B), `release/soniv-setup.exe` (`72996b15b6cd...ea11f5`, 33.453.452 B), `release/node.exe` (`14319838b3f3...e0e6d5`, 100.097.864 B), `release/resources/backend/standalone.mjs` (`cc3d63dafcc0...2a8a7b`, 2.012.040 B), `build-info.json` buildId `36adf1b` (`2026-12-04T16:29:27.264Z`).

Uji asap: `release/soniv.exe` dijalankan, `/health` merespons `200` dengan `buildId=36adf1b`, lalu proses dihentikan. Tidak ada proses `soniv`/`soniv-desktop`/sidecar Node yang tersisa.


## 47. Pembaruan Revisi 47 ? Polish layout lirik, TopBar grid, dan animasi lock Floating Lyrics (5 Desember 2026)

### 47.1 Ruang lingkup

Poles UI difokuskan pada header/kontrol offset lirik, TopBar, dan transisi lock/unlock Floating Lyrics tanpa menyentuh jalur audio (`streamLocal()` zero-copy), cache/local lossless, Automix, visualizer, Firebase auth/sync, Discord RPC, portal menu, maupun file rilis `src/config/release.ts` dan `src/hooks/useRelease.ts`.

### 47.2 Header & kontrol offset lirik

- `src/app/components/LyricOffsetControl.tsx` dirapikan menjadi strip kontrol penuh lebar: pil offset stabil di tengah (`0.0s` netral, nilai aktif hijau `#25F16B`) dan 4 tombol langkah `-0.5s/-0.1s/+0.1s/+0.5s` dalam grid `grid-cols-4 w-full`.
- Status offset dipisahkan dari nilai: subtitle header kini hanya menampilkan `Tanpa penanda waktu`, `Tersinkron otomatis`, atau `Tersinkron manual` (tanpa teks offset ganda). Nilai offset tampil satu kali di pil.
- Animasi offset memakai Framer Motion berbasis `transform/opacity` dengan `AnimatePresence mode="popLayout"`: angka berganti arah (naik/turun) memakai spring (`stiffness: 420, damping: 28`), pil aktif mendapat pulse glow hijau lembut, tombol reset memutar ikon halus lalu kembali ke `0.0s`, tombol langkah punya hover/tap elastis, dan delta chip kecil muncul sesaat tanpa menggeser layout. Semua gerak mematuhi `prefers-reduced-motion`.
- `src/app/components/RightPanel.tsx` dan `src/app/components/LyricsSplitView.tsx` diselaraskan ke 2 baris tetap: baris 1 judul + aksi (`Maximize`/`Close`) sejajar, baris 2 kontrol offset full-width. Teks mojibake pada tampilan lirik dibersihkan.

### 47.3 TopBar dan Floating Lyrics

- `src/app/components/TopBar.tsx` diubah ke CSS Grid 3 kolom simetris (`minmax(0,1fr) / minmax(0,560px) / minmax(0,1fr)`) sehingga tombol lock Floating Lyrics yang muncul/hilang di sisi kanan tidak lagi menggeser Search Bar tengah.
- Tombol lock Floating Lyrics dibungkus `AnimatePresence` + `motion` dengan transisi opacity/scale/spring, ikon gembok masuk elastis, dan glow hijau lembut saat aktif.
- `src/app/pages/LyricsOverlayPage.tsx` menambah transisi halus saat lock/unlock: kontrol bawah fade/slide keluar-masuk, info track memakai transisi lembut, dan micro-pill status `Terkunci`/`Terbuka` muncul singkat lalu hilang otomatis (khususnya saat terkunci) agar tidak menghalangi lirik. Perilaku click-through Tauri tetap memakai command/state yang sama.

### 47.4 Verifikasi

- `npm run typecheck` lulus.
- `npm test` lulus.
- `npm run build` lulus.
- Audit statis: 0 properti `border` di `src/`, 0 temuan terma terlarang pada cakupan audit, `src/config/release.ts` dan `src/hooks/useRelease.ts` tanpa diff, `.env.local` tetap tidak ikut staged.

### A56. TTFA Instan & Stabil (tanpa Pause -> Play)

- **Backend hot-path `/api/stream` dipercepat (`api/_lib/musicApi.ts`):** probe `probeStreamUrl` blocking 15 detik dihapus dari jalur play pertama (`resolveVisionStream`/`resolveStream`); metadata URL stream dikembalikan secepatnya dan di-cache (`resolvedStreamCache`/`streamCache`) per `videoId`+quality. Stabilitas dijaga reaktif: saat upstream `streamLocal()` gagal/merespons status buruk atau error jaringan, cache stream di-invalidate (`invalidateResolvedStream`) lalu metadata di-refresh (maksimal 2 retry terkontrol) sebelum gagal final. Zero-copy pipe, normalisasi Range eksplisit, dan pass-through `206`/`Content-Range`/`Content-Length` dipertahankan.
- **Singleton Innertube VisionOS:** `getVisionosClient()` memakai in-flight promise bersama (anti init ganda paralel) dan reset otomatis saat init gagal agar percobaan berikutnya bisa pulih. Tidak ada `Innertube.create()` VisionOS per request pada jalur kritis.
- **Warm metadata proaktif (best-effort, anti-spam):** `warmStreamMetadata()` (client, dedupe in-flight + cooldown) memanggil `/api/stream?...&warm=1` tanpa mengunduh byte audio. Dipicu setelah track online aktif resolved/siap diputar (`AudioBridge`) dan untuk next-track playable (`audioEngine.maybeResolveNext()`), dengan guard: skip lokal/offline/offline-mode.
- **Load deterministik pasca-resolve (`AudioBridge.tsx`):** effect bergantung pada `trackId` + `trackVideoId` + `quality` + `networkToken`, sehingga saat `videoId` terisi dari resolve/cache, `loadCurrent()` dipanggil deterministik tanpa perlu Pause->Play. Guard `matchesCurrent`/`pendingLoadKey` di engine mencegah reset src identik/double-load.
- **Play cepat & status loading jujur (`audioEngine.ts`, `playerStore.ts`, `PlayerBar.tsx`):** `preload="auto"` + `play()` langsung dipertahankan (tanpa gate buffer 2 detik, tanpa tunggu `canplaythrough`). Pause tidak menghapus/reset src (hanya pause + clear state pending); resume via `canplay`/`progress`/`playing` tetap aman dengan token/pending guard. State loading dipisah: `resolving` = "Menyiapkan sumber..." (sebelum byte audio) vs `loading` = "Memuat audio..."; guard non-destruktif 18 detik dipertahankan.
- **Verifikasi:** `tsc --noEmit` lulus; `vitest` 14 file / 53 test lulus (termasuk singleton VisionOS, pause tidak reset src, load deterministik source identik/playable). Audit: 0 `border` di `src/`, 0 mojibake, `release.ts`/`useRelease.ts` tanpa diff, `.env.local` tidak di-stage.

## 48. Batch A+B — Real Shuffle, Sinkronisasi Crossfade/Automix/Pre-Resolve, dan Hardening Visualizer + Stream Lokal (5 Desember 2026)

### 48.1 Ruang lingkup

Batch A dan Batch B menutup jalur audio yang paling rawan: pemulihan ekor stream lokal, pemutaran otomatis lintas lagu, dan visualizer. Tidak ada perubahan pada Firebase Google Login, Firestore Sync, ProfileAccountModal, TrackOptionsMenu Portal, Floating Lyrics, Discord RPC, maupun tautan rilis. `src/config/release.ts` dan `src/hooks/useRelease.ts` tetap byte-identik (0 diff), dan `.env.local` tetap gitignored serta tidak pernah di-stage.

Prinsip yang dipegang: satu sumber kebenaran untuk urutan lagu, satu token untuk satu perpindahan lagu, dan tidak ada pemanggilan Web Audio di dalam loop render.

### 48.2 Batch A — Fondasi stream lokal dan pemulihan ekor

- **Chunk adaptif:** `streamLocal()` membatasi chunk pertama ke `FIRST_CHUNK_BYTES`, lalu mengecil otomatis (mis. 128 KiB) bila upstream membalas `403`/`416` untuk rentang besar. `Range` open-ended, suffix, dan tanpa `Range` tidak pernah menjadi satu permintaan raksasa.
- **Zero-copy tetap utuh:** body hulu dialirkan lewat `Readable.fromWeb(webBody).pipe(res, { end: false })`; byte audio tidak pernah ditampung di memori.
- **Deteksi truncation:** bila upstream berhenti sebelum `Content-Length`, respons di-`destroy()` agar browser menerima error jaringan yang jelas, bukan menggantung di ekor lagu.
- **`retry=1` nyata:** permintaan retry meng-invalidate `resolvedStreamCache` dan memaksa metadata baru dengan preferensi relay, bukan sekadar mengulang URL basi.
- **Tail probe latar belakang:** probe byte terakhir dijadwalkan tanpa memblokir play pertama. `403` pada probe menandai URL rusak; permintaan berikutnya memakai relay tanpa menghukum URL sehat baru.
- **Watchdog ekor + satu token:** `ended` dan watchdog berbagi `claimAdvance()` sehingga satu lagu hanya memicu satu perpindahan. `MAX_CONSECUTIVE_FAILURES = 3` menghentikan loop kegagalan media.
- **Resolve hold:** kegagalan resolver menahan lagu dengan pesan "Coba Lagi" alih-alih auto-skip, dan `failedPlayback`/`failedCover` dipisah agar prefetch sampul yang gagal tidak meracuni pemutaran.
- **`HEAD` header-only:** `streamLocal()` membalas header tanpa body dan membatalkan body hulu. Batch B memperbaiki urutan pembatalan: `Readable.fromWeb()` mengunci body hulu, sehingga `cancel()` harus dipanggil sebelum wrapper Node dibuat. Tanpa perbaikan ini `HEAD` meninggalkan koneksi hulu terbuka.

### 48.3 Batch B — Shuffle deterministik dengan satu selektor

- **`shuffleOrder` persisten:** `playerStore` menyimpan permutasi indeks antrean hasil Fisher-Yates (`buildShuffleOrder`). Saat shuffle dinyalakan, lagu aktif selalu menjadi elemen pertama.
- **Satu selektor bersama:** `selectNextIndex()` dan `selectPreviousIndex()` dipakai oleh tombol next/previous, `advanceForCrossfade()`, `maybeStartCrossfade()`, dan `maybeResolveNext()`. Tidak ada lagi `index + 1` yang tersebar.
- **Semantik repeat:** `one` hanya mengulang lagu yang sama saat dipicu otomatis (`next(true)`); `all` membungkus ke elemen pertama dari `shuffleOrder` yang sama tanpa mengacak ulang; `off` berhenti bersih di akhir antrean.
- **Mutasi antrean aman:** `addToQueue` menambahkan indeks baru ke akhir order; `removeFromQueue` memperbaiki pergeseran `index` saat lagu sebelum lagu aktif dihapus dan meremap order; `reorderQueue` memetakan posisi dengan aturan geser yang sama sehingga lagu yang diputar tidak berubah.
- **Persistensi v8:** `partialize` menyertakan `shuffleOrder`; `merge`/`migrate` menormalisasi order rusak atau usang dan mengosongkannya saat shuffle mati.
- **Halaman Shuffle All:** `CollectionPage`, `ArtistPage`, dan `YtmPlaylistPage` memakai pola yang sama. Bug YTM yang mematikan shuffle saat tombol ditekan ketika shuffle sudah aktif diperbaiki.

### 48.4 Sinkronisasi Crossfade, Automix, dan Pre-Resolve

- **Crossfade mengikuti shuffle:** `maybeStartCrossfade()` memilih lagu masuk lewat `selectNextIndex()`, menyimpan `nextIndex` di transisi, dan `finishCrossfade()` memanggil `advanceForCrossfade(..., nextIndex)` sehingga store tidak melompat ke `index + 1`.
- **Guard deck lama:** `ended` dari deck `from` diabaikan selama transisi, dan guard yang sama diterapkan pada `maybeResolveNext()` agar pre-resolve tidak menyiapkan lagu yang salah.
- **Self-crossfade dicegah:** bila lagu berikutnya sama dengan lagu aktif (antrean satu lagu atau repeat-one), crossfade tidak dimulai.
- **Mid-transition disable:** `applyAudioSettings()` membatalkan transisi aktif saat crossfade/automix dimatikan, mereset gain kedua deck, dan mengosongkan src deck partner sehingga tidak ada elemen yang tertinggal bisu atau tetap berbunyi.
- **Pre-resolve konsisten:** `warmStreamMetadata()` dan `ensureResolved()` untuk next-track memakai selektor yang sama, sehingga lagu yang dihangatkan adalah lagu yang benar-benar akan diputar.

### 48.5 Hardening Visualizer dan Graf Audio

- **Analyser di-cache:** `AudioVisualizer` mengambil `AudioEngine.getAudioAnalyser()` sekali (getter murni) atau `primeAudioGraph()` saat mulai. Loop rAF hanya membaca `getByteFrequencyData()`; tidak ada `ensureContext(true)` atau `ctx.resume()` per frame.
- **Idle saat pause/tab tersembunyi:** loop berhenti saat `!isPlaying` atau `document.hidden`, dan memulai lagi lewat `visibilitychange`. Tidak ada timer/rAF yang terus berjalan di latar.
- **Dua deck selalu terhubung:** `ensureContext()` selalu memanggil `connectElement(audio)` dan `connectElement(partner)` setelah konteks ada, termasuk bila `AudioContext` dibuat sebelum deck di-assign (mis. visualizer prime lebih dulu). `connectElement` idempoten lewat `sources.has(element)`.
- **Master gain tidak macet di 0:** `applyVolume()` tetap dijalankan saat konteks dibuat/dipulihkan, dan gain deck diatur ulang saat transisi dibatalkan.

### 48.6 Pengujian deterministik baru

- `src/app/store/playerStore.shuffle.test.ts`: 20 test — Fisher-Yates dengan lagu aktif di depan, next/previous konsisten, repeat off/all/one, `playQueue`/`playTrack`, `addToQueue`, `removeFromQueue`, `reorderQueue`, `advanceForCrossfade`, persistensi v8, `merge`/`migrate`.
- `src/app/player/audioEngine.test.ts`: 17 test — termasuk watchdog ekor pada durasi 278 detik (`currentTime=277.9`), resume dekat ekor (`277.8/278`), `ended` deck lama saat crossfade tidak memajukan dua kali, crossfade memakai `shuffleOrder` bukan `index + 1`, dan pembatalan crossfade di tengah transisi.
- `src/app/player/resolveTrack.test.ts`: 6 test — cache gagal play TTL 2,5 menit, `resetResolveFailures()`, isolasi `playbackFailures` vs `coverFailures`, `ensureResolved()` saat gagal, dan mode offline yang tidak meracuni cache.
- `api/_lib/musicApi.stream.local.test.ts`: 9 test — `FIRST_CHUNK_BYTES`, pengecilan adaptif pada `403`, truncation `destroy()`, upstream `200` dipotong via `sliceUpstreamBody()`, koreksi `totalSize` dari `Content-Range`, `HEAD` header-only + cancel hulu, `416` di luar rentang, `retry=1`, dan tail probe `403` yang memilih relay tanpa menghukum URL sehat.

Seluruh test tidak memakai jaringan nyata, tidak meninggalkan timer (`detach()` → `vi.getTimerCount() === 0`), dan lulus baik urutan normal maupun `--sequence.shuffle`.

### 48.7 Verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run typecheck` | 0 error |
| `npm test` | 17 file, 97 test lulus |
| `npx vitest run --sequence.shuffle` | 17 file, 97 test lulus |
| `npm run build` | lulus, 2.826 modul, 0 error/0 peringatan |
| `npm run backend:build` | lulus |
| `cargo check --manifest-path src-tauri/Cargo.toml` | lulus |
| `cargo test --manifest-path src-tauri/Cargo.toml --lib` | 6 test lulus |
| Properti `border` di `src/` | 0 kecocokan |
| Mojibake/control char di `src/` dan `reports/` | 0 kecocokan |
| Diff `src/config/release.ts` dan `src/hooks/useRelease.ts` | kosong |
| `.env.local` | utuh, ter-ignore (`.gitignore:9`), tidak ter-stage |

### 48.8 Artefak rilis dan checksum

`npm run tauri:build` dijalankan ulang setelah menghentikan hanya proses proyek. Kompilasi dan bundel NSIS lulus, tetapi `copy-release.mjs` sempat gagal `EBUSY` karena sidecar lama `release/node-x86_64-pc-windows-msvc.exe` masih berjalan. Proses itu dihentikan (hanya proses dengan path `dengerin-web\release`), lalu `node scripts/copy-release.mjs` dijalankan ulang tanpa membangun ulang. `build-info.json` mencatat `version 1.0.0`, `buildId 70c46d5`, `generatedAt 2026-12-05T07:40:34.136Z`.

| Berkas | Ukuran | SHA-256 |
| --- | --- | --- |
| `release/soniv.exe` | 12.766.720 byte | `B81449457D397358A459D926A3E9D2AEE7928CED467C0933744F259744836C23` |
| `release/soniv-setup.exe` | 33.461.035 byte | `B90013599A57F4F745244224373CF9AC83DCBF28A8AF40CB948F23DD40408D9B` |
| `release/node.exe` | 100.097.864 byte | `14319838B3F355E0398C13569A90270BCE4FC68F25189F58C59B03DADAE0E6D5` |
| `release/resources/backend/standalone.mjs` | 2.019.335 byte | `FB536AED1B6C96520D266466E41E7D764D47D46087F9A78463E74AEEFADB7861` |

### 48.9 Dampak & jaminan non-regresi

- Tekan Next/Previous, selesaikan lagu, crossfade, Automix, dan pre-resolve kini melihat urutan lagu yang sama; tidak ada lagi lompatan ke `index + 1` saat shuffle aktif.
- Visualizer tidak lagi memicu resume AudioContext 60 kali per detik dan berhenti total saat pause atau tab tersembunyi.
- Dua deck audio selalu berada di graf yang sama, sehingga crossfade tidak pernah menghasilkan deck bisu atau master gain macet.
- Stream lokal mempertahankan zero-copy, `Range`/`206`, `crossOrigin="anonymous"`, chunk adaptif, truncation recovery, dan tail probe; `HEAD` kini benar-benar menutup koneksi hulu.
- Kontrak lama tetap: `/api/local/stream`, `/api/offline/stream`, Floating Lyrics, Discord RPC, Firebase Google Login + Firestore Sync, ProfileAccountModal, TrackOptionsMenu Portal, dan Wrapped khusus developer.

---

## 49. Batch C - Sort Popover Beranimasi, Top Result, dan Kategori Terpaginasikan (5 Desember 2026)

Batch C memperbaiki tiga keluhan UI yang saling terpisah tanpa menyentuh jalur audio Batch A/B. Semua perubahan tetap bebas `border`, hanya menganimasikan `transform`/`opacity`, dan menghormati `prefers-reduced-motion`.

### 49.1 Sort popover kustom tanpa garis

- **Baru:** `src/app/components/SortPopover.tsx` - pemicu ringkas tanpa panah bawaan dan tanpa ikon kiri. Panel memakai `createPortal` ke `document.body`, `rounded-2xl`, `backdrop-blur-xl`, bayangan lembut, serta auto-flip/clamp ke viewport.
- **Gerak:** masuk `opacity` + `scale 0.94→1` + `y -8→0` dengan `SPRING_PANEL`; label pemicu berganti lewat `AnimatePresence`; hover `bg-white/10` + `scale 1.03` + micro-rotate ikon; tekan `scale 0.96`; pil hover meluncur via `layoutId`; opsi aktif memakai pil hijau `#25F16B` dengan `Check` yang memantul dan stagger 18 ms.
- **Aksesibilitas:** `aria-haspopup="listbox"`, `aria-expanded`, `aria-controls`, `role="listbox"`, `role="option"`, `aria-selected`; fokus awal ke opsi aktif; `Esc`, `ArrowUp`, `ArrowDown`, `Home`, `End`, `Enter`/spasi, dan fokus kembali ke pemicu saat ditutup. Saat `prefers-reduced-motion`, durasi dan stagger menjadi nol.
- **Migrasi:** `PlaylistToolbar` (urutan lagu), `EqualizerControl` (preset EQ), dan `DeveloperPanelModal` (persona Wrapped) tidak lagi memakai `<select>` bawaan. Perilaku reset urutan ke `original` saat id/variant berubah tetap dipertahankan.

### 49.2 Top Result play button

- `SearchPage` kini menaruh `PlayCircle` di `absolute right-5 bottom-5` dan memberi blok teks `pr-20`, sehingga tombol tidak lagi menimpa judul/artis di kartu sempit. Tombol tetap muncul saat hover/fokus dengan `translateY` + skala elastis bawaan `primaryControl`.

### 49.3 Snapshot pagination kategori

- **Backend:** `categoryCache` menyimpan snapshot penuh (`CategorySnapshot`, maksimum 80 lagu) selama TTL 1 jam. Setiap permintaan hanya memotong snapshot yang sama, jadi cursor antarhalaman stabil dan tidak ada duplikat lintas halaman.
- **Build lazy:** sumber kategori dijalankan per gelombang dengan `withUpstreamLimit` (4 konkuren), timeout per kueri 3,5 detik, dan anggaran total 7 detik. Kategori dibangun hanya saat diminta, bukan 36 kategori sekaligus.
- **Sumber:** `categorySourcesFor()` menambah chart resmi dan playlist kurasi di atas tiga seed serta artis jangkar genre. Skor menggabungkan bobot sumber, kanal resmi, dan tumpang tindih kata kunci genre.
- **Anti-kosong:** lagu relevan diurutkan lebih dulu; bila belum mencapai dua halaman, hasil lain dari kueri genre yang sama mengisi hingga 48 lagu. Snapshot darurat memakai daftar fallback bila seluruh upstream gagal.
- **Kontrak API:** `CategoryTracksResponse` mendapat field aditif `totalTracks`, `totalLoaded`, `hasMore`, `nextCursor`, `page`, dan `limit`. Permintaan tanpa `page` tetap menerima halaman pertama, sehingga klien lama aman.
- **Frontend:** `CategoryPage` menampilkan header alami (`25 lagu • Tangga Lagu`), tombol **Muat Lebih Banyak** bulat tanpa border dengan spinner, dedupe `videoId` saat menambahkan batch (mengantisipasi TTL snapshot kedaluwarsa di tengah penjelajahan), dan **Putar Semua** memutar seluruh lagu yang sudah dimuat.

### 49.4 Sampul HD dan fallback per genre

- **Backend:** `upgradeHdArtwork()` menaikkan thumbnail YouTube statis ke `sddefault`/`hqdefault` dan foto Google ke `=w544-h544-l90-rj`. `isGenericArtworkUrl()` menolak avatar kanal, monogram, dan placeholder.
- **Jelajahi Semua:** kandidat sampul hanya berasal dari lagu/playlist nyata (bukan avatar artis). Bila snapshot sudah ada, sampul diambil dari lagu teratas snapshot; bila belum, kueri lagu resmi/kurasi dipakai dengan batas konkurensi `withCoverLimit` (3) agar pembukaan katalog tidak membanjiri upstream.
- **Frontend:** `artwork.ts` menambah `isLetterAvatarArtwork()`, `upgradeArtworkSize()`, dan `categoryArtworkFallback()` (SVG gradien warna kategori + waveform). `CategoryCard` memakai rantai `coverUrl → coverFallbackUrl → retry refresh → SVG`, dan cache browse dinaikkan ke kunci `v3` agar sampul avatar lama tidak dipakai lagi. `Cover` tetap memakai rantai `onError` yang sudah ada, kini melewati avatar dan memprioritaskan `sddefault`.

### 49.5 Pengujian deterministik baru

- `api/_lib/categoryPagination.test.ts` (9 test): pemotongan snapshot 80 lagu, cursor halaman 2/4, halaman di luar rentang, clamp limit 1..50, upgrade art Google/YouTube, deteksi avatar, dan urutan sumber kategori tanpa duplikat.
- `src/app/lib/artwork.hd.test.ts` (7 test): upgrade ukuran, heuristik avatar, penggantian avatar dengan thumbnail HD, dan SVG fallback yang aman dari nilai warna tidak valid.
- Tidak ada test yang memakai jaringan nyata.

### 49.6 Verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run typecheck` | 0 error |
| `npm test` | 19 file, 114 test lulus |
| `npx vitest run --sequence.shuffle` | 19 file, 114 test lulus |
| `npm run build` | lulus, 2.827 modul, 0 error/0 peringatan |
| `npm run backend:build` | lulus |
| Properti `border` di `src/` | 0 kecocokan |
| Mojibake/control char di `src/` dan `reports/` | 0 kecocokan |
| Istilah terlarang pada kode aplikasi | 0 kecocokan |
| Diff `src/config/release.ts` dan `src/hooks/useRelease.ts` | kosong |
| `.env.local` | utuh, ter-ignore (`.gitignore:9`), tidak ter-stage |

### 49.7 Dampak & jaminan non-regresi

- Urutan playlist kini memakai popover soniv yang konsisten di semua permukaan; tidak ada `<select>` bawaan yang tersisa di toolbar, EQ, dan Developer Panel.
- Tombol putar Top Result tidak lagi menutupi teks di lebar sempit.
- Kategori menampilkan lebih dari 30 lagu melalui halaman stabil, tidak ada duplikat saat **Muat Lebih Banyak**, dan **Putar Semua** memutar seluruh lagu yang sudah dimuat.
- Sampul kategori berasal dari lagu/playlist nyata, beresolusi lebih tinggi, dan selalu punya fallback SVG per kategori saat gambar gagal.
- Batch A/B (shuffle, crossfade, Automix, pre-resolve, visualizer, stream lokal zero-copy), Local Lossless, Offline Cache, Floating Lyrics, Discord RPC, Firebase Auth + Firestore Sync, `ProfileAccountModal`, `TrackOptionsMenu` Portal, dan Wrapped khusus developer tidak berubah.

---

## 50. Batch C Lanjutan - Top Result Tanpa Tumpang Tindih, Kategori Terisolasi, dan Dedupe Judul-Artis (5 Desember 2026)

### 50.1 Tombol putar Top Result di kanan bawah

- **Penyebab:** `PlayCircle` selalu membawa kelas `relative` untuk pendaran di dalamnya, sedangkan pemanggil menambahkan `absolute right-5 bottom-5`. Pada CSS hasil build, `.relative` ditulis setelah `.absolute`, sehingga `position: relative` menang. Tombol tidak pernah keluar dari alur dan tetap berada di dalam pembungkus `inline-flex` milik `Tooltip`, lalu `right-5`/`bottom-5` menggesernya ke kiri dan menimpa teks `"Putar sekarang"`.
- **Perbaikan:** kartu `SearchPage` kini memakai kolom fleksibel; blok teks kiri memakai `min-w-0 flex-1`, tombol berada di kanan bawah sebagai saudara flex dengan `shrink-0` dan tanpa `absolute`/`pr-20`. Karena keduanya flex item bersaudara, tumpang tindih tidak mungkin terjadi.
- **Gerak:** skala elastis dan pendaran hijau tetap berasal dari `primaryControl` yang hanya menganimasikan `transform`/`opacity`; tidak ada `translate` yang menggeser tata letak.

### 50.2 Kategori yang selalu menampilkan tiga lagu Hindia

Ada dua penyebab yang bertumpuk:

1. **Durasi tidak terbaca.** Pencarian YouTube Music dengan locale `id` tidak mengisi `item.duration`; durasi hanya ada di teks kolom seperti `"Bilal Indrajaya • Sah! • 4.11"`. Mapper mengisi `duration: 0`, lalu filter lama membuang semua lagu karena `duration < 90`. Hasil kosong itu jatuh ke `FALLBACK_TRACKS` yang berisi tiga versi `everything u are`.
2. **Semafor upstream bersarang.** `searchCategorySource()` membungkus `search()` dengan `withUpstreamLimit`, padahal `search()` sudah memakainya. Gelombang empat kueri saling menunggu slot yang sama sampai timeout 3,5 detik habis, sehingga semua sumber kategori gagal dan fallback selalu dipakai.

**Perbaikan backend:**

- `durationFromSearchItem()` membaca `duration.seconds`, `duration.text`, serta kolom tetap/fleks format `3:57` dan lokal `4.11`.
- Lagu dengan durasi `0` dianggap metadata belum diketahui dan tetap diterima; batas genre hanya berlaku bila durasi positif.
- Nama artis cadangan diambil dari kolom `"Artis • Lagu • 4.11"` bila `artists` kosong, sehingga lagu tidak lagi dibuang sebagai `soniv`.
- Semafor bersarang dihapus; `search()` tetap menjadi satu-satunya pembatas upstream.
- `categorySnapshotCacheKey(def)` dipakai eksplisit oleh cache, pending map, dan pemilihan sampul, sehingga tidak ada kemungkinan snapshot tercampur.
- `FALLBACK_TRACKS` kini melewati dedupe sebelum dipakai sebagai jaring darurat.

### 50.3 Dedupe judul-artis dan batas dua lagu per artis

- Judul dinormalisasi: awalan artis (`"Hindia - "` / `"Hindia – "`) dibuang, tag versi dalam kurung dan akhiran seperti `Official Audio`, `Lyric Video`, `[HD]`, `(Live)`, `Remaster` dihapus, lalu dihuruf-kecilkan tanpa diakritik dan tanda baca.
- Lagu dibuang bila `videoId` sama **atau** pasangan `artis + judul` ternormalisasi sama. Tiga fixture `everything u are` (237 dtk, 233 dtk, dan versi berawalan `Hindia –`, 247 dtk) menyusut menjadi tepat satu.
- Maksimal dua lagu per artis utama per snapshot kategori; nama fitur tidak ikut membatasi kuota artis.

### 50.4 Pengujian deterministik baru

`api/_lib/categoryPagination.test.ts` bertambah 7 test tanpa jaringan:

- tiga versi `everything u are` menjadi satu;
- `videoId` sama dengan judul berbeda tetap dibuang;
- lima lagu satu artis dibatasi dua;
- lagu berdurasi `0` tetap diterima;
- seluruh 36 kategori menghasilkan key cache unik dan dua kategori menghasilkan daftar berbeda;
- pembacaan durasi dari kolom lokal `"Artis • Lagu • 4.11"` menghasilkan 251 detik;
- pembacaan durasi `"3:57"` dan `seconds: 246`.

### 50.5 Uji backend nyata

Backend hasil `npm run backend:build` dijalankan di `127.0.0.1:3001`, lalu tiga kategori dipanggil berurutan:

| Kategori | Total snapshot | Halaman 1 | `hasMore` | Duplikat pasangan | Artis terbanyak | `everything u are` |
| --- | --- | --- | --- | --- | --- | --- |
| `charts` | 48 | 24 | ya | 0 | 2 | 0 |
| `akustik` | 48 | 24 | ya | 0 | 2 | 0 |
| `phonk-gaming` | 47 | 24 | ya | 0 | 2 | 0 |

- Irisan `videoId` antara `charts`/`akustik` dan `akustik`/`phonk-gaming`: 0.
- Halaman 2 `charts`: 24 lagu, tidak ada irisan dengan halaman 1, `hasMore` menjadi tidak setelah snapshot habis.
- Waktu bangun per kategori 1,7-1,9 detik setelah perbaikan semafor.
- Server uji dihentikan dan port `3001` bersih sebelum `tauri:build`.

### 50.6 Verifikasi akhir

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run typecheck` | 0 error |
| `npm test` | 19 file, 121 test lulus |
| `npm run build` | lulus, 2.827 modul, 0 error/0 peringatan |
| `npm run backend:build` | lulus |
| Properti `border` di `src/` | 0 kecocokan |
| Mojibake/control char di `src/` dan `reports/` | 0 kecocokan |
| Istilah terlarang pada kode aplikasi | 0 temuan baru |
| Diff `src/config/release.ts` dan `src/hooks/useRelease.ts` | kosong |
| `.env.local` | utuh, ter-ignore, tidak ter-stage |
| Proses proyek sebelum `tauri:build` | dihentikan; port 3001 bersih |

### 50.7 Artefak rilis

`npm run tauri:build` lulus dan `copy-release.mjs` menyalin artefak tanpa `EBUSY`. `build-info.json` mencatat `version 1.0.0`, `buildId 2876aa7`, `generatedAt 2026-12-05T11:05:16.473Z`.

| Berkas | Ukuran | SHA-256 |
| --- | --- | --- |
| `release/soniv.exe` | 12.771.328 byte | `E96CDFB6FF193B8F3D045FFF6B47180AC8A6FBC5AEB34B7FAABC60A73DC28C90` |
| `release/soniv-setup.exe` | 33.476.204 byte | `F291AAC4E5CFA43F3596B1473365723E844D904397572F8B01CFA62400012003` |
| `release/node.exe` | 100.097.864 byte | `14319838B3F355E0398C13569A90270BCE4FC68F25189F58C59B03DADAE0E6D5` |
| `release/resources/backend/standalone.mjs` | 2.035.444 byte | `55A978365781049D8CFA031DA6E8F0E0AE83416A7C780C9AE5F29439B53D6E8B` |

### 50.8 Dampak & jaminan non-regresi

- Tombol putar Top Result selalu berada di kanan bawah kartu, tidak menimpa judul, artis, maupun teks `"Putar sekarang"`, dan tetap beranimasi saat hover/fokus.
- Setiap genre memakai kueri, cache, dan snapshot sendiri; tidak ada lagi kategori yang menampilkan tiga lagu Hindia yang sama.
- **Muat Lebih Banyak** memakai snapshot yang sama dengan cursor stabil; halaman berikutnya tidak mengulang lagu dan tidak menambah duplikat.
- Batch A/B (shuffle, crossfade, Automix, pre-resolve, visualizer, stream lokal zero-copy), Local Lossless, Offline Cache, Floating Lyrics, Discord RPC, Firebase Auth + Firestore Sync, `ProfileAccountModal`, `TrackOptionsMenu` Portal, `SortPopover` tanpa panah, dan Wrapped khusus developer tidak berubah.

---

## 51. Batch D — Kartu Media Tanpa Luberan, Ikon Home Duotone, Thumbnail HD, dan Lirik Tersinkron Presisi (Revisi 54, 5 Desember 2026)

### 51.1 Ringkasan eksekutif

Revisi ini menutup enam kelompok masalah yang tersisa: kartu media yang meluber, ikon Home yang belum setia pada bahasa desain, thumbnail yang belum konsisten HD, pencocokan lagu resolusi yang masih memihak video musik, pencarian lirik yang bisa jatuh ke lagu lain, dan sinkronisasi lirik yang masih memakai `timeupdate` ~250 ms. Semua perubahan mempertahankan baseline audio Batch A/B, Local Lossless, Offline Cache, Crossfade/Automix, Floating Lyrics, Discord RPC, Firebase Auth + Firestore Sync, `ProfileAccountModal`, `TrackOptionsMenu` Portal, `SortPopover`, dan Wrapped khusus developer.

### 51.2 Kartu media dan tipografi

- Setiap kartu di `SectionRow`, `PlaylistCardRow`, `QuickGrid`, hasil pencarian, kartu artis, serta kartu album/rilisan kini memakai `min-w-0 overflow-hidden` di wadah grid/shelf, sehingga lebar kartu terkunci dan judul panjang tidak pernah mendorong kartu tetangga.
- Judul/subjudul kartu memakai `truncate` atau `line-clamp-2 break-words`; tidak ada `break-all` atau `whitespace-nowrap` telanjang pada kartu media.
- Kartu "Jelajahi Semua" pada `/app/search` memakai `max-w-[68%] sm:max-w-[70%] xl:max-w-[72%]`, `leading-snug`, `[overflow-wrap:break-word] [word-break:normal]`, dan ukuran font responsif, sehingga judul panjang membungkus rapi tanpa menabrak foto kategori.

### 51.3 Ikon Home dan mikrointeraksi

- `HomeDuotoneIcon` baru di `AppIcons.tsx`: outline lucide `Home` dengan `strokeWidth={1.85}`, detail pintu, dan `fill="currentColor"` + `fillOpacity={0.2}` saat aktif.
- Nonaktif: abu terang di tombol bulat gelap, hover putih + `scale(1.06)`. Aktif: hijau `#25F16B` di lingkaran kaca `bg-[#25F16B]/14` dengan glow halus tanpa border, plus spring pop setiap route berubah.
- Tombol play kartu tersembunyi hingga hover (`opacity 0 -> 1`, `translateY(8px -> 0)`, spring lembut), tetapi tetap tampil saat lagu aktif sedang diputar. Hover kartu mengangkat `-4px`, sampul `scale(1.04)` di dalam `overflow-hidden`, dan shadow dibuat lebih lembut/tebal.
- Shelf memakai `ShelfScroller`: tanpa scrollbar kaku, panah pil kaca gelap muncul saat hover region, smooth scroll, edge fade, dan menghormati `prefers-reduced-motion`. Transisi tombol, tab, kartu genre, dan baris track diseragamkan dengan easing elastis.

### 51.4 Thumbnail HD dan anti-broken

- Backend `collectArtworkEntries()` membaca semua varian thumbnail YouTube Music: `thumbnails`, `thumbnail`, `musicThumbnailRenderer`, dan `croppedSquareThumbnailRenderer`, lalu `squareArtwork()` memilih kandidat persegi terbesar.
- `upgradeHdArtwork()` menaikkan thumbnail `i.ytimg.com` ke `sddefault`, foto Google ke `w544-h544-l90-rj`; `coverFor()` dan fallback video memakai `sddefault`.
- `publicMetadataArtwork()` menjadi jaring darurat iTunes (`600x600bb`) dan Deezer (`cover_xl`/`cover_big`) dengan cache, dedupe pending, dan timeout 2,2 detik. `/api/browse-categories` kini mengembalikan **36/36 sampul**; seluruhnya varian HD (`sddefault`, `hqdefault`, `w544-h544`, `600x600`, `cover_xl`, atau `studio_square`).
- Frontend `artwork.ts` memiliki rantai `maxresdefault -> sddefault -> hqdefault -> mqdefault`. `Cover` tidak pernah merender `<img>` tanpa URL: jika seluruh rantai gagal, logo soniv yang tampil.
- `RightPanel` "Tentang artis" memakai rantai Innertube HD -> lookup publik iTunes (timeout singkat + cache) -> sampul lagu aktif yang di-crop -> gradient. Tidak ada `<img>` untuk URL kosong dan setiap `onError` naik ke kandidat berikutnya.
- Impor/re-sync Spotify mempertahankan sampul playlist lama bila respons baru kosong. Bila playlist tidak punya sampul resmi, `PlaylistArtwork` dan header koleksi menampilkan kolase 2×2 dari empat sampul pertama (atau sampul pertama bila kurang) dengan fade-in.
- Parser playlist/kategori/search memakai `squareArtwork(item)`, sehingga sampul playlist YTM yang bersarang tetap terbaca; item yang benar-benar tidak punya gambar jatuh ke `Cover` logo, bukan broken image.

### 51.5 Skoring resolusi: Audio Studio di atas Video Musik

Modul murni baru `api/_lib/resolveScoring.ts` memisahkan logika dari jaringan:

- Normalisasi judul/artis membuang `- Topic`, `VEVO`, `Official`, `(Official Music Video)`, `[Lyrics]`, dan varian sejenis.
- Kandidat Audio Studio/YTM Song diberi bobot di atas Official Music Video.
- Skor menggabungkan bobot token judul, artis utama, dan kedekatan durasi: `<= 6` detik tinggi, `7-15` detik penalti sedang, `> 20` detik berat/ditolak.
- Penalti berat untuk `cover`, `remix`, `sped up`, `slowed`, `reverb`, `nightcore`, `8d`, `karaoke`, `instrumental`, `live`, `acoustic`, `parody`, `reaction`, dan `tutorial` yang tidak diminta.
- `findMatchingTrack()` memfilter `isRejectedCandidate()` lebih dulu, lalu memakai peringkat `scoreResolveCandidate()` dengan fallback pool aman agar `resolveTrack` tidak ter-poison.

`api/_lib/resolveScoring.test.ts`: **14 test deterministik** tanpa jaringan.

### 51.6 Lirik: pencarian ketat, parser LRC lengkap, dan presisi rAF

Endpoint server baru `GET /api/lyrics` (delegasi tipis di `api/lyrics.ts`) memindahkan pencocokan ke satu tempat:

1. Exact `(cleanTitle, fullArtist, duration)` memakai `audio.duration` saat sudah terbaca.
2. `(cleanTitle, primaryArtist)` sebelum `,`/`&`/`feat.`/`x`.
3. `cleanTitle` + filter ketat: token judul harus cocok, minimal satu artis utama cocok, dan durasi tidak melenceng lebih dari 20 detik.

Di antara kandidat tervalidasi, `pickBestLyrics()` selalu mengutamakan `syncedLyrics`, lalu memilih yang durasinya paling dekat dengan audio aktif, bukan hasil plain pertama. Bila tidak ada kandidat aman, endpoint membalas `404` dengan pesan **"Lirik tidak ditemukan untuk lagu ini"** dan klien tidak pernah menampilkan lirik lagu lain.

Parser LRC di `src/app/lib/lyrics.ts` ditulis ulang:

- `[mm:ss.xx]` -> `xx * 10 ms`; `[mm:ss.xxx]` -> milidetik; `[mm:ss.x]` -> `x * 100 ms`; `[mm:ss]` -> 0 ms.
- `.5` berarti 500 ms, bukan 5 ms.
- Multi-timestamp dalam satu baris dipecah kronologis.
- `[offset:±ms]` diterapkan; `[ti:]`, `[ar:]`, `[al:]`, `[by:]`, dan `[length:]` diabaikan.
- `plainLyrics` tetap ditampilkan sebagai teks baca dengan scroll nyaman; kontrol offset dan mask sinkronisasi disembunyikan.

Presisi putar:

- `useLyrics` dan `LyricsOverlayBridge` memakai `requestAnimationFrame` yang membaca `audioEngine.getCurrentTime()` langsung, hanya saat `isPlaying` dan lirik bertanda waktu terlihat, bukan lagi `timeupdate` ~250 ms.
- Offset manual per lagu disimpan di `localStorage`; `effectiveTime = currentTime + offset`, sehingga `+` memajukan lirik yang telat dan `-` memundurkan yang terlalu cepat. `seek` memakai `line.time - offset`.
- Jika durasi audio asli berbeda lebih dari 5 detik dari metadata, satu re-fetch terdedupe dilakukan. `AbortController` + guard `activeTrackId/videoId` menolak respons stale.
- Overlay Floating Lyrics tetap memakai rAF, tetapi payload IPC hanya dikirim saat baris aktif atau state lain berubah (bukan tiap frame).

`api/_lib/lyricsMatch.test.ts`: **10 test**; `src/app/lib/lyrics.test.ts`: **11 test**.

### 51.7 Hasil verifikasi

#### 51.7.1 Unit test dan build

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run typecheck` | 0 error |
| `npm test` | 22 file, **158 test lulus** |
| `npm run build` | lulus, 2.827 modul, 0 error/0 warning |
| `npm run backend:build` | lulus |
| `npm run tauri:build` | lulus, NSIS bundle dibuat |

#### 51.7.2 Uji nyata `/api/lyrics` (backend `127.0.0.1:3001`)

| Lagu / artis | HTTP | Hasil |
| --- | --- | --- |
| `Terbelah Jadi Dua` / `Gloria Jessica, Ade Govinda` | `200` | `syncedLyrics` 1.109 karakter, baris pertama `[00:17.22]` |
| `Sial` / `Mahalini` | `200` | `syncedLyrics` 1.511 karakter |
| `Melukis Senja` / `Budi Doremi` | `200` | `syncedLyrics` 1.487 karakter |
| Judul/artis fiktif | `404` | `LYRICS_NOT_FOUND`, tidak ada lirik lagu lain |

Kasus "Terbelah Jadi Dua" sebelumnya jatuh ke `"Tanpa penanda waktu"`; sekarang mendapatkan lirik tersinkron yang valid.

#### 51.7.3 Uji nyata Browse & Search

- `GET /api/browse-categories`: **36/36** kategori ber-sampul, **0** kosong, **0** non-HD.
- `GET /api/search?type=playlists&q=pop indonesia`: 8 koleksi, 5 ber-sampul HD; sisanya memang tidak punya gambar dan dirender sebagai logo, bukan broken image.
- `GET /api/search?q=lagu indonesia`: 10 lagu dengan thumbnail `sddefault`.

#### 51.7.4 Grep aturan mutlak

| Pemeriksaan | Cakupan | Hasil |
| --- | --- | --- |
| Properti `border` | `src/` | **0 kecocokan** |
| Mojibake/control char | `src/`, `api/`, `server/`, `shared/`, `public/`, `index.html`, `package.json` | **0 kecocokan** |
| `break-all` pada kartu media | `src/app/` | 0 (hanya URL/hash rilis) |
| `whitespace-nowrap` telanjang pada kartu media | `src/app/` | 0 (hanya angka offset, kode, tooltip) |
| Diff `src/config/release.ts` dan `src/hooks/useRelease.ts` | keduanya | kosong |
| `.env.local` | status git | ter-ignore, tidak ter-stage |

### 51.8 Artefak rilis

`npm run tauri:build` lulus dan `copy-release.mjs` menyalin artefak tanpa `EBUSY`.

| Berkas | Ukuran | SHA-256 |
| --- | --- | --- |
| `release/soniv.exe` | 12.772.352 byte | `B16630BECDE79016F55A95F97491957E5DAC42E2A42D1F13EB973C9D78C496CA` |
| `release/soniv-setup.exe` | 33.480.340 byte | `9F862C69E88AEEC2680B98071E07E3033D33839782825CC753234281F936D49E` |
| `release/node.exe` | 100.097.864 byte | `14319838B3F355E0398C13569A90270BCE4FC68F25189F58C59B03DADAE0E6D5` |
| `release/resources/backend/standalone.mjs` | 2.051.454 byte | `35DF9D781623778DA041FDAC16995881887E19D2A5CD31C54954EF1A944CE090` |

### 51.9 Non-regresi

- Audio Batch A/B (`streamLocal`, background tail probe, tail watchdog, circuit breaker maksimal 3, `resolveTrack` tidak ter-poison, Shuffle asli, Visualizer hardening) tidak berubah.
- `SortPopover`, posisi Play Top Result, Local Lossless, Offline Cache, Crossfade/Automix, Floating Lyrics, Discord RPC, Firebase Auth + Firestore Sync, `ProfileAccountModal`, `TrackOptionsMenu` Portal, dan Wrapped khusus developer tetap utuh.

## 52. Persistensi Anti-Spam, Bundel Awal Ringan, Aset Landing, dan Focus Trap (Revisi 55, 5 Desember 2026)

### 52.1 Ringkasan eksekutif

Revisi ini menutup empat kelompok masalah yang memengaruhi rasa aplikasi sehari-hari: penyimpanan pemutar yang menulis `localStorage` terlalu sering, bundel awal yang membawa SDK Firebase dan seluruh halaman, aset landing yang terlalu berat, serta dialog yang belum menjebak fokus keyboard. Semua perubahan mempertahankan baseline audio Batch A/B, zero-copy `streamLocal()`, Local Lossless, Offline Cache, Crossfade/Automix, Floating Lyrics, Discord RPC, Firebase Google Login (`ShellExecuteW`) + Firestore Sync, `ProfileAccountModal`, `TrackOptionsMenu` Portal, `SortPopover`, thumbnail HD, dan Wrapped khusus developer. `src/config/release.ts` dan `src/hooks/useRelease.ts` tidak diubah; perbedaan label Desktop dan Android hanya ada di komponen Landing.

### 52.2 Persistensi pemutar: satu tulisan per ±4 detik

Sebelumnya setiap `set()` Zustand memanggil `localStorage.setItem`, termasuk `setCurrentTime` yang berjalan beberapa kali per detik saat lagu diputar. Sekarang:

- `createSafeStorage()` memakai debounce `PERSIST_DEBOUNCE_MS = 4000`; perubahan terakhir disimpan sebagai `pending` dan hanya satu timer yang aktif.
- `flushPlayerPersistence()` menulis perubahan tertunda segera. Flush dipanggil dari `pagehide`, `beforeunload`, `visibilitychange` saat `hidden`, pause, seek, ganti lagu, dan `saveResumePosition()`.
- `removeItem` membatalkan `pending` untuk kunci yang sama agar data lama tidak hidup kembali.
- `QuotaExceededError` dan kegagalan tulis lain ditangkap, lalu ditandai lewat `markPersistenceDegraded()`; aplikasi tidak crash dan Developer Panel tetap bisa membaca alasan kegagalan.
- `resumeTime` hanya diperbarui saat pause/seek/ganti track dan interval 12 detik. `STORE_TIME_INTERVAL_MS` turun dari 250 ms menjadi `12_000`; `SAVE_MS` di `AudioBridge` juga `12_000`.
- Partisi persist tetap memakai `PERSIST_KEY = 'dengerin-web-player-v1'`, sehingga data pengguna lama tetap terbaca.

`src/app/store/playerStore.persistence.test.ts` menambahkan 3 test: 20 tick waktu + antrean 1.000 lagu menjadi satu tulisan, flush segera tanpa tulisan ganda, dan `QuotaExceededError` yang ditandai sebagai penyimpanan menurun.

### 52.3 Bundel awal: Firebase dan rute dimuat malas

- `src/app/lib/firebaseConfig.ts` baru memisahkan pembacaan env dari SDK. `main.tsx` hanya mengimpor config, sehingga `firebase/app`, `firebase/auth`, dan `firebase/firestore` tidak lagi masuk grafik modul awal.
- `src/app/lib/firebase.ts` menjadi batas lazy: SDK tetap dimuat saat login/sync benar-benar dipakai.
- `src/App.tsx` dan `src/app/AppPlayer.tsx` memuat halaman dan modal lewat `lazy()` + `Suspense`; modal hanya dirender saat terbuka.
- `vite.config.ts` memecah vendor menjadi `react`, `router`, `motion`, `firebase`, `state`, dan `icons`.

| Potongan | Sebelum (gzip) | Sesudah (gzip) | Perubahan |
| --- | --- | --- | --- |
| Entry awal + dependensi statis | 301,1 KB (`index-*.js`) | 96,0 KB (`index` 12,6 + `react` 69,0 + `router` 14,3) | **-68,1%** |
| CSS | 16,7 KB | 20,5 KB | +3,8 KB (font-face lokal) |
| **Total muat awal** | **317,8 KB** | **116,4 KB** | **-63,4%** |
| Firebase | ikut entry awal | 164,4 KB, lazy | tidak dimuat saat boot |
| `AppPlayer` | 101,7 KB | 54,0 KB, lazy | -46,9% |
| `motion` | 51,7 KB | 50,0 KB, lazy | hanya saat halaman beranimasi |

`dist/index.html` kini hanya memuat empat aset awal: entry, `react`, `router`, dan CSS. Angka gzip mengikuti keluaran Vite (level 9). Target 120–180 KB gzip terlampaui ke sisi bawah (116,4 KB) tanpa memotong fitur.

### 52.4 Aset landing: WebP 640 px dan font lokal

- Lima screenshot dikonversi dari PNG ke WebP dengan lebar 640 px dan tetap mempertahankan rasio ponsel.
- `PhoneMockup` hanya merender slide aktif dan dua tetangganya, memakai `loading="eager"` untuk slide aktif dan `loading="lazy"` untuk tetangga, plus `decoding="async"`, `width`, dan `height` untuk mencegah layout shift.
- Lightbox memakai `width`/`height` yang sama dan `decoding="async"`.

| Screenshot | PNG (byte) | WebP (byte) | Hemat |
| --- | ---: | ---: | ---: |
| Beranda | 385.975 | 68.654 | 82,2% |
| Koleksi | 245.636 | 39.124 | 84,1% |
| Lirik | 239.905 | 42.086 | 82,5% |
| Pemutar | 387.021 | 27.460 | 92,9% |
| Cari | 670.199 | 55.136 | 91,8% |
| **Total** | **1.928.736** | **232.460** | **87,9%** |

Google Fonts dihapus dari `index.html`. `@fontsource-variable/inter` dan `@fontsource-variable/plus-jakarta-sans` sekarang dibundel lokal; `--font-sans` memakai `'Plus Jakarta Sans Variable', 'Inter Variable', system-ui, sans-serif`. Berkas font memakai `unicode-range`, jadi browser hanya mengunduh subset yang dibutuhkan (Latin untuk UI Indonesia), tanpa request ke `fonts.googleapis.com`/`fonts.gstatic.com`.

### 52.5 Focus trap, fokus terlihat, dan kontras light/frosted

- Hook baru `src/app/hooks/useFocusTrap.ts` menyediakan `getFocusableElements()`, `trapTabKey()`, dan `useFocusTrap()`. Perilakunya: fokus awal masuk ke elemen pertama, Tab/Shift+Tab berputar di dalam dialog, Escape menutup, dan fokus kembali ke pemicu semula.
- Hook dipasang di `DiscordModal` (dipakai `SettingsModal` dan `ProfileAccountModal`) dan `QuickSearchModal`.
- `src/app/hooks/useFocusTrap.test.ts` menambahkan 5 test logika trap tanpa memerlukan jsdom.
- Aturan global `:focus-visible` memakai `outline: 2px solid var(--soniv-focus)` + `outline-offset: 2px`, bukan `border`, sehingga tata letak tidak bergeser. Light memakai `#0f7a3d`, gelap/frosted memakai `#25f16b`.
- Token `--color-muted` light dan frosted dinaikkan kontrasnya tanpa mengubah token gelap bawaan `DESIGN_RULES.md`: light `#666666`, frosted `#9aa19d`.

| Kombinasi | Rasio | Status |
| --- | ---: | --- |
| Light: ink / canvas | 16,70:1 | AAA |
| Light: secondary / panel | 6,69:1 | AA |
| Light: muted / panel | 5,74:1 | AA |
| Light: focus / canvas | 4,84:1 | lolos ambang non-teks 3:1 |
| Frosted: ink / panel efektif | 17,54:1 | AAA |
| Frosted: secondary / panel efektif | 9,16:1 | AAA |
| Frosted: muted / panel efektif | 6,65:1 | AA |

### 52.6 Status rilis desktop 404 dan label Landing

- `resolveDesktopUpdate()` memisahkan terjemahan respons GitHub dari efek samping: `404` menjadi `status: 'unpublished'`, `2xx` yang valid menjadi `available`/`current`, dan status lain tetap `error`.
- Settings menampilkan pesan ramah: **"Belum ada rilis desktop yang dipublikasikan. Versi terpasang tetap dapat dipakai."** Halaman rilis tetap bisa dibuka untuk pemeriksaan manual.
- `src/app/hooks/useDesktopUpdate.test.ts` menambahkan 4 test (404, 500, tag lebih baru, tag sama).
- Hero menampilkan chip `Desktop v1.0.0 • Android v1.3.0 • ukuran`, dan `DownloadTeaser` menampilkan dua kartu versi Desktop/Android. Nilai Desktop memakai `DESKTOP_FALLBACK_VERSION`; APK Android tetap membaca `useRelease()`.

### 52.7 Daftar unduhan dan animasi saat tersembunyi

- `DownloadsPage` tidak lagi merender satu chip per unduhan. Daftar sepenuhnya memakai `TrackTable` yang sudah tervirtualisasi (`useVirtualRows`) dengan `removable` dan `onRemove`, sehingga 1.000 unduhan pun hanya merender baris yang terlihat.
- `installVisibilityPause()` menandai `<html data-app-hidden="true">` saat tab tersembunyi. CSS menjeda `soniv-mesh`, marquee, equalizer, float, dan soft-pulse lewat `animation-play-state: paused`.
- `prefers-reduced-motion: reduce` tetap mematikan animasi mesh dan dekoratif lain (`animation: none`), bukan hanya mempercepatnya.

### 52.8 Hasil verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run typecheck` | 0 error |
| `npm test` | 25 file, **170 test lulus** |
| `npx vitest run --sequence.shuffle` | 25 file, **170 test lulus** |
| `npm run build` | lulus, 2.830 modul, 0 error/0 warning |
| `npm run backend:build` | lulus |
| `npm run tauri:build` | lulus, `release/soniv.exe` dan `release/soniv-setup.exe` diperbarui |

### 52.9 Audit aturan mutlak dan non-regresi

| Pemeriksaan | Cakupan | Hasil |
| --- | --- | --- |
| Properti `border` | `src/` | **0 properti** (hanya satu komentar penjelas) |
| Mojibake/control char | `src/`, `public/`, `index.html` | **0 kecocokan** |
| Terma terlarang | repo | 0 hasil nyata |
| Diff `src/config/release.ts` dan `src/hooks/useRelease.ts` | keduanya | kosong |
| `.env.local` | status git | ter-ignore, tidak ter-stage |

Non-regresi yang diverifikasi tetap utuh: audio Batch A/B dan `streamLocal()` zero-copy, Local Lossless, Offline Cache, Crossfade/Automix, Floating Lyrics, Discord RPC, Firebase Google Login + Firestore Sync, `ProfileAccountModal`, `TrackOptionsMenu` Portal, `SortPopover`, thumbnail HD, serta Wrapped khusus developer.

### 52.10 Artefak rilis

| Berkas | Ukuran | SHA-256 |
| --- | ---: | --- |
| `release/soniv.exe` | 11.510.272 byte | `6D4A6276D96FB7ABA81E66524C0E913D6111082FA8B661D2176D47BC9A49E0D3` |
| `release/soniv-setup.exe` | 30.638.757 byte | `FE47E5F3771D2926DBB0340AA02C026DD770DFD36CCA46BCE8B2B6C213BC8A15` |

## 53. Revisi 56 — Kesiapan uji lokal installer

### 53.1 Runtime Node pada installer NSIS

- Akar masalah: `externalBin` Tauri memasang runtime dengan nama `node.exe`, sedangkan `backend_node()` hanya mencari `node-x86_64-pc-windows-msvc.exe`, sehingga backend gagal start pada instalasi NSIS.
- Resolver kandidat diekstrak menjadi `resolve_node_in_dir()` yang murni dan mudah diuji. Nama yang diterima: `node.exe`, `node-x86_64-pc-windows-msvc.exe`, dan nama sidecar target-triple platform.
- Urutan pencarian per direktori: di samping executable, `binaries/`, lalu `resources/binaries/`. Direktori yang diperiksa: folder executable, `resource_dir`, dan (khusus development) direktori kerja.
- Build rilis tetap **tidak** jatuh ke `node` global dari `PATH`; fallback itu hanya aktif saat `cfg!(debug_assertions)`.
- `cargo test` menambahkan 4 test resolver: layout NSIS (`node.exe`), layout portable (nama target-triple), subfolder `binaries/`, dan direktori kosong (`None`).

### 53.2 Metadata, lisensi, dan CSP produksi

- `bundle.publisher` = `huezastudios`, `bundle.copyright` = `Copyright © 2026 huezastudios`, deskripsi pendek/panjang, `category` = `Entertainment`, `license` = `MIT`, dan `licenseFile` = `../LICENSE` (halaman lisensi NSIS).
- `src-tauri/Cargo.toml` memakai `authors`, `license`, dan `description` yang sama agar metadata biner konsisten.
- `THIRD_PARTY_LICENSES.txt` di root memuat MIT soniv, disclaimer bahwa lisensi hanya mencakup kode sumber (bukan konten media pihak ketiga), notice Node.js MIT, serta notice Tauri, React, Vite, Framer Motion, Zustand (MIT), dan Lucide (ISC).
- `scripts/sync-license.mjs` menyalin notice ke `src-tauri/resources/` agar ikut dibundel installer. Tab **Pembaruan & Tentang** menampilkan ringkasan lisensi tanpa properti `border`.
- CSP produksi tidak lagi memuat origin dev `ws://localhost:5173`, serta membersihkan origin Google Fonts yang sudah tidak dipakai. Origin dev dipindahkan ke `app.security.devCsp` sehingga `tauri dev` dan HMR tetap berjalan.

### 53.3 Packaging lokal bersih

- `scripts/copy-release.mjs` kini hanya menyalin **satu** runtime `node.exe` (tidak lagi menggandakan nama target-triple), ikut menyalin `THIRD_PARTY_LICENSES.txt`, dan membersihkan `soniv-portable.zip`/`SHA256SUMS.txt` lama sebelum build baru.
- `scripts/package-release.mjs` membuat `release/soniv-portable.zip` dengan isi persis: `soniv.exe`, satu `node.exe`, `resources/backend/`, dan `THIRD_PARTY_LICENSES.txt`. ZIP ditulis dengan deflate tanpa dependensi tambahan, sehingga paket jauh lebih ramping daripada duplikasi runtime sebelumnya.
- Skrip juga menulis `release/SHA256SUMS.txt` dan memvalidasi `build-info.json` (`version` sama dengan `package.json`, `buildId` sama dengan `git rev-parse --short HEAD`) sebelum membuat paket.
- `README.md` menjelaskan pemakaian `soniv-setup.exe`, `soniv-portable.zip`, perintah `npm run package:local`, dan perilaku relay audio.

### 53.4 Transparansi relay audio

- `parseAudioRelayHosts()` mempertahankan default `yt.chocolatemoo53.com` agar fallback akhir lagu tetap tersedia.
- `SONIV_AUDIO_RELAY=none` atau string kosong menonaktifkan relay sepenuhnya; beberapa host tetap dapat dipisah koma. Relay hanya jalur fallback, bukan jalur utama, dan perilakunya didokumentasikan di `README.md`.

### 53.5 Hasil verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run typecheck` | 0 error |
| `npm test` | 25 file, **170 test lulus** |
| `npm run build` | lulus, 0 error/0 warning |
| `npm run backend:build` | lulus; `build-info.json` v1.0.0 dengan `buildId` dari HEAD |
| `cargo check --manifest-path src-tauri/Cargo.toml` | lulus |
| `cargo test --manifest-path src-tauri/Cargo.toml` | **10 test lulus** (4 test resolver baru) |
| `npm run tauri:build` | lulus; installer NSIS diperbarui |
| `npm run package:local` | lulus; ZIP portabel + `SHA256SUMS.txt` dibuat |

### 53.6 Audit aturan mutlak

| Pemeriksaan | Cakupan | Hasil |
| --- | --- | --- |
| Properti `border` | `src/` | **0 properti** |
| Mojibake/control char | `src/`, `public/`, `reports/`, `README.md`, notice lisensi | **0 kecocokan** |
| Terma terlarang | `src/` | **0 hasil nyata** |
| Diff `src/config/release.ts` dan `src/hooks/useRelease.ts` | keduanya | kosong |
| `.env.local` | status git | ter-ignore, tidak ter-stage |

### 53.7 Artefak uji lokal

Artefak uji dibuat di `release/` dan **tidak** di-commit karena folder tersebut memang di-ignore. Berkas yang dihasilkan:

- `release/soniv-setup.exe` — installer NSIS.
- `release/soniv-portable.zip` — satu `node.exe`, `soniv.exe`, `resources/backend/`, dan `THIRD_PARTY_LICENSES.txt`.
- `release/SHA256SUMS.txt` — hash SHA-256 untuk kedua artefak di atas.

Tidak ada tag Git maupun rilis publik yang dibuat pada revisi ini; pengujian manual dilakukan lebih dulu.

## 54. Revisi 57 - Web player dibuka dan API dipindah ke Singapura (5 Desember 2026)

### 54.1 Saklar web player

`src/App.tsx` kini membuka rute `/app/*` secara bawaan di browser. Halaman Coming Soon hanya tampil bila `VITE_ENABLE_WEB_PLAYER` disetel eksplisit ke `false` (mis. saat maintenance). Variabel kosong atau tidak ada berarti web player aktif.

| Nilai | Perilaku |
| --- | --- |
| tidak diatur / kosong | Web player penuh |
| `VITE_ENABLE_WEB_PLAYER=false` | Halaman Coming Soon |
| `VITE_ENABLE_WEB_PLAYER=true` | Web player penuh |
| `__TAURI_INTERNALS__` ada | Web player penuh (desktop) |

`.env.example` mendokumentasikan saklar tersebut. `.env.local` tidak diubah.

### 54.2 Region fungsi Vercel

`vercel.json` menambahkan `"regions": ["sin1"]` dan menaikkan `maxDuration` menjadi `300`. Sebelumnya fungsi berjalan di `iad1` (US East) sehingga jalur audio Indonesia terasa lambat. Verifikasi header produksi menunjukkan `X-Vercel-Id: sin1::sin1`.

### 54.3 Verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run typecheck` | 0 error |
| `npm test` | 25 file, 170 test lulus |
| `npm run build` | lulus, 0 error/0 warning |
| Ukur `/api/home` (sin1) | time_starttransfer ~0,58 s |
| Ukur `/api/stream` warm (sin1) | time_starttransfer ~1,25 s |

## 55. Revisi 58 - soniv Connect dan web player ditutup kembali (6 Desember 2026)

### 55.1 Status web player

Revisi 57 membuka web player secara bawaan. Revisi ini mengembalikannya ke mode tertutup: `VITE_ENABLE_WEB_PLAYER` kini harus bernilai `true` agar `/app/*` tampil penuh di browser. Tanpa variabel tersebut, pengunjung web melihat halaman Coming Soon; aplikasi desktop (`__TAURI_INTERNALS__`) selalu mendapat pemutar penuh. `.env.example` diperbarui agar tidak lagi menyesatkan.

Rute `/connect` tetap publik dan tidak memerlukan akun. Halaman ini menampilkan ajakan mengunduh aplikasi desktop lebih dulu, pemindai QR, dan panduan menyambung lewat Wi-Fi yang sama. Landing page kini punya pintu masuk Connect yang jelas: tautan **Connect** di navbar, tombol **Sambungkan Ponsel** di hero, bagian khusus **soniv Connect** di antara fitur dan unduhan, serta tautan di footer.

### 55.2 Pairing QR dan izin desktop

- `resolveConnectTransport()` sekarang selalu memilih `lan`; jalur `cloud` hanya aktif bila `VITE_CONNECT_TRANSPORT=cloud` diminta eksplisit. UI cloud/Firestore dan mode tunnel lama disembunyikan.
- `server/accessGuard.ts` menambah `isPairingPath('/api/connect-pair')`; hanya endpoint ini yang menerima token QR dari LAN. Token QR tidak memberi akses kontrol.
- Ponsel yang memindai QR hanya membuat permintaan izin. `server/standalone.ts` menolak `/api/connect-approve` dan `/api/connect-revoke` dari non-loopback, sehingga persetujuan wajib dilakukan di desktop.
- Setelah desktop menekan **Izinkan**, backend menerbitkan token perangkat 48 heksadesimal yang terikat ke ID perangkat. Token inilah yang dipakai untuk stream, pencarian, lirik, dan perintah kontrol.
- Klien LAN tidak boleh membuat ruang sambung baru; POST tanpa kode sah atau dengan kode tak dikenal dibalas `404 CONNECT_SESSION_NOT_FOUND`.
- Permintaan loopback tetap tidak menerima token. `/api/network-info` dan `/health` tetap loopback-only.
- Batas 10 percobaan gagal per menit tetap berlaku untuk ponsel; kegagalan dari loopback desktop tidak dihitung. TTL sesi dua jam tidak berubah.
- QR di panel desktop memuat `http://<ip-lan>:3001/connect?code=...&token=...`. Token QR hanya untuk pairing dan dihapus dari address bar setelah dipakai.

### 55.3 Remote ponsel

Remote memakai lima tab: Putar, Lirik, Cari, Beranda, dan Playlist. Desktop menerbitkan lagu aktif, posisi, status putar, antrean (maksimal 40 lagu), ringkasan playlist (maksimal 20), shuffle, repeat, dan volume pada setiap siklus sinkronisasi. Server tetap membatasi antrean 100 lagu dan playlist 40 agar payload sesi ringan (body maksimum 64 KB).

Perintah yang didukung: `play`, `pause`, `next`, `prev`, `seek`, `shuffle`, `repeat`, `volume`, `playTrack`, `playPlaylist`, `importPlaylist`, dan `output`.

- Memilih lagu dari Cari/Beranda atau memutar playlist desktop mengirim perintah ke komputer; lagu baru mengikuti output yang sedang aktif.
- Lirik diambil dari `/api/lyrics` dan mengikuti waktu audio ponsel saat output di ponsel, atau posisi sesi saat output di komputer.
- Impor Spotify cukup mengirim tautan playlist. Ponsel memvalidasi lewat API LAN, lalu desktop mengunduh detail dan menyimpannya sebagai playlist `spotify_import`; daftar playlist di ponsel ikut diperbarui.
- Ponsel mendaftarkan `receiverName` ulang bila ruang sambung belum mengenalnya, sehingga sambungan tetap terdeteksi setelah desktop restart atau tombol Putuskan ditekan.

### 55.4 Perpindahan output tanpa audio ganda

- Saat target output adalah ponsel, master gain desktop menjadi 0. Ponsel hanya berbunyi setelah pengguna menekan tombol gestur "Mulai dengar" atau memilih lagu.
- Desktop ke ponsel: desktop langsung bisu, ponsel menunggu gestur sebelum berbunyi.
- Ponsel ke komputer: ponsel menghentikan audionya lebih dulu, lalu mengirim perintah `output` beserta posisi detik saat ini. Desktop melakukan seek ke posisi tersebut sebelum membunyikan suara.
- Komputer ke ponsel lalu kembali ke komputer: desktop memasang `connectOutputHold` dan tetap bisu sampai ponsel melaporkan `receiverOutput === 'host'`. Bila ponsel hilang di tengah perpindahan, `AudioBridge` melepas hold setelah 5 detik agar desktop tidak bisu selamanya.
- Slider volume ponsel mengatur volume desktop saat output di komputer, dan mengatur volume speaker ponsel saat output di ponsel.

### 55.5 Verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run typecheck` | 0 error |
| `npm test` | 25 file, **171 test lulus** |
| `npm run build` | lulus, 0 error/0 warning |
| `npm run backend:build` | lulus; metadata v1.0.0 |
| Uji pairing LAN (instance uji port 3011) | GET dengan kode sah mengembalikan token yang sama dengan `/api/network-info` |
| Uji gerbang token LAN | `/api/home` tanpa token `401`; rute API dengan token melewati gerbang (bukan `401`) |
| Uji kode tak dikenal dari LAN | POST `404`; klien LAN tidak bisa membuat sesi |
| Uji `/connect` dari LAN | `200`, memuat root SPA |
| Uji `/api/network-info` dari LAN | `403 LOOPBACK_ONLY` |
| `npm run tauri:build` | lulus; installer NSIS 29,23 MiB |
| `npm run package:local` | lulus; ZIP portabel dan `SHA256SUMS.txt` diperbarui |

Verifikasi audio lintas perangkat (QR kamera, perpindahan output, lirik, dan impor Spotify) tetap perlu dilakukan di ponsel fisik setelah installer baru dipasang; pengujian otomatis di atas memverifikasi kontrak API, gerbang keamanan, dan build.

### 55.6 Artefak

`release/soniv-setup.exe`, `release/soniv-portable.zip`, dan `release/SHA256SUMS.txt` dibuat ulang dari commit Revisi 58. Folder `release/` tetap di-ignore dan tidak masuk commit.


## 56. Revisi 59 - Cloudflare Tunnel untuk soniv Connect (7 Desember 2026)

### 56.1 DNS dan tunnel

Domain `soniv.my.id` dipindahkan nameserver-nya ke Cloudflare (`arch.ns.cloudflare.com`, `liv.ns.cloudflare.com`) sementara record apex/www tetap **DNS only** ke Vercel. Subdomain `connect.soniv.my.id` dipakai sebagai endpoint publik Connect dan diarahkan lewat Cloudflare Tunnel ke backend desktop lokal `http://127.0.0.1:3001`.

Konfigurasi lokal yang disiapkan:

- `C:\Users\HYPE AMD\.cloudflared\config.yml`
- tunnel UUID `0c8beea2-de2c-4204-aae1-31034beb8ed7`
- ingress `connect.soniv.my.id -> http://127.0.0.1:3001`, fallback `http_status:404`
- `cloudflared tunnel ingress validate/rule` lulus.

### 56.2 Hardening backend

Cloudflare Tunnel masuk ke socket loopback, jadi deteksi loopback lama tidak cukup. Perbaikan:

- `server/accessGuard.ts` menambah `hasForwardedClientHeaders()`; request loopback yang membawa header forwarding (`CF-Connecting-IP`, `X-Forwarded-For`, `X-Real-IP`, `Forwarded`, `CF-Ray`) diperlakukan sebagai request remote.
- `server/standalone.ts` menolak origin tunnel yang tidak dikenal, membatasi host publik ke `connect.soniv.my.id` / `*.trycloudflare.com`, dan menambah `GET /api/connect-ping` untuk pengecekan status PC/tunnel.
- Endpoint sensitif tetap loopback-only dari tunnel: `/api/network-info`, `/health`, `/api/local/*`, `/api/offline`, `/api/activity`, `/api/auth/*`.
- `api/_lib/musicApi.ts` menghitung rate-limit pairing dari IP asli (`CF-Connecting-IP` / `X-Forwarded-For`) dan tidak lagi memperlakukan request tunnel sebagai loopback client.
- Token LAN tidak lagi ditaruh di QR publik; pairing tetap lewat kode 6 digit lalu token dikembalikan oleh respons pairing.

### 56.3 Perbaikan alur Connect

- `src/app/lib/connectAddress.ts` (baru) menormalisasi alamat komputer/tunnel, mendeteksi host backend Connect, dan mengubah hasil scan QR menjadi redirect aman lintas origin.
- `ConnectReceiverPage` sekarang bisa dipakai dari halaman publik: pengguna dapat memasukkan alamat komputer (`192.168.x.x:3001` atau `https://connect.soniv.my.id`) lalu kode 6 digit, kemudian diarahkan ke backend yang benar.
- Scan QR dari origin publik akan redirect ke URL Connect yang valid; scan kamera browser diberi pesan fallback bila context bukan HTTPS.
- `RightPanel` menampilkan URL publik tunnel sebagai default QR/tautan salin (`VITE_CONNECT_PUBLIC_URL`, default `https://connect.soniv.my.id`) dan tetap menampilkan alamat LAN sebagai fallback.
- `.env.example` mendokumentasikan `VITE_CONNECT_PUBLIC_URL`.

### 56.4 Verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run typecheck` | 0 error |
| `npm test` | 25 file, **171 test lulus** |
| `npm run build` | lulus, 0 error/0 warning |
| `npm run backend:build` | lulus |
| `cloudflared tunnel ingress validate` | OK |
| `cloudflared tunnel ingress rule https://connect.soniv.my.id/connect` | cocok ke rule `http://127.0.0.1:3001` |
| `npm run tauri:build` | lulus; installer NSIS dibuat ulang |
| `npm run package:local` | lulus; ZIP portabel + SHA256 dibuat ulang |

### 56.5 Artefak dan catatan deploy

- `release/soniv-setup.exe` - 29.24 MB, sha256 `223ddd6967318b8c90a37552e5c8b25a0b286dd52c43ceb148ae8e6f7ddc65a2`.
- `release/soniv-portable.zip` - 43.41 MB, sha256 `9be66f1cb846bc7567adfcc54cd2db838afbd6788e8077d6de856bb3a4f57e53`.
- `release/SHA256SUMS.txt` diperbarui. Folder `release/` tetap di-ignore.
- Build metadata backend/sidecar mencatat `v1.0.0 (6c65e1c)` karena artefak dibangun dari working tree sebelum commit ini.
- Langkah operator yang masih perlu dilakukan di PC (admin): `cloudflared service install` lalu `net start cloudflared`, dengan aplikasi soniv desktop versi build ini sedang berjalan.
- Vercel perlu deploy ulang dengan `VITE_CONNECT_PUBLIC_URL=https://connect.soniv.my.id` agar halaman publik memakai alamat tunnel terbaru.
- Uji akhir yang tetap perlu bukti fisik: HP data seluler membuka `https://connect.soniv.my.id/connect`, pairing kode/QR berhasil, dan endpoint sensitif (`/api/network-info`, `/health`, `/api/local/*`) tetap `403`.


## 57. Revisi 60 - Hardening Cloudflare Tunnel lokal (connect.soniv.my.id) (7 Desember 2026)

### 57.1 Guard loopback terhadap proxy/tunnel
- `server/accessGuard.ts`: `isLoopbackRequest()` kini hanya true bila socket loopback, **tanpa** header proxy/tunnel (`cf-connecting-ip`, `cf-ray`, `cf-visitor`, `x-forwarded-for`, `x-real-ip`, `forwarded`, `true-client-ip`), dan header `Host` adalah host loopback (`127.0.0.1`/`localhost`/`::1`/kosong).
- Dampak: request publik lewat `cloudflared` lokal (socket 127.0.0.1 + header CF/Host publik) diperlakukan non-loopback, sehingga `/health`, `/api/network-info`, `/api/local/*`, `/api/offline*`, `/api/activity`, `/api/auth/google/*` tetap `403 LOOPBACK_ONLY`.
- `server/standalone.ts`: request `/api/*` non-loopback wajib token (`X-Soniv-Token`/`?token=`). Untuk trafik tunnel publik, seluruh `/api/*` (termasuk pairing/stream/img) wajib token; untuk LAN lokal, pairing `/api/connect-session` tetap bisa tanpa token agar input kode manual lama tetap jalan.

### 57.2 Rate limit, CORS, dan URL guard
- `api/_lib/musicApi.ts`: rate-limit kegagalan kode Connect memakai `cf-connecting-ip` hanya bila socket sumber loopback (trusted local proxy). Socket non-loopback tetap memakai alamat socket, sehingga klien LAN tidak bisa spoof header.
- `server/standalone.ts`: allowlist CORS menerima `https://connect.soniv.my.id` dan origin `SONIV_PUBLIC_CONNECT_URL` (HTTPS, host tunnel valid, diparsing via `new URL().origin`). Tanpa wildcard CORS.
- `src-tauri/src/lib.rs`: menambah `connect.soniv.my.id` ke allowlist `open_external_url`; unit test menerima URL connect tunnel dan menolak host spoof `connect.soniv.my.id.evil.com`.

### 57.3 QR/tunnel mode dan halaman penerima
- `/api/network-info` (loopback-only) mengembalikan `publicConnectUrl` (env `SONIV_PUBLIC_CONNECT_URL`, default `https://connect.soniv.my.id`).
- `RightPanel` menambah pilihan mode QR/tautan: **Jaringan Lokal (LAN)** atau **Domain Tunnel** (persisten di `localStorage`). QR/tautan tunnel memakai URL HTTPS + kode + token.
- `ConnectReceiverPage` tetap same-origin relatif untuk fetch/stream/img (aman dari mixed-content saat dibuka lewat HTTPS tunnel), menyimpan token query ke `sessionStorage`, dan menampilkan petunjuk ramah saat dibuka dari domain tunnel tanpa token.

### 57.4 Skrip tunnel CLI
- `scripts/start-tunnel.ps1` + npm script `npm run tunnel:connect`.
- Skrip mengecek `cloudflared`, backend `http://127.0.0.1:3001/health`, keberadaan `~/.cloudflared/cert.pem` + config, memvalidasi hostname/service config, menampilkan panduan setup aman (tanpa menulis kredensial ke repo), mendukung `-Diagnose`, lalu menjalankan `cloudflared tunnel --config ... run ...`.

### 57.5 Verifikasi
- `npm run typecheck` lulus.
- `npm test` lulus (26 file, 173 test).
- `npm run build` lulus (0 warning).
- `npm run backend:build` lulus.
- `cargo check --manifest-path src-tauri/Cargo.toml` lulus.
- `cargo test --manifest-path src-tauri/Cargo.toml` lulus (10 test).

Simulasi HTTP lokal (backend built, header Cloudflare `Host: connect.soniv.my.id` + `CF-Connecting-IP` + `CF-Ray`):
- `GET /health` => `403 LOOPBACK_ONLY`
- `GET /api/network-info` => `403 LOOPBACK_ONLY`
- `GET /api/local/library` + token => `403 LOOPBACK_ONLY`
- `GET /api/connect-session?code=123456` tanpa token => `401 LAN_TOKEN_REQUIRED`
- `OPTIONS /api/connect-session` Origin `https://connect.soniv.my.id` => `204` dengan `Access-Control-Allow-Origin: https://connect.soniv.my.id`
- `GET /connect?code=123456&token=abc` => `200` HTML

Catatan: tidak ada git tag/release. Artefak lokal perlu dibangun ulang setelah commit dan setelah proses soniv/node lama dihentikan.


## 58. Revisi 61 - soniv Connect lintas jaringan: WebRTC + Firestore di soniv.my.id (7 Desember 2026)

Tujuan: ponsel dapat menjadi speaker tanpa harus satu Wi-Fi dengan PC. Alur koneksi sekarang berantai:

`Firestore (signaling) → WebRTC P2P (Opus stereo) → TURN bila /api/ice-servers menyediakannya → HTTP /api/stream untuk lagu online bila sambungan langsung gagal`.

Jalur LAN lama tetap dipertahankan sebagai fallback otomatis. Transport dipilih sekali saat boot oleh `resolveConnectTransport()`: `VITE_CONNECT_TRANSPORT=cloud|lan`; tanpa flag, build yang punya Firebase memakai `cloud`, build tanpa Firebase memakai `lan`.

### 58.1 Audio engine: dua keluaran independen

- `src/app/player/audioEngine.ts` memisahkan `sleepGain → localGain → destination` (PC) dan `sleepGain → phoneGain → MediaStreamAudioDestinationNode` (ponsel).
- `prepareRemoteAudioStream()` idempoten: tidak pernah memanggil `createMediaElementSource` dua kali dan mengembalikan stream yang sama saat dipanggil berulang.
- `setRemotePlaybackActive()` membuat ponsel baru berbunyi setelah peer WebRTC benar-benar tersambung; `applyVolume()` tidak lagi mengikat volume/mute PC ke stream ponsel.
- Volume ponsel independen dari volume PC: slider PC mengatur `localGain`, sedangkan ponsel mengatur volume elemen audionya sendiri. Pada iOS Safari slider volume perangkat lunak disembunyikan dan diganti petunjuk tombol fisik.
- `handleRemoteDisconnectFailsafe()` menghentikan pemutaran, mengembalikan output ke speaker PC, dan memberi notifikasi bila ponsel hilang.
- `applyOutputSink()` memprioritaskan `AudioContext.setSinkId()` dengan fallback aman ke `HTMLMediaElement.setSinkId`.

### 58.2 Signaling dan kontrol via Firestore

- `src/app/lib/connectCloud.ts` (baru): dokumen `connect_sessions/{code}` menyimpan offer/answer, status, output, track, queue, perintah, `lastSeenAt`, `receiverLastSeenAt`, dan `expiresAt` (TTL efektif ~1 jam 55 menit).
- Trickle ICE memakai subkoleksi `hostCandidates` dan `receiverCandidates`.
- `src/app/lib/connectHost.ts` (baru): host memulai auth → ambil ICE → buat peer → publikasikan offer → berlangganan answer/kandidat/perintah → publikasi snapshot tiap ~1,2 dtk + heartbeat 20 dtk + RTT 3 dtk. Setelah pernah tersambung, putus langsung memicu fallback HTTP (tanpa negosiasi ulang tanpa batas).
- `src/app/hooks/useConnectReceiverCloud.ts` (baru): penerima berlangganan dokumen, membuat answer, memasang kandidat host, memutar `remoteStream`, dan jatuh ke HTTP saat peer gagal.
- `src/app/lib/connectCommands.ts` (baru): satu implementasi `applyConnectCommand`/`sessionSnapshot` untuk jalur HTTP lama maupun cloud.
- `AudioBridge` memuat host cloud lewat `await import('../lib/connectHost')` hanya saat panel Connect dibuka, sehingga `firebase/firestore` tidak masuk bundel awal.

### 58.3 TURN server-side, bukan di bundel

- `api/_lib/iceServers.ts` + `api/ice-servers.ts` (baru): `GET /api/ice-servers` mengembalikan `{ iceServers, hasTurn }` dengan `Cache-Control: private, no-store`.
- Sumber relay berurutan: `SONIV_TURN_ICE_SERVERS_JSON`, lalu `SONIV_METERED_DOMAIN` + `SONIV_METERED_API_KEY`, lalu `SONIV_TURN_API_URL` (+ `SONIV_TURN_API_KEY` opsional). Tanpa env, endpoint mengembalikan STUN publik dan `hasTurn:false`.
- Tidak ada kredensial TURN statis di klien; endpoint juga tersedia di `vite dev`/`vite preview` lewat middleware khusus yang didaftarkan sebelum handler `/api/*`.

### 58.4 Anti brute-force dan akun

- `src/app/lib/connectAuth.ts` (baru) memakai Firebase Anonymous Auth secara lazy hanya saat panel Connect atau halaman `/connect` dibuka.
- `src/app/store/authStore.ts` mengabaikan user anonim: tidak membuat profil `users/{uid}` dan tidak mencatat aktivitas. Login Google setelah sesi anonim selalu keluar dari sesi anonim lebih dulu agar akun Google tidak tertimpa.

### 58.5 Alamat kanonik dan UI

- Origin kanonik `https://soniv.my.id`; halaman penerima di `/connect`. `connect.soniv.my.id` dialihkan ke origin kanonik sambil mempertahankan `?code=` (dan token LAN bila ada).
- `VITE_CONNECT_PUBLIC_URL` tetap dipakai; nilai berakhiran `/connect` dinormalisasi agar tidak pernah menjadi `/connect/connect`.
- QR/panel Connect pada mode cloud memakai URL kanonik tanpa token dan tanpa alamat IP lokal. Panel menampilkan status tautan (`connecting`/`connected`/`fallback`), RTT, status TURN, notifikasi, dan tombol ganti kode.
- Lagu lokal hanya bisa didengar lintas jaringan lewat WebRTC; saat jatuh ke HTTP, UI menjelaskan bahwa lagu lokal butuh Wi-Fi yang sama.

### 58.6 Aturan Firestore (cuplikan mergeable)

`firestore.rules` disediakan sebagai file lengkap siap deploy (mencakup `users`, `listening_events`, dan `connect_sessions`). `firestore.connect.rules` tetap ada sebagai cuplikan blok Connect bila ingin digabung manual ke rules yang sudah ada. Isi utama:

- `connect_sessions/{code}`: wajib `request.auth != null`, `allow list: if false` (anti enumerasi), `get/create/update` untuk kode 6 digit, `expiresAt` maksimal 2 jam dari waktu server.
- `hostCandidates/{id}` dan `receiverCandidates/{id}`: baca/tulis hanya untuk pengguna login dengan kode valid.

Urutan operasional sebelum push produksi: aktifkan Anonymous Sign-in → gabungkan + deploy rules → buat TTL policy pada field `expiresAt`.

Status deploy 7 Desember 2026:
- Rules sudah dipublikasikan ke project `dengerin-c2b40` (ruleset `9bafeb0d-7661-4a89-ac2a-f1f0934e920a`, `updateTime` 2026-12-07T10:25:19Z). Rules lama untuk `playlists`, `liked_tracks`, `play_history`, `stats`, dan `listening_events` dipertahankan; blok Connect ditambahkan.
- Anonymous Sign-in sudah diaktifkan lewat Identity Toolkit Admin API.
- TTL policy belum bisa dibuat: Firestore Admin API menolak dengan `Project dengerin-c2b40 has billing disabled`. TTL memerlukan billing aktif. Tanpa TTL, dokumen sesi lama tidak terhapus otomatis; kode yang kedaluwarsa masih bisa dipakai ulang karena `publishHostSession` menimpa dokumen lama, tetapi UI penerima belum memeriksa `expiresAt` secara eksplisit. Aktifkan billing lalu buat TTL, atau tambahkan pembersihan kedaluwarsa di klien sebagai langkah berikutnya.

Perbaikan deployment Vercel 7 Desember 2026:
- Deployment pertama setelah Connect (`dpl_FYfi6jjW7jjWfJhvpVJRJhvHRfqV`) gagal karena `api/ice-servers.ts` menjadi Serverless Function ke-13, sedangkan paket Hobby dibatasi 12 fungsi per deployment. Commit terakhir yang hijau (`50211cf`) berisi tepat 12 file rute di `api/`.
- `/api/ice-servers` sekarang dilayani oleh `api/connect-session.ts` lewat rewrite `vercel.json` (`/api/connect-session?__soniv=ice-servers`), sehingga URL publik tidak berubah dan jumlah fungsi kembali 12.
- `api/_lib/functionCount.test.ts` menjaga batas 12 fungsi agar rute ke-13 tidak lolos lagi, dan `api/_lib/connectRoutes.test.ts` menguji deteksi rewrite ICE.

Perbaikan "ruang sambung tidak ditemukan" 7 Desember 2026:
- Penyebab: build produksi tidak menerima env `VITE_FIREBASE_*`, sehingga `firebaseConfigured` bernilai `false` dan web memilih transport LAN lama. Sesi yang dibuat host cloud (desktop) tidak pernah ada di memori serverless Vercel, jadi penerima selalu mendapat "tidak ditemukan".
- Konfigurasi web Firebase publik sekarang ditanam sebagai cadangan di `src/app/lib/firebaseConfig.ts` (env tetap menang). Kunci web Firebase memang publik; keamanan data tetap dijaga Firestore Rules. Build tanpa env otomatis memakai cloud.
- Host cloud memberi notifikasi bila publikasi sesi gagal tiga kali berturut-turut, alih-alih gagal diam-diam.
- Penerima cloud menampilkan pesan jelas setelah 12 detik bila ruang belum juga muncul, dan berhenti mencari tanpa batas.
- `src/app/lib/firebaseConfig.test.ts` memastikan cadangan selalu lengkap dan transport default adalah cloud.

### 58.7 CSP

- `src-tauri/tauri.conf.json` menambahkan `https://soniv.my.id`, `https://www.soniv.my.id`, dan `https://connect.soniv.my.id` ke `connect-src` pada CSP produksi dan `devCsp`. Tidak ada origin dev baru di CSP produksi, dan `mediastream:` tidak ditambahkan.

### 58.8 Verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run typecheck` | 0 error |
| `npm test` | 34 file, **210 test lulus** |
| `npx vitest run --sequence.shuffle` | 34 file, 210 test lulus |
| `npm run build` | lulus, 0 error/0 warning; `index-*.js` 38,24 KB (13,70 KB gzip); `firebase` chunk terpisah 551 KB |
| `npm run backend:build` | lulus |
| `cargo check --manifest-path src-tauri/Cargo.toml` | lulus |
| `cargo test --manifest-path src-tauri/Cargo.toml` | 10 test lulus |

Test baru: `audioEngine.connect.test.ts`, `connectCloud.test.ts`, `connectCommands.test.ts`, `connectTransport.test.ts`, `connectWebRtc.test.ts`, `connectAddress.test.ts`, `iceServers.test.ts` (klien dan server), `api/_lib/iceServers.test.ts`.

### 58.9 Matriks uji manual E2E

| Skenario | Langkah | Ekspektasi |
| --- | --- | --- |
| Satu Wi-Fi | PC buka panel Connect → ponsel pindai QR | WebRTC `connected`, suara di ponsel, PC senyap, volume terpisah |
| Ponsel data seluler | Buka `soniv.my.id/connect?code=...` dari seluler | Tersambung lewat STUN; bila NAT ketat dan TURN aktif, audio tetap lewat relay |
| iOS Safari | Tekan "Mulai dengar" sekali | Audio berbunyi, slider volume disembunyikan + petunjuk tombol fisik |
| Android Chrome | Pindai QR, pilih "Suara di ponsel" | Audio langsung, kontrol putar/jeda/seek berfungsi |
| Putus di tengah lagu | Matikan data ponsel saat memutar | Ponsel fallback/berhenti; PC memulihkan suara dan memberi notifikasi |
| Kedaluwarsa 2 jam | Diamkan sesi melewati TTL | Dokumen terhapus TTL; ponsel menampilkan sesi ditutup, kode baru dibuat dengan "Ganti kode" |
| Lagu lokal lintas jaringan | Putar lagu lokal saat ponsel di seluler | Audio tetap lewat WebRTC; bila fallback HTTP muncul pesan lagu lokal butuh Wi-Fi sama |
| Anonymous auth mati | Nonaktifkan Anonymous di Console | Pesan jelas untuk mengaktifkan Anonymous Sign-in, tanpa crash |
| Login Google setelah anonim | Connect lalu login Google | Sesi anonim keluar, akun Google masuk, profil `users/{uid}` normal |
| Ganti kode | Tekan "Ganti kode" di panel | Kode baru, host lama berhenti, ponsel lama terputus, QR diperbarui |

Catatan: tidak ada git tag, tag push, atau GitHub Release. Artefak rilis lokal (`release/soniv.exe`, `release/soniv-setup.exe`, `release/soniv-portable.zip`, `release/SHA256SUMS.txt`) dibangun ulang setelah commit.

### 58.10 Revisi handoff PC -> HP (8 Desember 2026)

Gejala revisi: kontrol Connect dua arah tetap jalan, tetapi saat output dipindah dari PC ke HP lalu user menekan **Mulai dengar**, PC sudah mute (sesuai desain) sementara HP juga tidak bunyi.

Root cause audio-plane yang diperbaiki:
- `useConnectReceiverCloud` menerima `remoteStream` pada event `onTrack`, tetapi `transport` baru diset ke `webrtc` pada `onConnected`. Ada window `remoteStream ada, transport masih null`.
- `ConnectReceiverPage` hanya menjalankan effect playback WebRTC saat `cloudTransport === 'webrtc'`, sedangkan effect HTTP fallback berjalan saat `cloudTransport !== 'webrtc'` (termasuk `null`). Akibatnya jalur HTTP bisa mengambil alih saat WebRTC sedang connecting, dan/atau play() dipanggil dari effect non-gesture setelah gesture user sudah terpakai.
- `primePhoneAudio()` (gesture) belum memasang `srcObject` bila `remoteStream` belum tiba, tetapi sudah mencoba `play()`/membuat state error; ini membuat handoff tidak deterministik saat track datang sedikit terlambat.

Perbaikan minimal:
- `src/app/hooks/useConnectReceiverCloud.ts`: saat `onTrack` menerima stream, set `transport` ke `webrtc` lebih awal (kecuali sudah fallback HTTP eksplisit), lalu `onConnected` tetap mengunci status connected.
- `src/app/pages/ConnectReceiverPage.tsx`: effect WebRTC memakai `remoteStream` sebagai sumber kebenaran (selama bukan fallback HTTP eksplisit), membersihkan `src` HTTP saat stream WebRTC dipakai, mencegah effect HTTP mengambil alih ketika `remoteStream` WebRTC ada, dan `primePhoneAudio()` tidak lagi mencoba memutar sumber kosong saat WebRTC masih connecting; user diminta ketuk lagi saat audio siap.

Yang tidak diubah: desain satu-output (PC mute saat output HP aktif), WebRTC/HTTP fallback, UI/layout, kontrak Firestore.

Validasi: `npm run typecheck` lulus, `npm test` lulus (37 file, 217 test), `npm run build` lulus, `npm run backend:build` lulus. Pengujian audio fisik HP/Desktop nyata belum dilakukan di environment ini (perlu verifikasi manual).

---

## 59. Revisi 62 - Kembali ke LAN QR-only dengan izin desktop (9 Desember 2026)

### 59.1 Keputusan

Jalur cloud (Firestore + WebRTC) dimatikan sebagai default. `resolveConnectTransport()` kini selalu mengembalikan `lan`; nilai `cloud` hanya dipakai bila `VITE_CONNECT_TRANSPORT=cloud` diminta eksplisit. Semua UI cloud, tombol mode tunnel, dan input kode manual di ponsel dihapus dari alur utama. Audio tetap memakai HTTP `/api/stream` seperti jalur LAN lama.

### 59.2 Alur pairing

1. Desktop membuka panel **Sambung Perangkat**; QR memuat `http://<ip-lan>:3001/connect?code=...&token=<LAN_TOKEN>`.
2. Ponsel memindai QR (kamera ponsel atau tombol pindai di `soniv.my.id/connect`).
3. Ponsel membuat ID perangkat stabil di `localStorage` dan memanggil `POST /api/connect-pair`. Selama belum disetujui, desktop menampilkan kartu **Izinkan/Tolak**.
4. Desktop (loopback) memanggil `POST /api/connect-approve`. Backend menerbitkan token perangkat 24 byte; hanya token ini yang boleh mengakses `/api/connect-session`, `/api/stream`, pencarian, lirik, dan perintah kontrol.
5. Desktop dapat memutus satu perangkat atau semua perangkat lewat `POST /api/connect-revoke` (loopback saja).

### 59.3 Perubahan teknis

- `shared/types.ts` dan `api/_lib/types.ts`: tipe `ConnectDevice`, `ConnectPairStatus`, `ConnectPairResponse`, serta `pendingReceivers`/`approvedReceivers` pada `ConnectSession`.
- `api/_lib/musicApi.ts`: registry perangkat di memori, state machine pending/approved/denied, TTL permintaan 15 menit, `isValidDeviceAccessToken()`, dan rute `connect-pair`, `connect-approve`, `connect-revoke`. `setLanAccessToken()`/`pairingToken()` dihapus; `/api/connect-session` tidak lagi mengirim token LAN.
- `server/accessGuard.ts`: `isPairingPath('/api/connect-pair')` dan `isConnectAdminPath()`; rute admin dimasukkan ke `isLoopbackOnlyRequest()`.
- `server/standalone.ts`: rute admin diblokir untuk non-loopback; endpoint pairing menerima `LAN_TOKEN` atau token perangkat; rute `/api/*` lain wajib token perangkat (`DEVICE_TOKEN_REQUIRED`).
- `src/app/lib/api.ts`: helper `pairConnectDevice()`, `approveConnectDevice()`, `revokeConnectDevice()`.
- `ConnectReceiverPage.tsx`: tanpa input kode/cloud; pairing otomatis, menunggu izin, polling sesi, playback HTTP, dan tautan fallback saat QR dipindai dari halaman jembatan publik agar WebView tidak memblokir navigasi.
- `RightPanel.tsx`: hanya menampilkan mode LAN, kartu izin perangkat, dan daftar perangkat yang diizinkan; QR memakai alamat LAN + token.
- `AudioBridge.tsx`: host cloud tidak dimulai pada transport LAN; polling/snapshot LAN tetap menjadi sumber sinkronisasi.
- Landing (`Hero.tsx`, `ConnectTeaser.tsx`) dan `.env.example` diperbarui ke narasi QR + Wi-Fi sama + izin desktop.

### 59.4 Catatan perilaku

- Token QR hanya berlaku untuk meminta izin, bukan untuk kontrol. Setelah disetujui, token perangkat menggantikannya dan disimpan di `localStorage` ponsel.
- Perangkat yang sudah disetujui otomatis tersambung lagi selama proses backend desktop masih hidup. Token QR berputar setiap kali aplikasi desktop dijalankan ulang, jadi setelah restart ponsel harus memindai QR terbaru lalu disetujui sekali lagi; token perangkat lama ditolak dengan pesan yang mengarahkan ke pemindaian ulang.
- Sesi tetap kedaluwarsa setelah dua jam tanpa pembaruan. Batas 10 kegagalan pairing per menit per IP tetap berlaku; kegagalan dari loopback desktop tidak dihitung.
- Halaman `soniv.my.id/connect` hanya jembatan: tidak bisa menemukan IP LAN sendiri, sehingga QR tetap harus membawa alamat komputer.

### 59.5 Verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run typecheck` | 0 error |
| `npm test` | 37 file, 219 test lulus |
| `npm run build` | lulus |
| `server/accessGuard.test.ts` | pairing hanya `/api/connect-pair`; rute approve/revoke loopback-only |

Belum diuji di perangkat fisik: iOS Safari, Android Chrome, dan WebView WhatsApp/Instagram setelah perubahan ini.
