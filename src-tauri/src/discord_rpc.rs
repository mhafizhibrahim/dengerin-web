use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use discord_rich_presence::{
    activity::{Activity, ActivityType, Assets, Button, StatusDisplayType, Timestamps},
    DiscordIpc, DiscordIpcClient,
};
use tauri::State;

/// Application ID bawaan soniv. Override lewat `SONIV_DISCORD_CLIENT_ID` bila
/// ingin memakai aplikasi Discord lain saat build.
const DEFAULT_DISCORD_CLIENT_ID: &str = "1577622359832002571";
const DOWNLOAD_URL: &str = "https://soniv.my.id";
const FALLBACK_ARTWORK: &str = "soniv_logo";
const ARTWORK_MAX_LENGTH: usize = 256;
const TEXT_MAX_LENGTH: usize = 128;
const DETAILS_SUFFIX: &str = " | soniv";

fn discord_client_id() -> &'static str {
    option_env!("SONIV_DISCORD_CLIENT_ID")
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or(DEFAULT_DISCORD_CLIENT_ID)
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
    value.trim().chars().take(TEXT_MAX_LENGTH).collect()
}

/// `details` tampil di daftar member saat `status_display_type` = Details.
/// Suffix ` | soniv` selalu dipertahankan; judul dipotong per karakter agar
/// payload tetap <= 128 karakter, termasuk untuk judul dengan emoji.
fn details_with_brand(value: &str) -> String {
    let max_title = TEXT_MAX_LENGTH.saturating_sub(DETAILS_SUFFIX.chars().count());
    let title: String = value.trim().chars().take(max_title).collect();
    format!("{title}{DETAILS_SUFFIX}")
}

/// Discord hanya menerima URL `https://` publik yang pendek sebagai `large_image`.
fn valid_artwork_url(value: Option<String>) -> Option<String> {
    let value = value?;
    let trimmed = value.trim();
    if trimmed.is_empty() || trimmed.len() > ARTWORK_MAX_LENGTH {
        return None;
    }
    let parsed = url::Url::parse(trimmed).ok()?;
    if parsed.scheme() != "https" {
        return None;
    }
    let host = parsed.host_str()?.to_ascii_lowercase();
    if host == "localhost"
        || host.ends_with(".localhost")
        || host == "127.0.0.1"
        || host.starts_with("127.")
        || host == "::1"
        || host == "[::1]"
    {
        return None;
    }
    Some(trimmed.to_string())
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
    album: Option<String>,
    artwork_url: Option<String>,
    is_playing: bool,
    elapsed_sec: u64,
    duration_sec: u64,
) -> Result<(), String> {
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
    let album = album
        .map(|value| discord_text(&value))
        .filter(|value| !value.is_empty());
    let large_image = valid_artwork_url(artwork_url).unwrap_or_else(|| FALLBACK_ARTWORK.to_string());
    let large_text = album.unwrap_or_else(|| "soniv".to_string());
    let assets = Assets::new()
        .large_image(large_image)
        .large_text(large_text)
        .small_image(FALLBACK_ARTWORK)
        .small_text(if is_playing { "soniv" } else { "Dijeda • soniv" });

    let mut activity = Activity::new()
        .name("soniv")
        .activity_type(ActivityType::Listening)
        .status_display_type(StatusDisplayType::Details)
        .details(details_with_brand(&title))
        .assets(assets)
        .buttons(vec![Button::new("Download soniv", DOWNLOAD_URL)]);

    if !artist.is_empty() {
        activity = activity.state(artist);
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

#[cfg(test)]
mod tests {
    use super::{details_with_brand, TEXT_MAX_LENGTH};

    #[test]
    fn details_keep_suffix_and_fit_discord_limit() {
        assert_eq!(details_with_brand("Lagu Pendek"), "Lagu Pendek | soniv");

        let long = details_with_brand(&"a".repeat(400));
        assert_eq!(long.chars().count(), TEXT_MAX_LENGTH);
        assert!(long.ends_with(" | soniv"));

        let unicode = details_with_brand(&"🎵".repeat(400));
        assert!(unicode.chars().count() <= TEXT_MAX_LENGTH);
        assert!(unicode.ends_with(" | soniv"));
    }
}
