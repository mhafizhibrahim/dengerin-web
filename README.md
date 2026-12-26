<div align="center">
  <img src="assets/icon/icon.png" alt="soniv app icon" width="96">
  <h1>soniv</h1>
  <p><strong>All your music. One native player.</strong></p>
  <p>A native Windows, Linux and Android music player built in Rust with egui and rodio. No Electron, no hidden browser: a 20.7 MB portable download and about 101 MB of private memory at rest on Windows.</p>
  
  <p>
    <a href="https://github.com/mhafizhibrahim/dengerin-web/releases/latest"><img src="https://img.shields.io/github/v/release/mhafizhibrahim/dengerin-web?style=flat-square&color=ff4e45" alt="Latest release"></a>
    <a href="https://github.com/mhafizhibrahim/dengerin-web/releases"><img src="https://img.shields.io/github/downloads/mhafizhibrahim/dengerin-web/total?style=flat-square&color=ff4e45" alt="Downloads"></a>
    <img src="https://img.shields.io/badge/platform-Windows%20%7C%20Linux%20%7C%20Android-333?style=flat-square" alt="Platforms">
    <a href="LICENSE"><img src="https://img.shields.io/github/license/mhafizhibrahim/dengerin-web?style=flat-square&color=333" alt="License: GPL-3.0"></a>
  </p>

  <p>
    <a href="https://soniv.my.id/">Website</a> ·
    <a href="https://github.com/mhafizhibrahim/dengerin-web/releases/latest">Download</a> ·
    <a href="#features">Features</a> ·
    <a href="#installation">Installation</a> ·
    <a href="#building-from-source">Build from source</a> ·
    <a href="https://github.com/mhafizhibrahim/dengerin-web/discussions">Discussions</a> ·
  </p>

</div>

<p align="center">
  <img src="docs/readme/v3/hero.webp" alt="soniv playing the cure by Olivia Rodrigo with synced lyrics in the Apple Music theme, in front of the Home page, with the mini player floating over both" width="100%">
</p>

## Why soniv

soniv is a standalone music player for Windows, Linux and Android, not a website wrapped in a desktop shell. The whole interface is drawn natively with egui: no Electron runtime, no hidden Chromium process, and no continuous repaint loop when the window is idle.

**Light by the numbers** (v0.1.0, Windows 11, fresh profile at rest after startup):

| Measure | soniv |
| --- | --- |
| Windows portable ZIP | **20.7 MB** (`soniv.exe` is 53.4 MB unpacked) |
| Private memory at rest | **~101 MB** (`PrivateMemorySize64`, 20 seconds after launch) |
| Frames drawn while idle | **0 fps** (no repaint is scheduled when nothing plays or animates) |
| Embedded browser or Electron | **None** |

Measured directly from `release/native/soniv.exe` on Windows 11; private memory is the process's `PrivateMemorySize64` reading, not an estimate.

