use std::fs::{File, OpenOptions};
use std::io::{Read, Write};
use std::net::{Ipv4Addr, SocketAddr, TcpStream};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

use serde::Serialize;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};
use url::Url;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, RunEvent, State, WebviewUrl,
    WebviewWindowBuilder, WindowEvent,
};

mod discord_rpc;

/// Pembuka URL native Windows. `ShellExecuteW` menyerahkan tautan ke handler
/// protokol default (browser) tanpa melewati shell, sehingga query dengan `&`
/// tetap utuh dan URL loopback tidak dibuka sebagai folder File Explorer.
#[cfg(target_os = "windows")]
mod windows_shell {
    use std::ffi::{c_void, OsStr};
    use std::os::windows::ffi::OsStrExt;

    #[link(name = "shell32")]
    extern "system" {
        fn ShellExecuteW(
            hwnd: *mut c_void,
            operation: *const u16,
            file: *const u16,
            parameters: *const u16,
            directory: *const u16,
            show: i32,
        ) -> *mut c_void;
    }

    fn wide(value: &str) -> Vec<u16> {
        OsStr::new(value)
            .encode_wide()
            .chain(std::iter::once(0))
            .collect()
    }

    pub fn open(target: &str) -> Result<(), String> {
        let operation = wide("open");
        let file = wide(target);
        // SW_SHOWNORMAL = 1: jendela browser tampil normal, tanpa konsol.
        let result = unsafe {
            ShellExecuteW(
                std::ptr::null_mut(),
                operation.as_ptr(),
                file.as_ptr(),
                std::ptr::null(),
                std::ptr::null(),
                1,
            )
        };
        let code = result as isize;
        if code <= 32 {
            return Err(format!(
                "Windows gagal membuka tautan (ShellExecuteW kode {code})"
            ));
        }
        Ok(())
    }
}

const MAIN_WINDOW: &str = "main";
const LYRICS_OVERLAY: &str = "lyrics-overlay";
const BACKEND_PORT: u16 = 3001;
const CREATE_NO_WINDOW: u32 = 0x0800_0000;
const BACKEND_SERVICE: &str = "soniv-backend";
const LOG_LIMIT_BYTES: u64 = 2 * 1024 * 1024;

#[cfg(all(windows, target_arch = "x86_64"))]
const NODE_SIDECAR: &str = "node-x86_64-pc-windows-msvc.exe";
#[cfg(all(windows, target_arch = "aarch64"))]
const NODE_SIDECAR: &str = "node-aarch64-pc-windows-msvc.exe";
#[cfg(all(target_os = "linux", target_arch = "x86_64"))]
const NODE_SIDECAR: &str = "node-x86_64-unknown-linux-gnu";
#[cfg(all(target_os = "macos", target_arch = "aarch64"))]
const NODE_SIDECAR: &str = "node-aarch64-apple-darwin";
#[cfg(all(target_os = "macos", target_arch = "x86_64"))]
const NODE_SIDECAR: &str = "node-x86_64-apple-darwin";
#[cfg(not(any(
    all(windows, target_arch = "x86_64"),
    all(windows, target_arch = "aarch64"),
    all(target_os = "linux", target_arch = "x86_64"),
    all(target_os = "macos", target_arch = "aarch64"),
    all(target_os = "macos", target_arch = "x86_64"),
)))]
const NODE_SIDECAR: &str = "node";

struct BackendProcess(Arc<Mutex<Option<Child>>>);

/// Guard atomic agar `restart_backend` tidak berjalan dua kali bersamaan.
struct BackendRestart(Arc<AtomicBool>);

/// Snapshot terakhir untuk jendela lirik, dipakai agar overlay langsung
/// menampilkan data terbaru begitu selesai mount tanpa menunggu event berikutnya.
struct LyricsOverlaySnapshot(Mutex<Option<serde_json::Value>>);

#[derive(Clone, Serialize)]
struct BackendStatus {
    status: String,
    message: String,
}

impl BackendStatus {
    fn new(status: &str, message: impl Into<String>) -> Self {
        Self {
            status: status.to_string(),
            message: message.into(),
        }
    }
}

#[derive(Clone)]
struct BackendStatusState(Arc<Mutex<BackendStatus>>);

fn set_backend_status(state: &BackendStatusState, next: BackendStatus) {
    if let Ok(mut guard) = state.0.lock() {
        *guard = next;
    }
}

/// Kirim status ke UI agar banner tidak menunggu polling berikutnya.
fn emit_backend_status(app: &AppHandle, status: &BackendStatus) {
    let _ = app.emit_to(MAIN_WINDOW, "soniv:backend-status", status.clone());
}

fn update_backend_status(app: &AppHandle, next: BackendStatus) {
    if let Some(state) = app.try_state::<BackendStatusState>() {
        set_backend_status(&state, next.clone());
    }
    emit_backend_status(app, &next);
}

