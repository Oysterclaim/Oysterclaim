// Load .env so EXPO_PUBLIC_* are available when config is evaluated (Node).
const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, "../../.env"), quiet: true });
require("dotenv").config({ path: path.join(__dirname, ".env"), quiet: true });

// Android: Gradle productFlavors `play` | `fdroid` set EXPO_PUBLIC_BUILD_CHANNEL during createBundle* tasks (see android/app/build.gradle).
// EAS profiles set the same in eas.json `env`. Default `play` keeps Play Store / existing installs aligned.
const rawBuildChannel = (process.env.EXPO_PUBLIC_BUILD_CHANNEL ?? "play").trim().toLowerCase();
const isFdroidChannel = rawBuildChannel === "fdroid";

const androidPackage =
  process.env.APP_ANDROID_PACKAGE ??
  (isFdroidChannel ? "com.oysterclaim.app.fdroid" : "com.anonymous.claimlynative");
const iosBundleIdentifier =
  process.env.APP_IOS_BUNDLE_ID ?? "com.anonymous.oysterclaim";
const easProjectId = process.env.EAS_PROJECT_ID ?? "";
const pkgJson = require("./package.json");
const androidAutolinkingExcludeBase = pkgJson.expo?.autolinking?.android?.exclude ?? [];
const androidAutolinkingExclude = isFdroidChannel
  ? [...androidAutolinkingExcludeBase, "expo-updates"]
  : [...androidAutolinkingExcludeBase];
const blockedAndroidPermissions = [
  "android.permission.READ_EXTERNAL_STORAGE",
  "android.permission.WRITE_EXTERNAL_STORAGE",
  "android.permission.POST_NOTIFICATIONS",
  "android.permission.RECEIVE_BOOT_COMPLETED",
  "android.permission.SYSTEM_ALERT_WINDOW",
  "android.permission.USE_BIOMETRIC",
  "android.permission.USE_FINGERPRINT",
  "android.permission.WAKE_LOCK",
  "android.permission.READ_APP_BADGE",
  "com.sec.android.provider.badge.permission.READ",
  "com.sec.android.provider.badge.permission.WRITE",
  "com.htc.launcher.permission.READ_SETTINGS",
  "com.htc.launcher.permission.UPDATE_SHORTCUT",
  "com.sonyericsson.home.permission.BROADCAST_BADGE",
  "com.sonymobile.home.permission.PROVIDER_INSERT_BADGE",
  "com.anddoes.launcher.permission.UPDATE_COUNT",
  "com.majeur.launcher.permission.UPDATE_BADGE",
  "com.huawei.android.launcher.permission.CHANGE_BADGE",
  "com.huawei.android.launcher.permission.READ_SETTINGS",
  "com.huawei.android.launcher.permission.WRITE_SETTINGS",
  "com.oppo.launcher.permission.READ_SETTINGS",
  "com.oppo.launcher.permission.WRITE_SETTINGS",
  "me.everything.badger.permission.BADGE_COUNT_READ",
  "me.everything.badger.permission.BADGE_COUNT_WRITE",
  "com.google.android.c2dm.permission.RECEIVE",
];

// Monorepo: shared PNGs live under repo root `assets/` (this file is `apps/mobile/`).
// `./assets/...` would point at missing `apps/mobile/assets/` on EAS → corrupted launcher / splash.
const ASSET = (name) => `../../assets/${name}`;

module.exports = {
  expo: {
    name: "Oyster",
    slug: "oysterclaim",
    owner: process.env.EXPO_OWNER ?? "oysterclaim",
    version: "1.0.4",
    // Play: keep runtime stable for EAS Update. F-Droid: same string is harmless (updates disabled).
    runtimeVersion: "1.0.3",
    orientation: "default",
    // Use dedicated app icons to avoid launcher caching stale/corrupt assets.
    icon: ASSET("oyster-app-icon.png"),
    userInterfaceStyle: "light",
    newArchEnabled: true,
    splash: {
      image: ASSET("oyster-app-icon.png"),
      resizeMode: "contain",
      backgroundColor: "#ffffff",
    },
    ios: {
      supportsTablet: true,
      bundleIdentifier: iosBundleIdentifier,
    },
    android: {
      versionCode: 32,
      adaptiveIcon: {
        foregroundImage: ASSET("oyster-adaptive-icon.png"),
        backgroundColor: "#ffffff",
      },
      edgeToEdgeEnabled: true,
      predictiveBackGestureEnabled: false,
      package: androidPackage,
      blockedPermissions: blockedAndroidPermissions,
    },
    web: {
      favicon: ASSET("oyster-favicon.png"),
    },
    scheme: "oysterclaim",
    autolinking: {
      android: {
        exclude: androidAutolinkingExclude,
      },
    },
    ...(isFdroidChannel
      ? {
          updates: {
            enabled: false,
          },
        }
      : {}),
    plugins: [
      "../../plugins/withRemovedAndroidReceivers",
      "../../plugins/withNetworkSecurityConfig",
      [
        "expo-build-properties",
        {
          android: {
            minSdkVersion: 29,
          },
        },
      ],
      // Run after Expo's Orientation plugin + build-properties so merger overrides win.
      "../../plugins/withAndroidNoPortraitLock",
    ],
    extra: {
      buildChannel: rawBuildChannel,
      eas: isFdroidChannel ? {} : { projectId: easProjectId },
      supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? "",
      supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "",
      gmailRedirectUri: process.env.EXPO_PUBLIC_GMAIL_REDIRECT_URI ?? "",
      googleGmailClientId: process.env.EXPO_PUBLIC_GOOGLE_GMAIL_CLIENT_ID ?? "",
      apiUrl: process.env.EXPO_PUBLIC_API_URL ?? process.env.EXPO_PUBLIC_CLAIMLY_API_URL ?? "",
      oysterDonationUrl: process.env.EXPO_PUBLIC_OYSTER_DONATION_URL ?? "https://oysterclaim.com/support",
    },
  },
};
