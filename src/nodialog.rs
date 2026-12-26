//! Android stand-in for `rfd`, which has no Android backend: files come from the system's
//! picker (android.rs), and what's saved goes to the phone's Download folder, unasked.
use std::path::{Path, PathBuf};

#[derive(Default)]
pub struct FileDialog {
    name: String,
    /// The kind of file asked for, by its first extension.
    mime: Option<&'static str>,
}

impl FileDialog {
    pub fn new() -> Self {
        Self::default()
    }
    pub fn set_title(self, _: impl Into<String>) -> Self {
        self
    }
    pub fn set_directory(self, _: impl AsRef<Path>) -> Self {
        self
    }
    pub fn set_file_name(mut self, name: impl Into<String>) -> Self {
        self.name = name.into();
        self
    }
    pub fn add_filter(mut self, _: impl Into<String>, extensions: &[impl ToString]) -> Self {
        self.mime = extensions.first().and_then(|e| match e.to_string().as_str() {
            "jpg" | "png" => Some("image/*"),
            "mp3" | "m4a" | "flac" | "ogg" | "wma" => Some("audio/*"),
            // Android knows no type for lyrics, and not every app's for JSON.
            _ => None,
        });
        self
    }
    pub fn pick_file(self) -> Option<PathBuf> {
        crate::android::pick(self.mime.unwrap_or("*/*"), false).pop()
    }
    pub fn pick_files(self) -> Option<Vec<PathBuf>> {
        Some(crate::android::pick(self.mime.unwrap_or("*/*"), true)).filter(|p| !p.is_empty())
    }
    /// Android's folders aren't paths: Settings doesn't offer it there.
    pub fn pick_folder(self) -> Option<PathBuf> {
        None
    }
    pub fn save_file(self) -> Option<PathBuf> {
        crate::android::export_path(&self.name)
    }
}

pub enum MessageLevel {
    Error,
}

pub enum MessageButtons {
    Ok,
}

pub struct MessageDialog;

impl MessageDialog {
    pub fn new() -> Self {
        Self
    }
    pub fn set_level(self, _: MessageLevel) -> Self {
        self
    }
    pub fn set_title(self, _: impl Into<String>) -> Self {
        self
    }
    pub fn set_description(self, _: impl Into<String>) -> Self {
        self
    }
    pub fn set_buttons(self, _: MessageButtons) -> Self {
        self
    }
    pub fn show(self) {}
}