fn backend_port_address() -> SocketAddr {
    SocketAddr::from(([127, 0, 0, 1], BACKEND_PORT))
}

fn json_string(body: &str, key: &str) -> Option<String> {
    let marker = format!("\"{key}\"");
    let after_key = &body[body.find(&marker)? + marker.len()..];
    let value = after_key[after_key.find(':')? + 1..].trim_start();
    if !value.starts_with('"') {
        return None;
    }
    let end = value[1..].find('"')? + 1;
    Some(value[1..end].to_string())
}

struct HealthInfo {
    service: String,
    version: String,
}

/// Baca `/health` dengan HTTP mentah agar tidak menambah dependensi jaringan.
fn backend_health() -> Result<HealthInfo, String> {
    let mut stream = TcpStream::connect_timeout(&backend_port_address(), Duration::from_millis(300))
        .map_err(|error| error.to_string())?;
    stream
        .set_read_timeout(Some(Duration::from_millis(500)))
        .map_err(|error| error.to_string())?;
    stream
        .set_write_timeout(Some(Duration::from_millis(500)))
        .map_err(|error| error.to_string())?;

    write!(
        stream,
        "GET /health HTTP/1.1\r\nHost: 127.0.0.1:{BACKEND_PORT}\r\nConnection: close\r\n\r\n"
    )
    .map_err(|error| error.to_string())?;

    let mut raw = Vec::new();
    stream.read_to_end(&mut raw).map_err(|error| error.to_string())?;
    let text = String::from_utf8_lossy(&raw);
    if !text.starts_with("HTTP/1.1 200") && !text.starts_with("HTTP/1.0 200") {
        return Err("respons bukan HTTP 200".to_string());
    }
    let body = text
        .split_once("\r\n\r\n")
        .map(|(_, body)| body)
        .unwrap_or("");

    Ok(HealthInfo {
        service: json_string(body, "service").ok_or_else(|| "layanan tidak ditemukan".to_string())?,
        version: json_string(body, "version").ok_or_else(|| "versi tidak ditemukan".to_string())?,
    })
}

enum PortState {
    Free,
    Matching,
    Busy(String),
}

/// Port 3001 hanya dipakai ulang bila `/health` menyebut layanan dan versi yang tepat.
fn inspect_port() -> PortState {
    match backend_health() {
        Ok(info) if info.service == BACKEND_SERVICE && info.version == env!("CARGO_PKG_VERSION") => {
            PortState::Matching
        }
        Ok(info) => PortState::Busy(format!(
            "Port {BACKEND_PORT} dipakai backend {} dari layanan {}, sedangkan aplikasi ini membutuhkan {}.",
            info.version,
            info.service,
            env!("CARGO_PKG_VERSION")
        )),
        Err(reason) => {
            if TcpStream::connect_timeout(&backend_port_address(), Duration::from_millis(150)).is_ok() {
                PortState::Busy(format!(
                    "Port {BACKEND_PORT} dipakai proses lain yang bukan backend soniv ({reason})."
                ))
            } else {
                PortState::Free
            }
        }
    }
}

/// Cari bundel backend dari lokasi terinstal, portabel, lalu development.
fn backend_script(app: &AppHandle) -> Option<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();

    if let Ok(root) = app.path().resource_dir() {
        candidates.push(root.join("resources/backend/standalone.mjs"));
        // NSIS menyimpan isi `resources` langsung di folder resource_dir.
        candidates.push(root.join("backend/standalone.mjs"));
    }

    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.join("resources/backend/standalone.mjs"));
            candidates.push(dir.join("backend/standalone.mjs"));
        }
    }

    candidates.push(PathBuf::from("src-tauri/resources/backend/standalone.mjs"));
    candidates.push(PathBuf::from("resources/backend/standalone.mjs"));

    candidates.into_iter().find(|candidate| candidate.is_file())
}

/// Nama runtime Node yang diterima. Installer NSIS memasang `node.exe`,
/// sedangkan layout portable/dev memakai nama target-triple Tauri.
fn node_runtime_names() -> Vec<&'static str> {
    let mut names = vec!["node.exe", "node-x86_64-pc-windows-msvc.exe", NODE_SIDECAR];
    names.dedup();
    let mut unique: Vec<&'static str> = Vec::with_capacity(names.len());
    for name in names {
        if !unique.contains(&name) {
            unique.push(name);
        }
    }
    unique
}

