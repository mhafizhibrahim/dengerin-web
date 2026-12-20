<p align="center">
  <img src="public/soniv-full.svg" alt="soniv" width="360" />
</p>

<p align="center">
  <strong>Pemutar musik desktop dan web yang ringan, cepat, dan fokus pada pengalaman mendengarkan.</strong>
</p>

<p align="center">
  <img alt="React" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=111111" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" />
  <img alt="Vite" src="https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white" />
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-22-5FA04E?logo=node.js&logoColor=white" />
  <img alt="Tauri" src="https://img.shields.io/badge/Tauri-v2-24C8DB?logo=tauri&logoColor=white" />
  <img alt="Rust" src="https://img.shields.io/badge/Rust-stable-000000?logo=rust&logoColor=white" />
  <img alt="License" src="https://img.shields.io/badge/license-MIT-22C55E?logo=github&logoColor=white" />
</p>

<p align="center">
  <a href="#fitur">Fitur</a> ·
  <a href="#unduh">Unduh</a> ·
  <a href="#pengembangan">Pengembangan</a> ·
  <a href="#lirik">Lirik</a> ·
  <a href="#konfigurasi">Konfigurasi</a> ·
  <a href="#struktur">Struktur</a>
</p>

---

## Fitur

### Pemutaran & audio

- **Zero-Copy Local Streaming** — backend lokal meneruskan audio dengan `Range`/`206`, normalisasi sesi, dan rotasi tail-probe tanpa menyalin berkas utuh.
- **EQ 5-Band & Crossfade** — equalizer lima band, preset, crossfade, dan sleep timer langsung di audio engine.
- **Visualizer & Automix** — visualizer ringan, automix cerdas, dan dukungan pustaka lokal lossless/offline.
- **Media Keys Windows** — MediaSession lengkap untuk play/pause, previous/next, seek, metadata, artwork, dan posisi playback di pop-up volume Windows.

### Desktop & perangkat

- **Frameless Desktop UI & Tray** — jendela Tauri v2 tanpa title bar bawaan, tray menu, serta single-instance lock agar tidak ada backend atau jendela ganda.
- **Pembaruan Desktop** — pengecekan rilis GitHub untuk aplikasi desktop, terpisah dari kanal APK Android lama.
- **Discord Rich Presence** — status **Listening to Soniv** dengan cover lagu, progress bar waktu, dan tombol unduh; opt-in dari Pengaturan.

### Connect & lirik

- **LAN QR Connect yang aman** — koneksi ponsel memakai token per proses, `timingSafeEqual`, rate-limit `429`, CORS allowlist ketat tanpa `*`, dan URL guard di Rust.
- **Lirik Sinkron & Ringan** — LRCLIB sebagai sumber utama, override per lagu, fallback opsional ke Lyrica, cache server/client, dan auto-scroll yang menghormati `prefers-reduced-motion`.
- **Impor Playlist** — impor playlist Spotify/YouTube Music, pencarian, koleksi lokal, dan backup JSON.

---

## Unduh

Rilis desktop terbaru tersedia di halaman GitHub Releases:

