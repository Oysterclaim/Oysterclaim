#!/usr/bin/env bash
# Build the same unsigned fdroid APK F-Droid's recipe produces (Linux + JDK 21 recommended).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

./scripts/fdroid-reproducible-prebuild.sh

cd apps/mobile/android
chmod +x gradlew
./gradlew :app:assembleFdroidRelease \
  -PclaimlyUnsignedRelease=true \
  -PreactNativeArchitectures=armeabi-v7a,arm64-v8a \
  -Porg.gradle.jvmargs="-Xmx4g -XX:MaxMetaspaceSize=1024m -Dfile.encoding=UTF-8" \
  -Porg.gradle.caching=false \
  -Porg.gradle.parallel=false \
  --no-daemon

APK=app/build/outputs/apk/fdroid/release/app-fdroid-release-unsigned.apk
echo ""
echo "Unsigned fdroid APK:"
echo "  $ROOT/apps/mobile/android/$APK"
if command -v sha256sum >/dev/null 2>&1; then
  sha256sum "$APK"
elif command -v shasum >/dev/null 2>&1; then
  shasum -a 256 "$APK"
fi