/// Resolver murni untuk satu direktori agar mudah diuji tanpa `AppHandle`.
/// Urutan: di samping executable, `binaries/`, lalu `resources/binaries/`.
fn resolve_node_in_dir(root: &std::path::Path) -> Option<PathBuf> {
    let names = node_runtime_names();
    let dirs = [root.to_path_buf(), root.join("binaries"), root.join("resources").join("binaries")];
    for dir in dirs {
        for name in &names {
            let candidate = dir.join(name);
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }
    None
}

/// Utamakan runtime Node yang dibundel; `node` dari PATH hanya untuk development.
fn backend_node(app: &AppHandle) -> Option<PathBuf> {
    let mut roots: Vec<PathBuf> = Vec::new();

    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            roots.push(dir.to_path_buf());
        }
    }

    if let Ok(root) = app.path().resource_dir() {
        roots.push(root);
    }

    // Fallback direktori kerja hanya untuk development; build rilis wajib
    // memakai runtime yang benar-benar dibundel di samping executable/resource.
    if cfg!(debug_assertions) {
        roots.push(PathBuf::from("."));
    }

    for root in roots {
        if let Some(found) = resolve_node_in_dir(&root) {
            return Some(found);
        }
    }
    None
}

fn backend_log_path(app: &AppHandle) -> Result<PathBuf, String> {
    let data = app.path().app_data_dir().map_err(|error| error.to_string())?;
    // `app_data_dir` berada di dalam %APPDATA%; log sengaja diletakkan tepat di
    // %APPDATA%/soniv/backend.log agar mudah ditemukan pengguna.
    let base = data
        .parent()
        .map(PathBuf::from)
        .unwrap_or_else(|| data.clone())
        .join("soniv");
    Ok(base.join("backend.log"))
}

fn open_backend_log_file(app: &AppHandle) -> Result<File, String> {
    let path = backend_log_path(app)?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    if std::fs::metadata(&path)
        .map(|meta| meta.len() > LOG_LIMIT_BYTES)
        .unwrap_or(false)
    {
        let _ = std::fs::remove_file(&path);
    }
    OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)
        .map_err(|error| error.to_string())
}

fn timestamp() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|value| value.as_secs())
        .unwrap_or(0)
}

/// Jeda pendek untuk menunggu port lepas / health siap; dibatasi 500 ms.
fn restart_poll_delay_ms(attempt: u32) -> u64 {
    (100u64 << attempt.min(3)).min(500)
}

fn append_backend_log(app: &AppHandle, line: &str) {
    if let Ok(mut file) = open_backend_log_file(app) {
        let _ = writeln!(file, "[{}] {line}", timestamp());
    }
}

fn terminate_backend(state: &BackendProcess) {
    // Ambil child dari state lebih dulu supaya watchdog tidak melihat exit
    // sebagai kegagalan saat shutdown/restart yang disengaja.
    let child = state
        .0
        .lock()
        .ok()
        .and_then(|mut guard| guard.take());
    if let Some(mut child) = child {
        let _ = child.kill();
        let _ = child.wait();
    }
}

/// Pantau child backend lewat PID; berhenti diam-diam bila child sudah diganti
/// atau shutdown/restart yang disengaja sudah mengambilnya dari state.
fn spawn_backend_watchdog(app: AppHandle, process: Arc<Mutex<Option<Child>>>, pid: u32) {
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_millis(1_500));

        let exit_status = {
            let Ok(mut guard) = process.lock() else {
                return;
            };
            match guard.as_mut() {
                None => return,
                Some(child) if child.id() != pid => return,
                Some(child) => match child.try_wait() {
                    Ok(None) => None,
                    Ok(Some(status)) => Some(status),
                    Err(_) => return,
                },
            }
        };
        let Some(status) = exit_status else {
            continue;
        };

        // Hanya laporkan bila watchdog yang berhasil mengambil child lama. Bila
        // restart/shutdown lebih dulu mengambilnya, jangan munculkan error palsu.
        let took = process
            .lock()
            .map(|mut guard| {
                let same = guard.as_ref().map(|child| child.id()) == Some(pid);
                if same {
                    *guard = None;
                }
                same
            })
            .unwrap_or(false);
        if !took {
            return;
        }

        let message = match status.code() {
            Some(code) => format!(
                "Backend lokal berhenti (kode {code}). Buka log backend untuk detail."
            ),
            None => "Backend lokal berhenti tanpa kode keluar. Buka log backend untuk detail."
                .to_string(),
        };
        append_backend_log(&app, &format!("watchdog: {message}"));
        update_backend_status(&app, BackendStatus::new("error", message));
        return;
    });
}

/// Tunggu /health siap setelah spawn, lalu kirim status ke UI. Pemeriksaan PID
/// mencegah probe lama menimpa status backend yang baru di-restart.
fn spawn_readiness_probe(app: AppHandle, process: Arc<Mutex<Option<Child>>>, pid: u32) {
    std::thread::spawn(move || {
        let still_current = || {
            process
                .lock()
                .map(|guard| guard.as_ref().map(|child| child.id()) == Some(pid))
                .unwrap_or(false)
        };

        for _ in 0..60 {
            if !still_current() {
                return;
            }
            if matches!(inspect_port(), PortState::Matching) {
                update_backend_status(
                    &app,
                    BackendStatus::new("ready", "Backend lokal aktif dan versinya cocok."),
                );
                return;
            }
            std::thread::sleep(Duration::from_millis(100));
        }

        if !still_current() {
            return;
        }
        update_backend_status(
            &app,
            BackendStatus::new(
                "error",
                "Backend lokal tidak merespons. Buka log backend untuk detail.",
            ),
        );
    });
}

