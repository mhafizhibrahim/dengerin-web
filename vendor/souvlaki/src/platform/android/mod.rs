//! soniv: Android media controls. The notification, lock screen controls and headset
//! buttons are the app's `PlaybackService` (android/app/src/main/java/app/soniv). This
//! tells it what plays, through `MainActivity.updateMedia`, and takes back what's pressed:
//! the activity's native `onMediaCommand` ends up in [`dispatch`].

use std::sync::Mutex;
use std::time::{Duration, Instant};

use jni::objects::{JClass, JObject, JValue};
use jni::{JNIEnv, JavaVM};

use crate::{MediaControlEvent, MediaMetadata, MediaPlayback, MediaPosition, PlatformConfig};

/// A platform-specific error.
#[derive(Debug)]
pub struct Error;

impl std::fmt::Display for Error {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> Result<(), std::fmt::Error> {
        write!(f, "Error")
    }
}

impl std::error::Error for Error {}

type Handler = Box<dyn Fn(MediaControlEvent) + Send>;

static HANDLER: Mutex<Option<Handler>> = Mutex::new(None);

/// A media button's press, from the activity: `command` is one of `Commands` in the Java.
pub fn dispatch(command: i32, argument: i64) {
    let event = match command {
        1 => MediaControlEvent::Play,
        2 => MediaControlEvent::Pause,
        3 => MediaControlEvent::Toggle,
        4 => MediaControlEvent::Next,
        5 => MediaControlEvent::Previous,
        6 => MediaControlEvent::Stop,
        7 => MediaControlEvent::SetPosition(MediaPosition(Duration::from_millis(argument.max(0) as u64))),
        _ => return,
    };
    if let Some(handler) = HANDLER.lock().unwrap().as_ref() {
        handler(event);
    }
}

/// What the notification shows.
#[derive(Clone, Default, PartialEq)]
struct Shown {
    title: String,
    artist: String,
    album: String,
    art: String,
    duration_ms: i64,
    playing: bool,
}

/// A handle to OS media controls.
pub struct MediaControls {
    shown: Shown,
    /// Nothing is playing (or paused): no notification.
    stopped: bool,
    position_ms: i64,
    /// What the service was last told, when, and the position then.
    pushed: Option<(Shown, Instant, i64)>,
}

impl MediaControls {
    /// Create media controls with the specified config.
    pub fn new(_config: PlatformConfig) -> Result<Self, Error> {
        Ok(Self { shown: Shown::default(), stopped: true, position_ms: 0, pushed: None })
    }

    /// Attach the media control events to a handler.
    pub fn attach<F>(&mut self, event_handler: F) -> Result<(), Error>
    where
        F: Fn(MediaControlEvent) + Send + 'static,
    {
        *HANDLER.lock().unwrap() = Some(Box::new(event_handler));
        Ok(())
    }

    /// Detach the event handler.
    pub fn detach(&mut self) -> Result<(), Error> {
        *HANDLER.lock().unwrap() = None;
        Ok(())
    }

    /// Set the current playback status.
    pub fn set_playback(&mut self, playback: MediaPlayback) -> Result<(), Error> {
        let progress = match playback {
            MediaPlayback::Stopped => {
                self.stopped = true;
                None
            }
            MediaPlayback::Paused { progress } => {
                (self.stopped, self.shown.playing) = (false, false);
                progress
            }
            MediaPlayback::Playing { progress } => {
                (self.stopped, self.shown.playing) = (false, true);
                progress
            }
        };
        if let Some(MediaPosition(p)) = progress {
            self.position_ms = p.as_millis() as i64;
        }
        self.push();
        Ok(())
    }

    /// Set the metadata of the currently playing media item.
    pub fn set_metadata(&mut self, metadata: MediaMetadata) -> Result<(), Error> {
        let own = |s: Option<&str>| s.unwrap_or_default().to_owned();
        self.shown.title = own(metadata.title);
        self.shown.artist = own(metadata.artist);
        self.shown.album = own(metadata.album);
        self.shown.art = own(metadata.cover_url);
        self.shown.duration_ms = metadata.duration.map_or(0, |d| d.as_millis() as i64);
        self.push();
        Ok(())
    }

    /// Tells the service, when something it shows changed (or the position jumped: a seek):
    /// the app calls this every second or so, and the system moves the position on by itself.
    fn push(&mut self) {
        if self.stopped || self.shown.title.is_empty() {
            if self.pushed.take().is_some() {
                call(|env, class| env.call_static_method(class, "stopMedia", "()V", &[]).map(drop));
            }
            return;
        }
        if let Some((last, at, position)) = &self.pushed {
            let expected = position + if last.playing { at.elapsed().as_millis() as i64 } else { 0 };
            if *last == self.shown && (self.position_ms - expected).abs() < 1500 {
                return;
            }
        }
        let (s, position) = (self.shown.clone(), self.position_ms);
        call(|env, class| {
            let (title, artist, album, art) =
                (env.new_string(&s.title)?, env.new_string(&s.artist)?, env.new_string(&s.album)?, env.new_string(&s.art)?);
            env.call_static_method(
                class,
                "updateMedia",
                "(Ljava/lang/String;Ljava/lang/String;Ljava/lang/String;Ljava/lang/String;ZJJ)V",
                &[
                    JValue::Object(&title),
                    JValue::Object(&artist),
                    JValue::Object(&album),
                    JValue::Object(&art),
                    JValue::Bool(s.playing as u8),
                    JValue::Long(position),
                    JValue::Long(s.duration_ms),
                ],
            )
            .map(drop)
        });
        self.pushed = Some((s, Instant::now(), position));
    }
}

/// Runs `f` with the app's `MainActivity` class, on this thread, attached to the VM for it.
/// The class is looked up through the Application's class loader (what `ndk_context` holds
/// is the Application, and a thread of ours finds only the system's classes). A Java
/// exception is cleared rather than left to abort the app.
pub fn call(f: impl FnOnce(&mut JNIEnv, &JClass) -> jni::errors::Result<()>) {
    let context = ndk_context::android_context();
    // SAFETY: the VM and the Application are the ones android-activity set up, valid for the process.
    let Ok(vm) = (unsafe { JavaVM::from_raw(context.vm().cast()) }) else { return };
    let Ok(mut env) = vm.attach_current_thread() else { return };
    let application = unsafe { JObject::from_raw(context.context().cast()) };
    let run = |env: &mut JNIEnv| -> jni::errors::Result<()> {
        let loader = env.call_method(&application, "getClassLoader", "()Ljava/lang/ClassLoader;", &[])?.l()?;
        let name = env.new_string("app.soniv.MainActivity")?;
        let class = env.call_method(&loader, "loadClass", "(Ljava/lang/String;)Ljava/lang/Class;", &[JValue::Object(&name)])?.l()?;
        f(env, &JClass::from(class))
    };
    if let Err(e) = run(&mut env) {
        eprintln!("souvlaki: calling MainActivity: {e}");
        let _ = env.exception_clear();
    }
}
