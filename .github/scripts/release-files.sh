#!/usr/bin/env bash
# Verifies that every release file is present and non-empty before the release
# workflow publishes. The AppImage, .rpm, Arch package and Android APK may be
# missing (the release goes ahead without one whose build failed), but not empty.
#
#   bash .github/scripts/release-files.sh <version> <dir>
set -euo pipefail

version=${1:?usage: release-files.sh <version> <dir>}
dir=${2:?usage: release-files.sh <version> <dir>}
deb=${version/-nightly./+nightly.}
dotted=${version//-/.}
required=(
  "-setup-$version.exe" "-setup-$version-arm64.exe"
  "-portable-$version.zip" "-portable-$version-arm64.zip"
  "-$version-linux-x86_64.tar.gz" "-portable-$version-linux-x86_64.tar.gz"
  "_${deb}_amd64.deb"
)
optional=(
  "-$version-linux-x86_64.AppImage"
  "-$dotted-1.x86_64.rpm" "-$dotted-1-x86_64.pkg.tar.zst"
  "-$version-android-arm64.apk"
)
failed=0
for file in "${required[@]}" "${optional[@]}"; do
  if [ -s "$dir/soniv$file" ]; then
    :
  elif [ -e "$dir/soniv$file" ]; then
    echo "::error::empty: soniv$file" >&2
    failed=1
  elif [[ " ${optional[*]} " == *" $file "* ]]; then
    echo "::warning::missing, going ahead without it: soniv$file"
  else
    echo "::error::missing: soniv$file" >&2
    failed=1
  fi
done
exit $failed