fn spawn_backend(app: &AppHandle) {
    let process_arc = app.state::<BackendProcess>().0.clone();

    {
        let Ok(mut guard) = process_arc.lock() else {
            return;
        };
        if let Some(child) = guard.as_mut() {
            if child.try_wait().ok().flatten().is_none() {
                return;
            }
        }
        *guard = None;
    }

    match inspect_port() {
        PortState::Matching => {
            update_backend_status(
                app,
                BackendStatus::new("ready", "Backend lokal aktif dan versinya cocok."),
            );
            return;
        }
        PortState::Busy(message) => {
            update_backend_status(app, BackendStatus::new("error", message));
            return;
        }
        PortState::Free => {}
    }

    update_backend_status(app, BackendStatus::new("starting", "Menyiapkan backend lokal soniv…"));

    let Some(script) = backend_script(app) else {
        update_backend_status(
            app,
            BackendStatus::new("error", "Bundel backend lokal tidak ditemukan pada instalasi ini."),
        );
        return;
    };

    let working_dir = script
        .parent()
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."));

    let program = match backend_node(app) {
        Some(path) => path,
        None if cfg!(debug_assertions) => PathBuf::from("node"),
        None => {
            update_backend_status(
                app,
                BackendStatus::new(
                    "error",
                    "Runtime Node mandiri tidak ditemukan. Pasang ulang soniv.",
                ),
            );
            return;
        }
    };

    let log = match open_backend_log_file(app) {
        Ok(file) => file,
        Err(error) => {
            update_backend_status(
                app,
                BackendStatus::new("error", format!("Log backend tidak dapat dibuka: {error}")),
            );
            return;
        }
    };
    if let Ok(mut header) = log.try_clone() {
        let _ = writeln!(header, "\n--- backend start {} ---", timestamp());
    }
    let stdout = match log.try_clone() {
        Ok(file) => Stdio::from(file),
        Err(error) => {
            update_backend_status(
                app,
                BackendStatus::new("error", format!("Log backend tidak dapat dibuka: {error}")),
            );
            return;
        }
    };
    let stderr = Stdio::from(log);

    let mut command = Command::new(&program);
    command
        .arg(&script)
        .current_dir(&working_dir)
        .stdin(Stdio::null())
        .stdout(stdout)
        .stderr(stderr);

    // Folder data dibagikan agar backend dan `backend.log` berada di lokasi
    // yang sama. Path log tidak berubah, jadi perilaku P0 tetap utuh.
    if let Ok(log_path) = backend_log_path(app) {
        if let Some(data_dir) = log_path.parent() {
            let _ = std::fs::create_dir_all(data_dir);
            command.env("SONIV_DATA_DIR", data_dir);
        }
    }

    #[cfg(windows)]
    command.creation_flags(CREATE_NO_WINDOW);

    match command.spawn() {
        Ok(child) => {
            let pid = child.id();
            if let Ok(mut guard) = process_arc.lock() {
                *guard = Some(child);
            }
            spawn_readiness_probe(app.clone(), process_arc.clone(), pid);
            spawn_backend_watchdog(app.clone(), process_arc, pid);
        }
        Err(error) => update_backend_status(
            app,
            BackendStatus::new("error", format!("Backend lokal gagal dimulai: {error}")),
        ),
    }
}

/// Hentikan sidecar lama, tunggu port lepas, lalu nyalakan ulang dan verifikasi
/// /health maksimal ±15 detik sebelum mengembalikan status ke UI.
fn restart_backend_blocking(app: &AppHandle) -> Result<BackendStatus, String> {
    update_backend_status(app, BackendStatus::new("starting", "Memulai ulang backend lokal…"));

    if let Some(state) = app.try_state::<BackendProcess>() {
        terminate_backend(&state);
    }

    let released_at = std::time::Instant::now();
    let mut attempt = 0u32;
    loop {
        match inspect_port() {
            PortState::Free => break,
            PortState::Matching => {}
            PortState::Busy(message) => {
                let status = BackendStatus::new("error", message);
                update_backend_status(app, status.clone());
                return Ok(status);
            }
        }
        if released_at.elapsed() > Duration::from_secs(5) {
            let status = BackendStatus::new(
                "error",
                format!("Port {BACKEND_PORT} belum lepas setelah backend dihentikan."),
            );
            update_backend_status(app, status.clone());
            return Ok(status);
        }
        std::thread::sleep(Duration::from_millis(restart_poll_delay_ms(attempt)));
        attempt = attempt.saturating_add(1);
    }

    spawn_backend(app);

    let deadline = std::time::Instant::now() + Duration::from_secs(15);
    while std::time::Instant::now() < deadline {
        if matches!(inspect_port(), PortState::Matching) {
            let status = BackendStatus::new("ready", "Backend lokal aktif dan versinya cocok.");
            update_backend_status(app, status.clone());
            return Ok(status);
        }
        std::thread::sleep(Duration::from_millis(250));
    }

    let status = BackendStatus::new(
        "error",
        "Backend lokal belum siap setelah 15 detik. Buka log backend untuk detail.",
    );
    update_backend_status(app, status.clone());
    Ok(status)
}

