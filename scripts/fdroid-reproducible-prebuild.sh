#!/usr/bin/env bash
# Canonical F-Droid prebuild — keep in sync with fdroid/metadata/com.oysterclaim.app.fdroid.yml
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

export EXPO_PUBLIC_BUILD_CHANNEL=fdroid
export HUSKY=0
export OYSTER_POSTINSTALL_MODE=fdroid
export NODE_OPTIONS=--max-old-space-size=4096
export SOURCE_DATE_EPOCH="${SOURCE_DATE_EPOCH:-$(git log -1 --format=%ct HEAD)}"

npm ci

find node_modules/@react-native/gradle-plugin -name 'build.gradle.kts' -exec sed -i 's/jvmToolchain(17)/jvmToolchain(21)/' {} +
sed -i -e 's/VERSION_17/VERSION_21/g' -e 's/jvmToolchain(17)/jvmToolchain(21)/g' \
  node_modules/@react-native/gradle-plugin/react-native-gradle-plugin/src/main/kotlin/com/facebook/react/utils/JdkConfiguratorUtils.kt

GRADLE_PROPS=apps/mobile/android/gradle.properties
sed -i 's/reactNativeArchitectures=.*/reactNativeArchitectures=armeabi-v7a,arm64-v8a/' "$GRADLE_PROPS"
sed -i 's/org.gradle.jvmargs=.*/org.gradle.jvmargs=-Xmx4g -XX:MaxMetaspaceSize=1024m/' "$GRADLE_PROPS"
sed -i 's/org.gradle.parallel=true/org.gradle.parallel=false/' "$GRADLE_PROPS"

BUILD_GRADLE=apps/mobile/android/app/build.gradle
# build.gradle uses single quotes around applicationId (not double).
sed -i "s/applicationId 'com.oysterclaim.app.fdroid'/applicationId 'com.oysterclaim.app'/" "$BUILD_GRADLE"
sed -i 's/applicationId "com.oysterclaim.app.fdroid"/applicationId "com.oysterclaim.app"/' "$BUILD_GRADLE"
if ! grep -qE "applicationId ['\"]com\.oysterclaim\.app['\"]" "$BUILD_GRADLE"; then
  echo "[fdroid-reproducible-prebuild] ERROR: applicationId rewrite failed" >&2
  grep applicationId "$BUILD_GRADLE" >&2 || true
  exit 1
fi

# Jar-patch scratch must not exist before F-Droid scanner (no scanignore for these paths).
rm -rf scripts/android/runtime-jar-patches/.build-* scripts/android/runtime-jar-patches/.tmp-*

echo "[fdroid-reproducible-prebuild] SOURCE_DATE_EPOCH=$SOURCE_DATE_EPOCH"
