plugins {
    id("com.android.application")
}

android {
    namespace = "app.soniv"
    compileSdk = 35

    defaultConfig {
        applicationId = "app.soniv"
        minSdk = 26
        targetSdk = 35
        // Set by CI from the release tag; the local defaults match Cargo.toml's version.
        // Raise versionCode with every release, or Android refuses the APK as an update.
        versionCode = (System.getenv("YTM_VERSION_CODE") ?: "1").toInt()
        // The release is tagged v<this>, with soniv-<this>-android-arm64.apk: the app's updater
        // compares YTM_VERSION with the tag (src/update.rs).
        versionName = System.getenv("YTM_VERSION") ?: "0.1.2"
        ndk { abiFilters += "arm64-v8a" }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            // A stable signing key keeps self-updates possible; CI supplies it as a secret.
            // Without one, fall back to the debug key for local/test builds.
            val store = System.getenv("YTM_KEYSTORE")
            if (store != null && file(store).isFile) {
                signingConfig = signingConfigs.create("release") {
                    storeFile = file(store)
                    storePassword = System.getenv("YTM_KEYSTORE_PASSWORD")
                    keyAlias = System.getenv("YTM_KEY_ALIAS")
                    keyPassword = System.getenv("YTM_KEY_PASSWORD")
                }
            } else {
                signingConfig = signingConfigs.getByName("debug")
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    // The Activity android-activity's "game-activity" feature expects (4.4.0, per android-activity 0.6).
    implementation("androidx.games:games-activity:4.4.0")
    // GameActivity extends AppCompatActivity but its AAR does not bring these in.
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.core:core:1.13.1")
}
