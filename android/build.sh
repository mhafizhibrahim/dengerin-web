#!/bin/sh
# Rust library, strip, C++ runtime, APK, install and start (see README.md). Run from anywhere.
# RELEASE=1 for the app as it's meant to be used; NO_INSTALL=1 to stop after the APK.
set -e
cd "$(dirname "$0")/.."
export ANDROID_HOME=${ANDROID_HOME:-/opt/android-sdk}
export ANDROID_NDK_HOME=${ANDROID_NDK_HOME:-$ANDROID_HOME/ndk/27.1.12297006}
NDK=$ANDROID_NDK_HOME/toolchains/llvm/prebuilt/linux-x86_64
LIBS=android/app/src/main/jniLibs
# What the updater compares with the releases (src/update.rs).
export YTM_VERSION=${YTM_VERSION:-$(sed -n 's/^version = "\(.*\)"/\1/p' Cargo.toml | head -1)}
# Debug info off for this crate: its link needs far less memory (and the library is small).
# RELEASE optimizes this crate as dev builds do their dependencies, so none is built twice.
# The release profile's fat LTO needs more memory than many computers have.
APK=debug TASK=assembleDebug
if [ -n "$RELEASE" ]; then
    APK=release TASK=assembleRelease
    set -- --config 'profile.dev.package.soniv.opt-level=2' --config 'profile.dev.package.soniv.codegen-units=16' \
        --config 'profile.dev.package.soniv.debug-assertions=false' --config 'profile.dev.package.soniv.overflow-checks=false'
fi
cargo ndk -t arm64-v8a --platform 26 -o $LIBS build --config 'profile.dev.package.soniv.debug=0' --example soniv_android --features android-lib "$@"
$NDK/bin/llvm-strip --strip-debug $LIBS/arm64-v8a/libsoniv_android.so
cp $NDK/sysroot/usr/lib/aarch64-linux-android/libc++_shared.so $LIBS/arm64-v8a/
(cd android && gradle --no-daemon $TASK)
[ -n "$NO_INSTALL" ] && exit 0
adb install -r android/app/build/outputs/apk/$APK/app-$APK.apk
adb shell am start -n app.soniv/.MainActivity
