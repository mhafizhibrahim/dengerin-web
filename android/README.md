# Android build (experimental)

The app is the same Rust crate, built as a `cdylib` (the `soniv_android` example, behind the
`android-lib` feature) and loaded by a GameActivity (`app/`). Desktop-only parts are
replaced on Android by `src/*_android.rs` and `src/nodialog.rs`.

Needs: the Android SDK (platform 35, build-tools), NDK 27, JDK 17+, Gradle, libclang,
`rustup target add aarch64-linux-android`, `cargo install cargo-ndk`.

```sh
export ANDROID_HOME=/opt/android-sdk
export ANDROID_NDK_HOME=$ANDROID_HOME/ndk/27.1.12297006

# 1. The Rust library (--platform 26: AAudio, for sound).
cargo ndk -t arm64-v8a --platform 26 -o android/app/src/main/jniLibs \
    build --example soniv_android --features android-lib       # add --release for a release build

# 2. Strip it (a debug build is ~800 MB otherwise) and add the C++ runtime it links.
NDK=$ANDROID_NDK_HOME/toolchains/llvm/prebuilt/linux-x86_64
$NDK/bin/llvm-strip --strip-debug android/app/src/main/jniLibs/arm64-v8a/libsoniv_android.so
cp $NDK/sysroot/usr/lib/aarch64-linux-android/libc++_shared.so android/app/src/main/jniLibs/arm64-v8a/

# 3. The APK, and install.
(cd android && gradle assembleDebug)
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb shell am start -n app.soniv/.MainActivity
```

`androidx.games:games-activity` must match what `android-activity` expects (4.4.0 for
0.6.x), or the app dies at start with `method to register "onTouchEventNative" not in the
given class`.

`build.sh` does all of it; `RELEASE=1 sh android/build.sh` makes the optimized app, which is
far smoother than a debug one. Locally both are signed with the debug key, so either installs
over the other and keeps its data. Release builds use `YTM_VERSION` and `YTM_VERSION_CODE` for
the app's version and the updater's comparison; CI supplies a stable self-signed key through
`YTM_KEYSTORE`, `YTM_KEYSTORE_PASSWORD`, `YTM_KEY_ALIAS` and `YTM_KEY_PASSWORD` so in-app
updates install over previous releases.

## How it fits together

- `src/android.rs` is what Rust asks of `MainActivity`: the sign-in page, the file picker,
  links, going to the background. Desktop-only parts have stand-ins: `login_android.rs`,
  `nodialog.rs`, `tray_android.rs` and `turnstile_android.rs`.
- `PlaybackService` is the media notification, audio focus, and what keeps music going with
  the screen off. In the background the window counts as minimized (see the soniv notes in
  `vendor/winit/src/platform_impl/android/mod.rs`), so the app's logic goes on undrawn.
- `src/ui/mobile.rs` is the phone's tab bar, mini player and now playing controls, shown in
  any window narrower than 600 points.

## Not working yet

- Choosing the downloads folder: they go to `Android/data/app.soniv/files/Music`.
- Lyrics sources that need the verification window.
- Playback may need a stream source other than `yt-dlp` and Node (`ytdlp.rs`, `node.rs`).
