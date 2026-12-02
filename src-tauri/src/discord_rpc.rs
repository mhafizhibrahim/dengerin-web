use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use discord_rich_presence::{
    activity::{Activity, Assets, Timestamps},
    DiscordIpc, DiscordIpcClient,
};
use tauri::State;

/// Isi lewat `SONIV_DISCORD_CLIENT_ID` saat build untuk mengaktifkan presence.
/// Bila kosong, seluruh command tetap aman dan hanya menjadi no-op.
fn discord_client_id() -> &'static str {
    match option_env!("SONIV_DISCORD_CLIENT_ID") {
        Some(value) => value,
        None => "",
    }
}

pub struct DiscordPresenceState(Mutex<Option<DiscordIpcClient>>);

impl Default for DiscordPresenceState {
    fn default() -> Self {
        Self(Mutex::new(None))
    }
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|value| value.as_millis() as i64)
        .unwrap_or(0)
}

fn discord_text(value: &str) -> String {
    value.trim().chars().take(128).collect()
}

fn close_client(client: &mut DiscordIpcClient) {
    let _ = client.close();
}

/// Tutup IPC dengan bersih. Aman dipanggil walau Discord tidak pernah terhubung.
pub fn clear_presence(state: &DiscordPresenceState) {
    let Ok(mut guard) = state.0.lock() else {
        return;
    };
    if let Some(mut client) = guard.take() {
        close_client(&mut client);
    }
}

/// Perbarui presence tanpa pernah menggagalkan pemutaran saat Discord tertutup.
#[tauri::command]
pub fn update_discord_presence(
    state: State<'_, DiscordPresenceState>,
    title: String,
    artist: String,
    is_playing: bool,
    elapsed_sec: u64,
    duration_sec: u64,
) -> Result<(), String> {
    if discord_client_id().is_empty() {
        return Ok(());
    }

    let title = discord_text(&title);
    if title.is_empty() {
        clear_presence(state.inner());
        return Ok(());
    }

    let Ok(mut guard) = state.inner().0.lock() else {
        return Ok(());
    };

    if guard.is_none() {
        let mut client = DiscordIpcClient::new(discord_client_id());
        if client.connect().is_err() {
            return Ok(());
        }
        *guard = Some(client);
    }

    let artist = discord_text(&artist);
    let mut activity = Activity::new()
        .details(title)
        .assets(Assets::new().large_text("soniv"));
    if !artist.is_empty() {
        activity = activity.state(format!("oleh {artist}"));
    }

    if is_playing {
        let start = now_ms().saturating_sub(elapsed_sec.min(86_400).saturating_mul(1000) as i64);
        let mut timestamps = Timestamps::new().start(start);
        if duration_sec > 0 {
            let end = start.saturating_add(duration_sec.min(86_400).saturating_mul(1000) as i64);
            timestamps = timestamps.end(end);
        }
        activity = activity.timestamps(timestamps);
    }

    let Some(client) = guard.as_mut() else {
        return Ok(());
    };
    if client.set_activity(activity).is_err() {
        close_client(client);
        *guard = None;
    }
    Ok(())
}

/// Hapus activity dan tutup koneksi IPC.
#[tauri::command]
pub fn clear_discord_presence(state: State<'_, DiscordPresenceState>) -> Result<(), String> {
    clear_presence(state.inner());
    Ok(())
}
