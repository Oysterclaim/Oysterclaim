// Autolinking: keep expo-updates on Android for Play; omit native module for fdroid (Phase 2 / FDROID_FOSS_ROADMAP).
// Gradle evaluates this from apps/mobile as the app root; set EXPO_PUBLIC_BUILD_CHANNEL=fdroid for fdroid variants
// (see npm run android:fdroid, EAS `fdroid` profile, CI).
const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, "../../.env"), quiet: true });
require("dotenv").config({ path: path.join(__dirname, ".env"), quiet: true });

const channel = (process.env.EXPO_PUBLIC_BUILD_CHANNEL ?? "play").trim().toLowerCase();
const excludeExpoUpdatesAndroid = channel === "fdroid";

const fdroidExcludedAndroidModules = {
  "expo-updates": {
    platforms: {
      android: null,
    },
  },
  "expo-dev-client": {
    platforms: {
      android: null,
    },
  },
  "expo-dev-menu": {
    platforms: {
      android: null,
    },
  },
  "expo-dev-launcher": {
    platforms: {
      android: null,
    },
  },
};

module.exports = excludeExpoUpdatesAndroid
  ? {
      dependencies: fdroidExcludedAndroidModules,
    }
  : {};
