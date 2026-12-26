//! Android stand-in for `tray.rs`: a phone has no tray, so `Tray::new` always says so and
//! the setting turns itself off. The notification's media controls replace it later.
use crate::appicon::Variant;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Cmd {
    Click,
    Toggle,
    PlayPause,
    Next,
    Prev,
    Recognize,
    Quit,
}

pub fn double_click_time() -> std::time::Duration {
    std::time::Duration::from_millis(500)
}

#[derive(Debug)]
pub struct Unsupported(pub String);

impl std::fmt::Display for Unsupported {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.0)
    }
}

impl std::error::Error for Unsupported {}

pub struct Tray;

impl Tray {
    pub fn new(_: &Variant, _: impl Fn() + Send + Sync + Clone + 'static) -> anyhow::Result<Self> {
        Err(Unsupported("Android has no system tray".into()).into())
    }
    pub fn set_shown(&mut self, _: bool) {}
    pub fn set_now(&mut self, _: Option<(&str, &str)>, _: bool) {}
}

pub fn take() -> Vec<Cmd> {
    Vec::new()
}

pub fn interacting() -> bool {
    false
}

pub fn finish_interaction() {}