#[tauri::command]
async fn restart_backend(app: AppHandle) -> Result<BackendStatus, String> {
    let state = app.state::<BackendRestart>();
    if state
        .0
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return Err("Backend sedang dimulai ulang. Tunggu sebentar.".to_string());
    }

    let handle = app.clone();
    let result = tauri::async_runtime::spawn_blocking(move || restart_backend_blocking(&handle)).await;

    // Guard harus selalu dilepas, termasuk saat task gagal/panic.
    if let Some(state) = app.try_state::<BackendRestart>() {
        state.0.store(false, Ordering::SeqCst);
    }

    match result {
        Ok(status) => status,
        Err(error) => Err(error.to_string()),
    }
}

fn focus_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(MAIN_WINDOW) {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

/// Host HTTPS yang boleh dibuka dari aplikasi desktop.
const ALLOWED_EXTERNAL_HOSTS: &[&str] = &[
    "github.com",
    "objects.githubusercontent.com",
    "release-assets.githubusercontent.com",
    "dengerin-web.vercel.app",
    "soniv.my.id",
    "www.soniv.my.id",
    "connect.soniv.my.id",
    "soniv-web.vercel.app",
    // Firebase Authentication + Google Sign-In (desktop loopback flow).
    "dengerin-c2b40.firebaseapp.com",
    "dengerin-c2b40.web.app",
    "accounts.google.com",
    "apis.google.com",
    "www.gstatic.com",
    "identitytoolkit.googleapis.com",
    "securetoken.googleapis.com",
    "firestore.googleapis.com",
];

fn is_loopback_or_lan_host(host: &str) -> bool {
    if host == "localhost" || host == "::1" {
        return true;
    }
    host.parse::<Ipv4Addr>()
        .map(|ip| ip.is_loopback() || ip.is_private() || ip.is_link_local())
        .unwrap_or(false)
}

/**
 * Hanya HTTPS dengan host yang dikenal, atau HTTP ke loopback/jaringan lokal.
 * Kredensial di URL (`user:pass@`) dan skema lain selalu ditolak.
 */
fn validate_external_url(raw: &str) -> Result<Url, String> {
    let parsed = Url::parse(raw).map_err(|_| "URL tidak sah".to_string())?;
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("URL tidak boleh memuat kredensial".into());
    }

    let host = parsed
        .host_str()
        .ok_or_else(|| "Host URL tidak ditemukan".to_string())?
        .trim_matches(|character| character == '[' || character == ']')
        .to_ascii_lowercase();

    match parsed.scheme() {
        "https" if ALLOWED_EXTERNAL_HOSTS.contains(&host.as_str()) => Ok(parsed),
        "http" if is_loopback_or_lan_host(&host) => Ok(parsed),
        "https" | "http" => Err("Host URL tidak diizinkan".into()),
        _ => Err("Hanya tautan HTTP(S) yang diizinkan".into()),
    }
}

#[cfg(target_os = "windows")]
fn launch_external_target(target: &str) -> Result<(), String> {
    windows_shell::open(target)
}

#[cfg(not(target_os = "windows"))]
fn launch_external_target(target: &str) -> Result<(), String> {
    let program = if cfg!(target_os = "macos") {
        "open"
    } else {
        "xdg-open"
    };
    Command::new(program)
        .arg(target)
        .spawn()
        .map(|_| ())
        .map_err(|error| error.to_string())
}

/// Buka tautan di browser sistem, bukan di webview pemutar.
///
/// Windows memakai `ShellExecuteW`; `explorer.exe` dan `cmd /C start` sengaja
/// tidak dipakai karena explorer memperlakukan URL loopback sebagai folder dan
/// cmd memotong argumen pada karakter `&`.
#[tauri::command]
fn open_external_url(url: &str) -> Result<(), String> {
    let parsed = validate_external_url(url)?;
    launch_external_target(parsed.as_str())
}

