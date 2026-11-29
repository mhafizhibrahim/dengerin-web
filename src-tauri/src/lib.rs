use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, RunEvent, State, WindowEvent};

const MAIN_WINDOW: &str = "main";
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

struct BackendProcess(Arc<Mutex<Option<Child>>>);

fn backend_script(app: &AppHandle) -> Option<PathBuf> {
    if let Ok(root) = app.path().resource_dir() {
        for relative in ["backend/standalone.mjs", "resources/backend/standalone.mjs"] {
            let candidate = root.join(relative);
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }

    for candidate in [
        PathBuf::from("src-tauri/resources/backend/standalone.mjs"),
        PathBuf::from("resources/backend/standalone.mjs"),
    ] {
        if candidate.is_file() {
            return Some(candidate);
        }
    }
    None
}

fn terminate_backend(state: &BackendProcess) {
    let Ok(mut guard) = state.0.lock() else {
        return;
    };
    if let Some(child) = guard.as_mut() {
        let _ = child.kill();
        let _ = child.wait();
    }
    *guard = None;
}

fn spawn_backend(app: &AppHandle, state: &State<'_, BackendProcess>) {
    {
        let Ok(mut guard) = state.0.lock() else {
            return;
        };
        if let Some(child) = guard.as_mut() {
            if child.try_wait().ok().flatten().is_none() {
                return;
            }
        }
        *guard = None;
    }

    let Some(script) = backend_script(app) else {
        eprintln!("[dengerin] backend lokal tidak ditemukan");
        return;
    };

    let working_dir = script
        .parent()
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."));

    let mut command = Command::new("node");
    command
        .arg(&script)
        .current_dir(&working_dir)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());

    #[cfg(windows)]
    command.creation_flags(CREATE_NO_WINDOW);

    match command.spawn() {
        Ok(child) => {
            if let Ok(mut guard) = state.0.lock() {
                *guard = Some(child);
            }
        }
        Err(error) => eprintln!("[dengerin] backend lokal gagal dimulai: {error}"),
    }
}

fn focus_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(MAIN_WINDOW) {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            app.manage(BackendProcess(Arc::new(Mutex::new(None))));

            let open_item = MenuItem::with_id(app, "open", "Buka Dengerin", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Keluar", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open_item, &quit_item])?;

            let icon = app
                .default_window_icon()
                .cloned()
                .expect("ikon bawaan Dengerin harus tersedia");

            let tray = TrayIconBuilder::new()
                .icon(icon)
                .menu(&menu)
                .show_menu_on_left_click(false)
                .tooltip("Dengerin")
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
                    "quit" => {
                        if let Some(state) = app.try_state::<BackendProcess>() {
                            terminate_backend(&state);
                        }
                        app.exit(0);
                    }
                    _ => {}
                })
                .build(app)?;

            app.manage(tray);

            if let Some(window) = app.get_webview_window(MAIN_WINDOW) {
                let hidden = window.clone();
                window.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        let _ = hidden.hide();
                    }
                });
            }

            let backend = app.state::<BackendProcess>();
            spawn_backend(app.handle(), &backend);
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("gagal membangun aplikasi Dengerin")
        .run(|app, event| {
            if let RunEvent::ExitRequested { .. } = event {
                if let Some(state) = app.try_state::<BackendProcess>() {
                    terminate_backend(&state);
                }
            }
        });
}
