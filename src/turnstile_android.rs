//! Android stand-in for `turnstile.rs` (a webview in a child process, as for sign-in).
//! Lyrics sources that need the challenge are skipped.
use std::path::PathBuf;

pub const FLAG: &str = "--turnstile";

pub fn obtain(_: PathBuf) -> anyhow::Result<String> {
    anyhow::bail!("the lyrics verification window isn't available on Android yet")
}

pub fn child_main(_: PathBuf) {}