#[tauri::command]
fn get_backend_status(state: State<'_, BackendStatusState>) -> Result<BackendStatus, String> {
    state
        .0
        .lock()
        .map(|guard| guard.clone())
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn open_backend_log(app: AppHandle) -> Result<(), String> {
    let path = backend_log_path(&app)?;
    let target = if path.exists() {
        path
    } else {
        path.parent()
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from("."))
    };

    #[cfg(windows)]
    let spawned = {
        let mut command = Command::new("explorer.exe");
        command.arg(&target);
        command.creation_flags(CREATE_NO_WINDOW);
        command.spawn()
    };

    #[cfg(not(windows))]
    let spawned = if cfg!(target_os = "macos") {
        Command::new("open").arg(&target).spawn()
    } else {
        Command::new("xdg-open").arg(&target).spawn()
    };

    spawned.map(|_| ()).map_err(|error| error.to_string())
}

fn destroy_lyrics_overlay(app: &AppHandle) {
    if let Some(overlay) = app.get_webview_window(LYRICS_OVERLAY) {
        let _ = overlay.destroy();
    }
}

/// Hentikan seluruh bagian soniv: jendela overlay, presence Discord, sidecar
/// Node, lalu proses aplikasi. Dipakai oleh tombol X, menu tray, dan command quit.
fn shutdown_app(app: &AppHandle) {
    destroy_lyrics_overlay(app);
    if let Some(state) = app.try_state::<discord_rpc::DiscordPresenceState>() {
        discord_rpc::clear_presence(state.inner());
    }
    if let Some(state) = app.try_state::<BackendProcess>() {
        terminate_backend(&state);
    }
    app.exit(0);
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    shutdown_app(&app);
}

fn open_lyrics_overlay(app: &AppHandle) -> Result<(), String> {
    let window = WebviewWindowBuilder::new(
        app,
        LYRICS_OVERLAY,
        WebviewUrl::App("lyrics-overlay".into()),
    )
    .title("Lirik soniv")
    .inner_size(520.0, 140.0)
    .min_inner_size(320.0, 90.0)
    .decorations(false)
    .transparent(true)
    .always_on_top(true)
    .skip_taskbar(true)
    .resizable(true)
    .shadow(false)
    .visible(true)
    .focused(false)
    .build()
    .map_err(|error| error.to_string())?;

    let _ = window.show();
    let _ = window.unminimize();

    // Posisi dihitung eksplisit setelah jendela tampil agar WebView2 tidak
    // mengembalikan jendela ke posisi cascade bawaan Windows.
    if let Ok(Some(monitor)) = window.primary_monitor() {
        let scale = monitor.scale_factor();
        let monitor_size = monitor.size();
        let monitor_position = monitor.position();
        let width = (520.0 * scale) as i32;
        let height = (140.0 * scale) as i32;
        let margin = (64.0 * scale) as i32;
        let x = monitor_position.x + (monitor_size.width as i32 - width) / 2;
        let y = monitor_position.y + monitor_size.height as i32 - height - margin;
        let _ = window.set_position(PhysicalPosition::new(x, y));
    } else {
        let _ = window.center();
    }

    let _ = window.set_always_on_top(true);

    let handle = app.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::Destroyed = event {
            let _ = handle.emit_to(MAIN_WINDOW, "lyrics-overlay-closed", ());
        }
    });

    Ok(())
}

/// Tampilkan atau tutup jendela lirik transparan yang selalu di atas.
///
/// Command ini harus async agar pembuatan WebView2 berjalan di luar main
/// thread. Command sinkron dapat deadlock di Windows sehingga jendela tampil
/// sebagai `about:blank` transparan tanpa isi.
#[tauri::command]
async fn toggle_lyrics_overlay(app: AppHandle) -> Result<bool, String> {
    if let Some(window) = app.get_webview_window(LYRICS_OVERLAY) {
        window.close().map_err(|error| error.to_string())?;
        return Ok(false);
    }
    open_lyrics_overlay(&app)?;
    Ok(true)
}

/// Aktifkan klik tembus agar overlay tidak menghalangi game atau aplikasi lain.
#[tauri::command]
fn set_lyrics_overlay_clickthrough(app: AppHandle, ignore: bool) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(LYRICS_OVERLAY) {
        window
            .set_ignore_cursor_events(ignore)
            .map_err(|error| error.to_string())?;
    }
    Ok(())
}

/// Teruskan snapshot lagu dan preferensi tampilan ke jendela overlay.
#[tauri::command]
fn update_lyrics_overlay_state(app: AppHandle, payload: serde_json::Value) -> Result<(), String> {
    if let Some(state) = app.try_state::<LyricsOverlaySnapshot>() {
        if let Ok(mut guard) = state.0.lock() {
            *guard = Some(payload.clone());
        }
    }
    if app.get_webview_window(LYRICS_OVERLAY).is_some() {
        app.emit_to(LYRICS_OVERLAY, "lyrics-overlay-state", payload)
            .map_err(|error| error.to_string())?;
    }
    Ok(())
}

