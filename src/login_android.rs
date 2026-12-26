//! Android's `login.rs`: the sign-in page is a WebView in an activity of its own
//! (LoginActivity.java), not a window in a child process.
use std::path::PathBuf;

#[derive(Clone, Copy)]
pub enum Site {
    Google,
    Spotify,
}

pub enum Outcome {
    /// Google: the `Cookie` header value for youtube.com. Spotify: the `sp_dc` cookie's value.
    Cookie(String),
    Cancelled,
    Failed(String),
}

pub const FLAG: &str = "--login";
pub const SPOTIFY_FLAG: &str = "--login-spotify";

/// Show the sign-in page; `done` is called exactly once.
pub fn spawn(site: Site, _: PathBuf, done: impl FnOnce(Outcome) + Send + 'static) {
    // Where it starts, where it lands signed in, and the cookie only a signed-in session has:
    // as in `login.rs`.
    match site {
        Site::Google => crate::android::sign_in(
            "https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fmusic.youtube.com%2F",
            "https://music.youtube.com/",
            "SAPISID",
            Box::new(done),
        ),
        Site::Spotify => crate::android::sign_in(
            "https://accounts.spotify.com/en/login?continue=https%3A%2F%2Fopen.spotify.com%2F",
            "https://open.spotify.com/",
            "sp_dc",
            Box::new(move |outcome| {
                done(match outcome {
                    Outcome::Cookie(all) => match all.split("; ").find_map(|c| c.strip_prefix("sp_dc=")) {
                        Some(c) => Outcome::Cookie(c.to_owned()),
                        None => Outcome::Failed("no session cookie".into()),
                    },
                    other => other,
                })
            }),
        ),
    }
}

pub fn child_main(_: Site, _: PathBuf) {}

/// The page's cookies go as it closes (LoginActivity.java); only an older profile folder is left.
pub fn forget(profile_dir: &std::path::Path) {
    if let Err(e) = std::fs::remove_dir_all(profile_dir)
        && e.kind() != std::io::ErrorKind::NotFound
    {
        log::warn!("couldn't delete the sign-in window's profile {}: {e}", profile_dir.display());
    }
}