What makes soniv its own app:
- **Self-hosted services:** the [theme marketplace](https://themes.soniv.my.id) and the [Listen together relay](https://soniv.my.id/jam) run on soniv's own domain. No audio goes through the relay, and community themes you had installed are restored when the app starts.
- **One Discord identity:** Rich Presence is always **Listening to Soniv**, with a single **Download Soniv** button pointing to [soniv.my.id](https://soniv.my.id). There are no app-ID or button settings to configure.
- **Windows and Linux first, Android too:** a self-drawn title bar and Mica or Acrylic on Windows 11, tray support on Wayland, system media controls, native packages for both desktops, and an arm64 APK with a phone layout and background playback.
- **Themes without an editor:** install from the gallery or a theme link, import a JSON file, and pick from the most downloaded community themes in Settings.

## Table of contents

- [Why soniv](#why-soniv)
- [Features](#features)
- [Screenshots](#screenshots)
- [Theme marketplace](#theme-marketplace)
- [Installation](#installation)
- [Usage](#usage)
- [Building from source](#building-from-source)
- [Notes](#notes)
- [License](#license)
- [Acknowledgements](#acknowledgements)

## Features

**Listening**
- **Your music feed:** Listen again, Quick picks, your mixes (My Supermix, Discover Mix and more) and mood filters, refreshed with the refresh button or F5.
- **Explore and search:** new releases, charts, and search across songs, albums, artists and playlists. Paste a link from YouTube Music, YouTube or another music service, such as Spotify, to play that song or open that album.
- **Your library:** liked songs, saved albums and playlists, history and uploads. Upload your own songs from the Uploads tab or by dropping files on the window. Edit your own playlists, with a picture of your own as the cover. Turn on podcasts to see shows and episodes too.
- **Song lists:** drag songs to reorder the queue and your own playlists, or drop them on a playlist in the sidebar to add them. A find box narrows any list to the songs that match.
- **Playback:** queue, song radio, shuffle and Smart shuffle (songs like the one playing mixed in), repeat, autoplay, gapless playback, and crossfade that starts where a song's music ends, with the next track prefetched for instant skips. A-B repeat from a seek bar's right-click menu, a sleep timer, Skip silence at the end of a song, and the screen can stay on while music plays.
- **Sound:** volume normalization, a 10-band equalizer with presets, playback speed that keeps the pitch (or lets it go with the speed, like a record), and transpose.
- **Play on:** this computer's speakers or headphones, or AirPlay and Chromecast speakers on your network.
- **Sound quality:** songs play in Opus at about 256 kbps with YouTube Premium, the best stream YouTube offers, and Opus at about 130 kbps without it. Add audio sources of your own in **Settings › Playback › Sources**, and songs play from them when they have them, lossless included. soniv comes with none.
- **Songs, not music videos:** an official music video plays as its album recording, without the intros and skits, or switch to the video itself in Now playing.
- **Skip non-music parts:** jumps over talking, skits and sponsor breaks in music videos, as marked by SponsorBlock.
- **Recognize song** (experimental): the headphones button in the search box finds the song playing in another app.
- **Explicit songs:** marked with an E. Turn on Hide explicit songs to leave them out of lists, search, the queue and autoplay, and optionally use YouTube's Restricted Mode as well.
- **Downloads:** save any song as a tagged `.m4a` (AAC) or `.opus` file with cover art: YouTube's own audio, not re-encoded, at the best quality your account gets, with its lyrics inside (timed as LRC where the source has them). Or have it converted to MP3, which plays everywhere but sounds a little worse. Albums and playlists can each go in their own folder, and a playlist kept downloaded downloads the songs added to it later too. Saved songs are marked in lists, listed in Library › Downloads and play offline.
- **Comments:** turn on Show comments for a Comments tab in Now playing, with replies and animated GIFs. Signed in, you can comment, reply and like too.

**Lyrics and looks**
- **Karaoke lyrics:** word-by-word lyrics drawn the way the Better Lyrics extension draws them, from every Better Lyrics source, with automatic fallback, romanization, translations and per-song timing offsets.
- **Sing:** turn the singer down and sing along to any song, taking out all the vocals or only the lead. It runs on your computer after a one-time download.
- **Animated background:** the album art drifts and pulses with the music behind everything. Go full-screen, or hide the lyrics to see just the artwork. A visualizer can move along the bottom of Now playing.
- **Dozens of themes:** the app comes with its own soniv and Classic looks, and **Settings › Themes** shows the most popular ones from the community, each a click to install. Many are rebuilt from the [Better Lyrics community themes](https://github.com/better-lyrics/themes), such as Apple Music, Spicy, Spinning Record, reCover and Material 3. Each one restyles the whole app, in light or dark mode, with real frosted glass where the theme has it. Use any bundled or installed font. Find more themes, or share your own, on the [theme marketplace](#theme-marketplace).
- **Your colours:** the accent can follow the theme or your system, or be any colour you pick. A `theme.conf` file can set every colour in the app, for tools like wallust and pywal to write. Zoom makes everything bigger or smaller.

**Together and across services**
- **Listen together:** start a jam, share the code or link, and up to 16 people hear the same song at the same moment. The host decides whether guests can add songs or control playback.
- **Transfer from Spotify:** bring playlists and Liked Songs over to YouTube Music in the background. soniv asks you when it isn't sure about a match and picks up where it left off if interrupted.
- **Last.fm, ListenBrainz and Discord:** scrobbling and Rich Presence.

**Desktop**
- System media controls with a seekable timeline, taskbar thumbnail buttons, close to tray (Wayland too) with a setting for a click on the tray icon to play or pause, opening when you sign in (in a window, minimized or in the tray), song notifications while the window is in the background, a choice of page to open on, a collapsible sidebar and screen-reader-accessible controls.
- **Command palette:** Ctrl+K finds pages, settings, playlists and actions, including ones for the song playing.
- The app draws its own title bar on Windows, so the window is one surface, and on Linux desktops that draw none. On Windows 11, Mica or Acrylic can show behind the window.
- **Your language:** the interface comes in 23 languages, and song titles, shelves and charts can follow your language and country.
- **Touch screens:** swipe to scroll pages and lyrics, and swipe the player bar up to open Now playing.
- **Mini player:** shrink the window to a small strip with the song and controls (Ctrl+M), or try the experimental pill that sits in a corner and opens on hover.
  Turn on Settings › Mini player › Swipe to a corner, then swipe diagonally with two fingers over the mini player to send it to a screen corner. Swipe straight across to stay on the same row, or up and down to stay on the same side.
  On Wayland, turn on Settings › Mini player › Keep on top on Wayland for corner swipes and pinning (it opens through XWayland).
- **System-wide media shortcuts:** play/pause, next, previous, volume and Recognize song work while another app is in front or the window is in the tray. Change them in Settings › Keyboard shortcuts.
- **Network:** your system's proxy or one of your own (HTTP, HTTPS or SOCKS5), and, signed in, a Backup stream for when YouTube stops songs on a VPN, both in Settings › Advanced.
- Automatic updates in the background for both the installed and portable versions, with release notes when an update is ready. Pick the Nightly channel for builds of the newest changes.

## Screenshots

<p align="center">
  <img src="docs/readme/v3/themes-grid.webp" alt="Nine themes in Now playing: soniv, Apple Music, Material 3, Spicy, Spinning Record, reCover, Apple Music Refine, Burn and Expressive, each with synced lyrics" width="100%">
</p>

<p align="center">
  <img src="docs/readme/v3/features.webp" alt="Light mode on the Home page, Listen together, comments, the Up next queue, the song menu with the sleep timer, the 10-band equalizer, the mini player, and the Discord Rich Presence preview" width="100%">
</p>

## Theme marketplace

Community themes live on [themes.soniv.my.id](https://themes.soniv.my.id), where you can find more looks for the app.

- **Browse:** search the gallery, sort by most downloaded, top rated or newest, and open a theme to see its preview and details.
- **Install:** open a theme and press **Install in soniv**. The app asks to confirm, then installs and applies it. You can also paste a link to a theme's page into the app, or pick a file with **Settings › Themes › Import theme file**. **Settings › Themes** also shows the top community themes and a **Browse all themes** button.
- **Remove:** installed themes are listed under **Installed** in **Settings › Themes**; right-click one and choose **Remove**.
- **Make your own:** edit a theme file and import it with **Settings › Themes › Import theme file**.

## Installation

Downloads for every platform are on the [latest release](https://github.com/mhafizhibrahim/dengerin-web/releases/latest). Once installed, soniv keeps itself up to date; you can turn this off, or switch to nightly builds, in **Settings › About › Updates**.

Windows downloads are `soniv-setup-<version>.exe` (installer) and `soniv-portable-<version>.zip` (20.7 MB portable), Linux builds are listed below, and Android gets `soniv-<version>-android-arm64.apk`.

Update checks use GitHub's API, which allows 60 requests an hour without a token, shared by everyone on your IP address. Behind a busy VPN, proxy or shared network, that can run out. If Settings says GitHub is limiting update checks, create a [personal access token](https://github.com/settings/personal-access-tokens/new) (it needs no permissions; public repositories only) and set it as the `YTM_GITHUB_TOKEN` environment variable. soniv sends it only to `api.github.com`.

soniv collects nothing about you; see [Privacy](PRIVACY.md) for every service it talks to and why. Windows releases are currently unsigned; see the [Code signing policy](docs/code-signing-policy.md) for the signing setup prepared for a future trusted signing provider.

<details open>
<summary><b>Windows</b></summary>

Download `soniv-setup-<version>.exe` and run it. Most PCs (Intel or AMD) need this one. The `-arm64` files are only for Windows on ARM PCs, such as Snapdragon laptops, and won't run on any other PC. It installs for the current user without administrator access, and adds a Start menu shortcut and an uninstall entry in Windows Settings.

</details>

<details>
<summary><b>Linux</b></summary>

```sh
curl -fsSL https://raw.githubusercontent.com/mhafizhibrahim/dengerin-web/main/linux/install.sh | sh
```

This installs soniv for your user (no root) in `~/.local/lib/soniv`, with a `soniv` command and an app menu entry. If WebKitGTK, other required libraries or desktop-file-utils (which lets the browser open jam links in the app) are missing, it installs them too (that step asks for your password). You can also download `soniv-<version>-linux-x86_64.tar.gz`, extract it and run `./install.sh`.

On Debian, Ubuntu and their derivatives you can instead download `soniv_<version>_amd64.deb` and open it, or run `sudo apt install ./soniv_<version>_amd64.deb`. It doesn't update itself: when a new version is out, the app says so and links to the new `.deb`, which installs over the old one. To uninstall it, run `sudo apt remove soniv`.

On Arch Linux and its derivatives you can instead download `soniv-<version>-1-x86_64.pkg.tar.zst` and run `sudo pacman -U ./soniv-<version>-1-x86_64.pkg.tar.zst`, which also installs the libraries it needs. It doesn't update itself either: when a new version is out, the app says so and links to the new package, which installs over the old one the same way. To uninstall it, run `sudo pacman -R soniv`.

On Fedora, openSUSE and their derivatives you can instead download `soniv-<version>-1.x86_64.rpm` and run `sudo dnf install ./soniv-<version>-1.x86_64.rpm` (on openSUSE, `sudo zypper install --allow-unsigned-rpm ./soniv-<version>-1.x86_64.rpm`), which also installs the libraries it needs. It doesn't update itself either: when a new version is out, the app says so and links to the new `.rpm`, which installs over the old one the same way (on openSUSE, add `--oldpackage` to go back to an older version, such as the stable release after a nightly). To uninstall it, run `sudo rpm -e soniv`. On Fedora Atomic (Silverblue, Kinoite, Bazzite...), use the installer above instead.

On other x86-64 distributions with glibc 2.35 or newer (Ubuntu 22.04's) you can also download `soniv-<version>-linux-x86_64.AppImage`, make it executable (`chmod +x`) and run it. It uses your system's libraries, so it needs GTK 3, WebKitGTK 4.1, GStreamer's good plugins (`gst-plugins-good` on Arch; without them sign-in freezes at Google's captcha) and the other libraries the installer would put in, and FUSE to start. It updates itself like the installed app: a new version downloads in the background and takes the AppImage file's place when the app closes, or at once with Restart to update. Where it can't replace the file (one that isn't yours, or in a folder you can't write to), it only says a new version is out and links to the new AppImage.

Sign-ins are kept in your keyring (GNOME Keyring or KWallet). To uninstall, run `~/.local/lib/soniv/install.sh --uninstall`.

</details>

<details>
<summary><b>Android</b></summary>

Download `soniv-<version>-android-arm64.apk` (Android 8.0 / API 26 or newer, arm64 phones) and open it on your phone; Android asks to allow installs from your browser. The app checks for newer APKs the same way the desktop app checks for updates, and installs them when you ask. It uses a phone layout with a bottom tab bar and a mini player, and keeps music playing with the screen off through a media notification with play, pause, previous and next controls.

The Android port is experimental. Downloads go to the app's own folder (`Android/data/app.soniv/files/Music`) rather than a folder you pick; lyrics sources that need a verification window don't work; and some songs may need a stream source such as `yt-dlp` with Node.js. The APK is self-signed, so an update from a different signing key has to be installed fresh; enabling or disabling **Settings › About › Updates** and the privacy opt-out works the same as on desktop. See [android/README.md](android/README.md) to build it yourself.

</details>

<details>
<summary><b>Portable</b></summary>

Both platforms have a portable download that keeps its settings in a `data` folder beside the app and updates itself in place.

| Platform | File | How to run |
| --- | --- | --- |
| Windows | `soniv-portable-<version>.zip`, or `-arm64.zip` only on a Windows on ARM PC | Unzip anywhere and run `soniv.exe`. It stays portable while `portable.txt` is beside it. |
| Linux | `soniv-portable-<version>-linux-x86_64.tar.gz` | Extract anywhere and run `./soniv`. Like the AppImage, it needs GTK 3, WebKitGTK 4.1 and GStreamer's good plugins from your system. |

Sign-ins are still kept by the system (Credential Manager on Windows, your keyring on Linux), so on another computer you sign in again. Opening jam links needs the installed app; in the portable one, type the code on the **Listen together** page.

</details>

## Usage

| To… | Do this |
| --- | --- |
| **Sign in** | **Settings › Account › Sign in with Google.** Unlocks your feed, library, likes and history. Browsing and search work without it. If your account has more than one YouTube channel, pick one there too. |
| **Listen together** | Click **Listen together** in the sidebar, start a jam and share the code or link. Songs guests add play next, marked with who added them. The host sets how many each guest can have waiting (5 by default). |
| **Transfer from Spotify** | **Settings › Connections › Transfer from Spotify**, then sign in to Spotify to pick a playlist or Liked Songs, or paste a public playlist link without signing in. Matches soniv isn't sure about come to you for review before it creates a private playlist. |
| **Upload music** | **Library › Uploads › Upload music**, or drop MP3, M4A, FLAC, OGG or WMA files on the window. Title, artist, album and cover come from the file's tags. |
| **Download songs** | Open a song's menu and click **Download**. Files go to `Music\soniv`. Change the folder, the file format, the lyrics saved in the file and per-album or per-playlist folders in **Settings › Downloads**. |
| **Scrobble to Last.fm** | **Settings › Connections**, click **Connect** next to Last.fm, then allow the app in your browser. Songs scrobble after half their length or four minutes. |
| **Send listens to ListenBrainz** | Copy your user token from [listenbrainz.org/settings](https://listenbrainz.org/settings/), then in **Settings › Connections** paste it under ListenBrainz and click **Connect**. For another ListenBrainz-compatible server, also enter its API address under **Server**. Songs count after half their length or four minutes. |
| **Change the theme** | **Settings › Themes**, click a theme card. Mode switches between light and dark, and Accent color sets the highlight colour. |
| **Install a community theme** | Open a theme on [themes.soniv.my.id](https://themes.soniv.my.id) and press **Install in soniv**, or click one of the top themes in **Settings › Themes**. |
| **Shape the sound** | **Settings › Equalizer** has the equalizer, **Settings › Sound** volume normalization and where the music plays, and **Settings › Playback** crossfade, gapless playback and the speed. |
| **Tune the lyrics** | **Settings › Lyrics** sets the source order, translation language and timing offsets. |

## Building from source

You need the [Rust toolchain](https://rustup.rs/).

```sh
git clone https://github.com/mhafizhibrahim/dengerin-web.git
cd dengerin-web
```

<details open>
<summary><b>Windows</b></summary>

Install the MSVC C++ build tools, then:

```powershell
cargo build --release
```

The app is at `target\release\soniv.exe`.

</details>

<details>
<summary><b>Linux</b> (Debian/Ubuntu package names)</summary>

```sh
sudo apt install build-essential pkg-config perl libasound2-dev libgtk-3-dev \
  libwebkit2gtk-4.1-dev libxdo-dev libdbus-1-dev
cargo build --release
```

The app is at `target/release/soniv`.

</details>

Last.fm needs `YTM_LASTFM_API_KEY` and `YTM_LASTFM_API_SECRET` set at build time; without them it's off. Get a key at [last.fm/api](https://www.last.fm/api/account/create).

### Listen together relay

The relay in `server/` is a separate Cloudflare Worker, also in Rust ([workers-rs](https://github.com/cloudflare/workers-rs)). You don't need it to build or run the app, which connects to the hosted relay. To run it locally, start `npx wrangler dev --local` in `server/` and launch the app with `YTM_JAM_SERVER=ws://127.0.0.1:8787`.

## Notes

- The interface and audio playback are native. Google and Spotify sign-in open temporary system webview windows (WebView2 on Windows, WebKitGTK on Linux, Android System WebView on Android).
- Lyrics come from the providers Better Lyrics uses (Better Lyrics, Unison, LRCLib and others), so availability depends on the track. Translations come from the lyrics when included, otherwise from Unison or Google Translate; machine translations and romanization can be rough.
- The first song after launch can take about 5 seconds to start while the app prepares YouTube's player. After that, songs start instantly.
- Premium-only and age-restricted songs play through your signed-in account. With YouTube Premium they play natively; without it, age-restricted songs fall back to `yt-dlp`, which uses Node.js. If Node.js isn't installed, soniv downloads it once (about 35 MB) the first time it's needed.
- No audio goes through the Listen together relay. It only passes along what's playing and where; every listener streams the song from YouTube Music themselves.
- Themes are native translations of CSS themes, so some details differ from the originals. Fonts that can't be redistributed (SF Pro, Spotify's) are replaced with the closest open fonts.
- soniv is an unofficial client. Changes to YouTube Music or third-party services can affect playback, sign-in or lyrics.

## License

soniv is licensed under [GPL-3.0](LICENSE).

## Acknowledgements

- [egui](https://github.com/emilk/egui) for the interface, [rodio](https://github.com/RustAudio/rodio) and Symphonia for audio.
- Browsing, search and your library come straight from YouTube Music's own web API, the one music.youtube.com uses.
- Signed-in stream URLs are decoded with yt-dlp's [EJS](https://github.com/yt-dlp/ejs) solver running in QuickJS.
- Listen together runs on a small relay built with [workers-rs](https://github.com/cloudflare/workers-rs) on Cloudflare Durable Objects.
- The animated background is based on Kawarp from [Better Lyrics](https://github.com/better-lyrics), and the theme presets are adapted from the Better Lyrics theme store, with credit to each theme's creators.
- Recognize song fingerprints audio with code from [SongRec](https://github.com/marin-m/SongRec) (GPL-3.0).
- Fonts: Inter, DM Sans, Google Sans Flex, Figtree and Instrument Sans (SIL OFL 1.1). Icons: Lucide.