/// Ambil snapshot terakhir saat overlay baru selesai dimuat.
#[tauri::command]
fn get_lyrics_overlay_state(state: State<'_, LyricsOverlaySnapshot>) -> Option<serde_json::Value> {
    state.0.lock().ok().and_then(|guard| guard.clone())
}

/// Buka dialog folder musik. Dijalankan di luar main thread agar WebView2
/// tidak macet saat pengguna menjelajah folder besar.
#[tauri::command]
async fn pick_music_folder(app: AppHandle) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .blocking_pick_folder()
            .map(|folder| folder.to_string())
    })
    .await
    .map_err(|error| error.to_string())
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            focus_main_window(app);
        }))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            open_external_url,
            get_backend_status,
            restart_backend,
            open_backend_log,
            quit_app,
            toggle_lyrics_overlay,
            set_lyrics_overlay_clickthrough,
            update_lyrics_overlay_state,
            get_lyrics_overlay_state,
            pick_music_folder,
            discord_rpc::update_discord_presence,
            discord_rpc::clear_discord_presence,
        ])
        .setup(|app| {
            app.manage(BackendProcess(Arc::new(Mutex::new(None))));
            app.manage(BackendRestart(Arc::new(AtomicBool::new(false))));
            app.manage(LyricsOverlaySnapshot(Mutex::new(None)));
            app.manage(discord_rpc::DiscordPresenceState::default());
            app.manage(BackendStatusState(Arc::new(Mutex::new(BackendStatus::new(
                "starting",
                "Menyiapkan backend lokal soniv…",
            )))));

            let open_item = MenuItem::with_id(app, "open", "Buka soniv", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Keluar", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open_item, &quit_item])?;

            let icon = app
                .default_window_icon()
                .cloned()
                .expect("ikon bawaan soniv harus tersedia");

            let tray = TrayIconBuilder::new()
                .icon(icon)
                .menu(&menu)
                .show_menu_on_left_click(false)
                .tooltip("soniv")
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        focus_main_window(tray.app_handle());
                    }
                })
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "open" => focus_main_window(app),
                    "quit" => shutdown_app(app),
                    _ => {}
                })
                .build(app)?;

            app.manage(tray);

            let shortcuts = [
                (
                    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyP),
                    "play-pause",
                ),
                (
                    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::ArrowRight),
                    "next",
                ),
                (
                    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::ArrowLeft),
                    "previous",
                ),
                (
                    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyL),
                    "toggle-lock",
                ),
            ];
            for (shortcut, action) in shortcuts {
                let action = action.to_string();
                if app
                    .global_shortcut()
                    .on_shortcut(shortcut, move |app, _, event| {
                        if event.state == ShortcutState::Pressed {
                            let _ = app.emit_to(MAIN_WINDOW, "soniv:global-shortcut", action.clone());
                        }
                    })
                    .is_err()
                {
                    // Pintasan bentrok dengan aplikasi lain; abaikan tanpa menghentikan soniv.
                }
            }

            if let Some(window) = app.get_webview_window(MAIN_WINDOW) {
                let handle = app.handle().clone();
                window.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { .. } = event {
                        shutdown_app(&handle);
                    }
                });
            }

            spawn_backend(app.handle());
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("gagal membangun aplikasi soniv")
        .run(|app, event| {
            if let RunEvent::ExitRequested { .. } = event {
                destroy_lyrics_overlay(app);
                if let Some(state) = app.try_state::<BackendProcess>() {
                    terminate_backend(&state);
                }
                if let Some(state) = app.try_state::<discord_rpc::DiscordPresenceState>() {
                    discord_rpc::clear_presence(state.inner());
                }
            }
        });
}

#[cfg(test)]
mod tests {
    use super::{resolve_node_in_dir, restart_poll_delay_ms, validate_external_url};
    use std::path::PathBuf;
    use std::time::{SystemTime, UNIX_EPOCH};

