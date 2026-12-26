//! What the app asks of Android, through its `MainActivity`
//! (android/app/src/main/java/app/soniv), and what comes back from there.

use std::path::PathBuf;
use std::sync::Mutex;
use std::sync::mpsc::Sender;

use jni::JNIEnv;
use jni::objects::{JClass, JString, JValue};

use crate::login::Outcome;

type Done = Box<dyn FnOnce(Outcome) + Send>;

/// Who the sign-in page under way is for, and who the file picker is.
static LOGIN: Mutex<Option<Done>> = Mutex::new(None);
static PICK: Mutex<Option<Sender<String>>> = Mutex::new(None);

fn call(method: &str) {
    souvlaki::android_call(|env, class| env.call_static_method(class, method, "()V", &[]).map(drop));
}

/// Out of sight, as Back at the first page does. The music plays on.
pub fn background() {
    call("background");
}

/// Start again, for settings read at launch.
pub fn restart() {
    call("restart");
}

/// Whether the page is light under the status bar and the gesture bar, for their icons.
pub fn set_light_bars(light: bool) {
    souvlaki::android_call(|env, class| env.call_static_method(class, "setLightBars", "(Z)V", &[JValue::Bool(light.into())]).map(drop));
}

pub fn open_url(url: &str) {
    souvlaki::android_call(|env, class| {
        let url = env.new_string(url)?;
        env.call_static_method(class, "openUrl", "(Ljava/lang/String;)V", &[JValue::Object(&url)]).map(drop)
    });
}

/// Installs the update downloaded to `apk`, over this app.
pub fn install(apk: &std::path::Path) {
    souvlaki::android_call(|env, class| {
        let path = env.new_string(apk.to_string_lossy())?;
        env.call_static_method(class, "installUpdate", "(Ljava/lang/String;)V", &[JValue::Object(&path)]).map(drop)
    });
}

/// Opens a sign-in page at `start`. It's done once it lands on `home` with `cookie` set.
pub fn sign_in(start: &str, home: &str, cookie: &str, done: Done) {
    // One left from before (its page never said how it went) is over.
    let before = LOGIN.lock().unwrap().replace(done);
    if let Some(before) = before {
        before(Outcome::Cancelled);
    }
    souvlaki::android_call(|env, class| {
        let (start, home, cookie) = (env.new_string(start)?, env.new_string(home)?, env.new_string(cookie)?);
        env.call_static_method(
            class,
            "signIn",
            "(Ljava/lang/String;Ljava/lang/String;Ljava/lang/String;)V",
            &[JValue::Object(&start), JValue::Object(&home), JValue::Object(&cookie)],
        )
        .map(drop)
    });
}

/// The system's file picker: copies of what was picked. Waits for it, so never on the
/// app's own thread, which Android's waits for in turn.
pub fn pick(mime: &str, several: bool) -> Vec<PathBuf> {
    let (tx, rx) = std::sync::mpsc::channel();
    *PICK.lock().unwrap() = Some(tx);
    souvlaki::android_call(|env, class| {
        let mime = env.new_string(mime)?;
        env.call_static_method(class, "pick", "(Ljava/lang/String;Z)V", &[JValue::Object(&mime), JValue::Bool(several.into())]).map(drop)
    });
    rx.recv().unwrap_or_default().lines().map(PathBuf::from).collect()
}

/// `name` in the phone's Download folder (Android 11 on: an app can write files of its own
/// there), else in the app's own; numbered when it's taken.
pub fn export_path(name: &str) -> Option<PathBuf> {
    let own = std::env::var_os("YTM_DOWNLOADS").map(PathBuf::from);
    [Some(PathBuf::from("/storage/emulated/0/Download")), own].into_iter().flatten().find_map(|dir| {
        let _ = std::fs::create_dir_all(&dir);
        let path = free_name(&dir, name);
        // Whether it can be written shows only by trying.
        std::fs::File::create_new(&path).ok()?;
        let _ = std::fs::remove_file(&path);
        Some(path)
    })
}

fn free_name(dir: &std::path::Path, name: &str) -> PathBuf {
    let (stem, ext) = name.rsplit_once('.').unwrap_or((name, ""));
    let dot = if ext.is_empty() { "" } else { "." };
    std::iter::once(dir.join(name)).chain((2..).map(|n| dir.join(format!("{stem} ({n}){dot}{ext}")))).find(|p| !p.exists()).expect("some number is free")
}

fn string(env: &mut JNIEnv, s: &JString) -> String {
    env.get_string(s).map(Into::into).unwrap_or_default()
}

#[unsafe(no_mangle)]
pub extern "system" fn Java_app_soniv_MainActivity_onLogin(mut env: JNIEnv, _class: JClass, outcome: i32, cookies: JString) {
    let cookies = string(&mut env, &cookies);
    let done = LOGIN.lock().unwrap().take();
    if let Some(done) = done {
        done(if outcome == 1 { Outcome::Cookie(cookies) } else { Outcome::Cancelled });
    }
}

#[unsafe(no_mangle)]
pub extern "system" fn Java_app_soniv_MainActivity_onPicked(mut env: JNIEnv, _class: JClass, paths: JString) {
    let paths = string(&mut env, &paths);
    if let Some(tx) = PICK.lock().unwrap().take() {
        let _ = tx.send(paths);
    }
}