**[github.com/mhafizhibrahim/dengerin-web/releases/latest](https://github.com/mhafizhibrahim/dengerin-web/releases/latest)**

| Berkas | Kegunaan |
| --- | --- |
| `soniv-setup.exe` | Installer Windows (NSIS); sudah menyertakan runtime Node dan backend lokal. |
| `soniv-portable.zip` | Versi portabel tanpa instalasi. Ekstrak seluruh isi ZIP, lalu jalankan `soniv.exe`. |

> Kanal APK Android tetap memakai repo rilis lama dan tidak diubah oleh rilis desktop ini.

---

## Pengembangan

Prasyarat: Node.js 22+, Rust stable, dan toolchain Tauri v2 untuk Windows.

```powershell
npm install
npm run backend:build
npm run tauri:dev
```

Perintah penting:

```powershell
npm run dev           # web/Vite
npm run build         # TypeScript check + build web
npm test              # seluruh unit test
npm run typecheck     # TypeScript check saja
npm run backend:build
npm run tauri:build   # build installer + salin artefak ke release/
npm run package:local # buat soniv-portable.zip + SHA256SUMS.txt di release/
```

Untuk uji lokal, setelah `npm run tauri:build` jalankan `npm run package:local`. Skrip itu membuat `release/soniv-portable.zip` (hanya satu `node.exe`), menyalin `THIRD_PARTY_LICENSES.txt`, dan menulis `release/SHA256SUMS.txt`.

---

## Lirik

Lirik diambil lewat satu endpoint backend, `/api/lyrics`, agar pencocokan dan fallback tetap berada di satu tempat yang teruji.

Urutan sumber:

```text
override per lagu → LRCLIB → Lyrica (opsional) → status kosong + tombol Coba lagi
```

Prinsipnya:

- **Ringan** — tidak menjalankan Python/Docker di aplikasi; Lyrica hanya dipanggil bila LRCLIB belum punya lirik synced.
- **Aman** — kandidat lirik tetap melewati validasi judul + artis utama, sehingga lirik lagu lain tidak pernah tampil.
- **Tanpa biaya AI** — parameter `translate`, `romanize`, `word`, dan `syllabus` sengaja tidak dikirim.
- **Cepat** — hasil ditemukan di-cache 6 jam di server dan di localStorage; hasil kosong hanya 5 menit di server.
- **Jujur** — bila memang tidak ada lirik, UI menampilkan status belum tersedia dengan tombol **Coba lagi**, bukan lirik lagu lain.
- **Manual tetap mungkin** — lirik polos atau LRC bisa ditempel dari panel lirik dan disimpan lokal per lagu; lirik manual selalu menang atas sumber otomatis.

Lagu dengan jalur khusus disimpan sebagai metadata override, bukan salinan lirik penuh, supaya repo tetap kecil dan bersih.

---

## Konfigurasi

### Discord Rich Presence

Presence memakai Application ID bawaan `1577622359832002571`; tidak perlu environment variable. Untuk memakai aplikasi Discord lain, timpa client ID saat build:

```powershell
$env:SONIV_DISCORD_CLIENT_ID = "123456789012345678"
npm run tauri:build
```

### Audio relay

Backend lokal mendukung `SONIV_AUDIO_RELAY` untuk relay audio fallback. Default-nya memakai host relay pihak ketiga `yt.chocolatemoo53.com` agar akhir lagu tetap stabil saat URL googlevideo dibatasi. Relay hanya dipakai sebagai fallback, bukan jalur utama.

```powershell
$env:SONIV_AUDIO_RELAY = "none"
```

Beberapa host dapat dipisah koma. `SONIV_DIST_DIR` tetap tersedia untuk menunjuk folder aset web lokal.

### Lyrica (opsional)

Lyrica dipakai sebagai fallback lirik terakhir. Siapkan instansinya sendiri, lalu set URL dasarnya:

```powershell
$env:LYRICA_URL = "https://lyrica.example.com"
```

Kosongkan variabel ini untuk menonaktifkan fallback. Permintaan hanya dikirim saat LRCLIB belum mengembalikan lirik synced, dengan timeout 3,2 detik.

### Cloudflare Tunnel (lokal)

Untuk mode testing lokal tanpa Zero Trust Dashboard:

```powershell
npm run tunnel:connect
```

Mode diagnosa:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/start-tunnel.ps1 -Diagnose
```

Skrip `scripts/start-tunnel.ps1` akan mengecek `cloudflared`, mengecek backend lokal `http://127.0.0.1:3001/health`, memverifikasi `~/.cloudflared/config.yml` (hostname `connect.soniv.my.id` → `http://127.0.0.1:3001`), memberi panduan setup sekali bila config/cert belum ada, lalu menjalankan tunnel.

> Jangan menyimpan `cert.pem` atau file kredensial tunnel (`*.json`) ke repo.

---

## Struktur

```text
api/                 API serverless + middleware musik dan lirik
server/              backend lokal Node untuk desktop/LAN
shared/              tipe bersama
src/                 React web player, landing page, dan /connect
src-tauri/           shell Tauri v2 (Rust, tray, sidecar, Discord RPC)
reports/             laporan teknis revisi
```

---

## Lisensi

MIT © 2026 huezastudios. Lihat [LICENSE](LICENSE).