    /// Direktori sementara unik per test tanpa menambah dependensi crate.
    fn temp_dir(label: &str) -> PathBuf {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|duration| duration.as_nanos())
            .unwrap_or_default();
        let dir = std::env::temp_dir().join(format!(
            "soniv-node-resolver-{label}-{}-{nonce}",
            std::process::id()
        ));
        std::fs::create_dir_all(&dir).expect("direktori sementara gagal dibuat");
        dir
    }

    fn touch(dir: &std::path::Path, name: &str) {
        std::fs::write(dir.join(name), b"stub").expect("berkas stub gagal dibuat");
    }

    #[test]
    fn finds_node_exe_from_nsis_installer_layout() {
        let dir = temp_dir("nsis");
        touch(&dir, "node.exe");
        let found = resolve_node_in_dir(&dir).expect("node.exe harus ditemukan");
        assert_eq!(found, dir.join("node.exe"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn finds_target_triple_sidecar_from_portable_layout() {
        let dir = temp_dir("portable");
        touch(&dir, "node-x86_64-pc-windows-msvc.exe");
        let found = resolve_node_in_dir(&dir).expect("sidecar target-triple harus ditemukan");
        assert_eq!(found, dir.join("node-x86_64-pc-windows-msvc.exe"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn finds_bundled_node_inside_binaries_directory() {
        let dir = temp_dir("binaries");
        std::fs::create_dir_all(dir.join("binaries")).expect("subfolder binaries gagal dibuat");
        touch(&dir.join("binaries"), "node.exe");
        let found = resolve_node_in_dir(&dir).expect("node.exe di binaries harus ditemukan");
        assert_eq!(found, dir.join("binaries").join("node.exe"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn returns_none_for_empty_directory() {
        let dir = temp_dir("empty");
        assert!(resolve_node_in_dir(&dir).is_none());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn restart_poll_delay_grows_then_caps() {
        assert_eq!(restart_poll_delay_ms(0), 100);
        assert_eq!(restart_poll_delay_ms(1), 200);
        assert_eq!(restart_poll_delay_ms(2), 400);
        assert_eq!(restart_poll_delay_ms(3), 500);
        assert_eq!(restart_poll_delay_ms(9), 500);
    }

    #[test]
    fn accepts_allowlisted_https_and_local_http() {
        for url in [
            "https://github.com/mhafizhibrahim/dengerin/releases/latest",
            "https://objects.githubusercontent.com/asset",
            "https://release-assets.githubusercontent.com/file",
            "https://dengerin-web.vercel.app/pembaruan",
            "https://soniv.my.id",
            "https://www.soniv.my.id/pembaruan",
            "https://connect.soniv.my.id/connect?code=123456&token=abc",
            "https://soniv-web.vercel.app",
            "https://GitHub.com/mhafizhibrahim/dengerin",
            "http://127.0.0.1:3001/connect?code=123456",
            "http://localhost:3001/connect",
            "http://192.168.1.2:3001/connect?code=123456",
            "https://dengerin-c2b40.firebaseapp.com/__/auth/handler",
            "https://accounts.google.com/o/oauth2/v2/auth",
            "https://apis.google.com/js/api.js",
            "https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js",
            "https://identitytoolkit.googleapis.com/v1/accounts:lookup",
            "https://securetoken.googleapis.com/v1/token",
            "http://127.0.0.1:3001/api/auth/google/authorize?state=abc",
        ] {
            assert!(validate_external_url(url).is_ok(), "harus diterima: {url}");
        }
    }

    #[test]
    fn accepts_long_google_oauth_url_with_many_query_parameters() {
        let url = concat!(
            "https://accounts.google.com/o/oauth2/v2/auth?",
            "client_id=1234567890-abcdefghijklmnopqrstuvwxyz.apps.googleusercontent.com",
            "&redirect_uri=http%3A%2F%2F127.0.0.1%3A3001%2Fapi%2Fauth%2Fgoogle%2Fcomplete",
            "&response_type=code",
            "&scope=openid%20email%20profile%20https%3A%2F%2Fwww.googleapis.com%2Fauth%2Fuserinfo.email",
            "&state=0123456789abcdef0123456789abcdef0123456789abcdef",
            "&nonce=fedcba9876543210fedcba9876543210fedcba9876543210",
            "&prompt=select_account",
            "&access_type=offline",
            "&include_granted_scopes=true",
            "&login_hint=desktop.user%40example.com",
            "&g_csrf_token=long-token-with-dots.and-dashes_and_underscores",
            "&custom_param=value+with+plus%23fragment"
        );
        assert!(url.len() > 500, "URL uji harus panjang: {}", url.len());
        assert!(validate_external_url(url).is_ok());
    }

    #[test]
    fn accepts_loopback_and_lan_connect_urls_with_ampersands() {
        for url in [
            "http://127.0.0.1:3001/connect?code=123456&token=0123456789abcdef0123456789abcdef0123456789abcdef",
            "http://localhost:3001/connect?code=654321&token=abcdef",
            "http://192.168.1.20:3001/connect?code=111111&token=fedcba9876543210fedcba9876543210",
            "http://[::1]:3001/connect?code=222222&token=abcdef0123456789",
        ] {
            assert!(validate_external_url(url).is_ok(), "harus diterima: {url}");
        }
    }

    #[test]
    fn rejects_unknown_hosts_schemes_and_credentials() {
        for url in [
            "https://evil.com/phish",
            "https://github.com.evil.com/github",
            "https://connect.soniv.my.id.evil.com/connect?code=123456&token=abc",
            "javascript:alert(1)",
            "file:///C:/Windows/System32/calc.exe",
            "https://user:pass@github.com/releases",
            "https://github.com@evil.com/releases",
            "http://github.com/mhafizhibrahim/dengerin",
        ] {
            assert!(validate_external_url(url).is_err(), "harus ditolak: {url}");
        }
    }
}
