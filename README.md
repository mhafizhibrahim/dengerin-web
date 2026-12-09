<p align="center">
  <img src="public/soniv-full.svg" alt="soniv" width="360" />
</p>

<p align="center">
  Pemutar musik desktop dan web yang ringan, cepat, dan fokus pada pengalaman mendengarkan musik.
</p>

<p align="center">
  <img alt="React" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=111111" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" />
  <img alt="Vite" src="https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white" />
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-22-5FA04E?logo=node.js&logoColor=white" />
  <img alt="Tauri" src="https://img.shields.io/badge/Tauri-v2-24C8DB?logo=tauri&logoColor=white" />
  <img alt="Rust" src="https://img.shields.io/badge/Rust-stable-000000?logo=rust&logoColor=white" />
</p>

## Fitur

- **Zero-Copy Local Streaming** — backend lokal meneruskan audio dengan `Range`/`206`, normalisasi sesi, dan rotasi tail-probe tanpa menyalin berkas utuh.
- **Frameless Desktop UI & Tray** — jendela Tauri v2 tanpa title bar bawaan, tray menu, serta single-instance lock agar tidak ada backend atau jendela ganda.
- **Media Keys Windows** — MediaSession lengkap untuk play/pause, previous/next, seek, metadata, artwork, dan posisi playback di pop-up volume Windows.
- **LAN QR Connect yang aman** — koneksi ponsel memakai token per proses, `timingSafeEqual`, rate-limit `429`, CORS allowlist ketat tanpa `*`, dan URL guard di Rust.
- **EQ 5-Band & Crossfade** — equalizer lima band, preset, crossfade, dan sleep timer langsung di audio engine.
- **Lirik Sinkron** — lirik dari LRCLIB dengan auto-scroll yang menghormati `prefers-reduced-motion`.
- **Impor Playlist** — impor playlist Spotify/YouTube Music, pencarian, koleksi lokal, dan backup JSON.
- **Discord Rich Presence** — status **Listening to soniv** dengan cover lagu, progress bar waktu, dan tombol unduh; memakai Application ID bawaan dan bisa dimatikan dari Pengaturan.
- **Pembaruan Desktop** — pengecekan rilis GitHub untuk aplikasi desktop, terpisah dari kanal APK Android lama.

## Unduh

Rilis desktop terbaru tersedia di halaman GitHub Releases:

**[github.com/mhafizhibrahim/dengerin-web/releases/latest](https://github.com/mhafizhibrahim/dengerin-web/releases/latest)**

Unduh salah satu berkas:

- `soniv-setup.exe` — installer Windows (NSIS); sudah menyertakan runtime Node dan backend lokal.
- `soniv-portable.zip` — versi portabel tanpa instalasi. Ekstrak seluruh isi ZIP, lalu jalankan `soniv.exe`. Di dalamnya sudah ada satu `node.exe`, folder `resources/backend/`, dan `THIRD_PARTY_LICENSES.txt`.

Kanal APK Android tetap memakai repo rilis lama dan tidak diubah oleh rilis desktop ini.

## Pengembangan

Prasyarat: Node.js 22+, Rust stable, dan toolchain Tauri v2 untuk Windows.

```powershell
npm install
npm run backend:build
npm run tauri:dev
```

Perintah penting:

```powershell
npm run dev          # web/Vite
npm run build        # TypeScript check + build web
npm run backend:build
npm run tauri:build  # build installer + salin artefak ke release/
npm run package:local # buat soniv-portable.zip + SHA256SUMS.txt di release/
```

Discord Rich Presence memakai Application ID bawaan `1577622359832002571`; tidak perlu environment variable. Untuk memakai aplikasi Discord lain, timpa client ID saat build:

```powershell
$env:SONIV_DISCORD_CLIENT_ID = "123456789012345678"
npm run tauri:build
```

Presence tetap opt-in lewat Pengaturan dan tidak pernah menggagalkan pemutaran bila Discord tertutup.

Backend lokal mendukung `SONIV_AUDIO_RELAY` untuk relay audio fallback. Default-nya memakai host relay pihak ketiga `yt.chocolatemoo53.com` agar akhir lagu tetap stabil saat URL googlevideo dibatasi. Relay hanya dipakai sebagai fallback, bukan jalur utama. Set `SONIV_AUDIO_RELAY=none` (atau string kosong) untuk menonaktifkan relay sepenuhnya; beberapa host dapat dipisah koma. `SONIV_DIST_DIR` tetap tersedia untuk menunjuk folder aset web lokal.

Untuk uji lokal, setelah `npm run tauri:build` jalankan `npm run package:local`. Skrip itu membuat `release/soniv-portable.zip` (hanya satu `node.exe`), menyalin `THIRD_PARTY_LICENSES.txt`, dan menulis `release/SHA256SUMS.txt`.

## Struktur Singkat

```text
api/                 API serverless + middleware musik
server/standalone.ts backend lokal Node untuk desktop/LAN
shared/              tipe bersama
src/                 React web player, landing page, dan /connect
src-tauri/           shell Tauri v2 (Rust, tray, sidecar, Discord RPC)
reports/             laporan teknis revisi
```

## Lisensi

MIT © 2026 huezastudios. Lihat [LICENSE](LICENSE).

## Cloudflare Tunnel (connect.soniv.my.id, lokal)

Untuk mode testing lokal (tanpa Zero Trust Dashboard), jalankan:

`powershell
npm run tunnel:connect
`

Script scripts/start-tunnel.ps1 akan:
- mengecek cloudflared di PATH,
- mengecek backend lokal http://127.0.0.1:3001/health,
- memverifikasi ~/.cloudflared/config.yml (hostname connect.soniv.my.id -> http://127.0.0.1:3001),
- memberi panduan setup sekali (cloudflared tunnel login/create/route dns) bila config/cert belum ada,
- menjalankan cloudflared tunnel --config <path> run <tunnel>.

Mode diagnosa:

`powershell
powershell -ExecutionPolicy Bypass -File scripts/start-tunnel.ps1 -Diagnose
`

Catatan: jangan menyimpan cert.pem atau file kredensial tunnel (*.json) ke repo.
