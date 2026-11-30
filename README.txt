SONIV BRAND KIT (Pixel-Faithful Vector & Raster Package)
========================================================

Brand Name   : soniv
Primary Green: #25F16B (RGB 37, 241, 107)
Dark Surface : #0B0B0B (UI Canvas) / #0E0F0E (Desktop App Tile)
Monochrome   : #FFFFFF / #000000

Folder Structure
----------------
01_PRIMARY_LOGO/
  - soniv_full_dark.png          (1024x1024, vertical lockup on #0B0B0B)
  - soniv_full_transparent.png   (1024x1024, vertical lockup, transparent bg)
  - soniv_full.svg               (Scalable vector SVG, transparent bg)

02_APP_ICONS/
  - soniv_icon_dark.png          (1024x1024, emblem on #0B0B0B)
  - soniv_icon_transparent.png   (1024x1024, emblem, transparent bg)
  - soniv_icon.svg               (Scalable vector SVG, transparent bg)

03_DESKTOP_BUILD_ASSETS/
  - soniv_app.ico                (Windows multi-size ICO: 16, 32, 48, 256 px)
  - soniv_app.icns               (macOS ICNS: 16 to 1024 px)
  - sizes_16x16.png              (16x16 transparent emblem)
  - sizes_32x32.png              (32x32 transparent emblem)
  - sizes_48x48.png              (48x48 transparent emblem)
  - sizes_128x128.png            (128x128 transparent emblem)
  - sizes_256x256.png            (256x256 transparent emblem)
  - sizes_512x512.png            (512x512 transparent emblem)

04_MONOCHROME_VARIANT/
  - soniv_icon_black.png         (1024x1024, white disc with black wave & white play)
  - soniv_icon_white.png         (1024x1024, black disc with white wave & black play)
  - soniv_full_black.png         (1400x480, white horizontal lockup for dark backgrounds)
  - soniv_full_white.png         (1400x480, black horizontal lockup for light backgrounds)

Tauri v2 Quick Tip:
  Copy 02_APP_ICONS/soniv_icon_transparent.png or 03_DESKTOP_BUILD_ASSETS/soniv_app.ico
  into your Tauri project, or run: npx tauri icon 02_APP_ICONS/soniv_icon_transparent.png
