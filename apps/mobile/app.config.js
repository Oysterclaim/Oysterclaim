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
// Play Store EAS project (hellohellogoodsir / claimly-native). Override via .env if needed.
const playEasProjectId = "2ae1fd34-f0d9-47e6-a94f-64559432a82d";
const easProjectId = process.env.EAS_PROJECT_ID ?? (isFdroidChannel ? "" : playEasProjectId);
const expoOwner = process.env.EXPO_OWNER ?? "hellohellogoodsir";
const expoSlug = process.env.EXPO_SLUG ?? "claimly-native";
const androidAutolinkingExcludeBase = [
  "expo-device",
  "expo-font",
  "expo-keep-awake",
  "expo-dev-client",
  "expo-dev-menu",
  "expo-dev-launcher",
];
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
    slug: expoSlug,
    owner: expoOwner,
    version: "1.0.7",
    // Matches expo.version for reviewer clarity (fdroid builds disable OTA regardless).
    runtimeVersion: "1.0.7",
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
      versionCode: 96,
      playStoreUrl: "https://play.google.com/store/apps/details?id=com.anonymous.claimlynative",
      adaptiveIcon: {
        foregroundImage: ASSET("oyster-adaptive-icon.png"),
        backgroundColor: "#ffffff",
      },
      edgeToEdgeEnabled: true,
      predictiveBackGestureEnabled: false,
      package: androidPackage,
      blockedPermissions: blockedAndroidPermissions,
      intentFilters: [
        {
          action: "VIEW",
          autoVerify: true,
          category: ["BROWSABLE", "DEFAULT"],
          data: [
            {
              scheme: "https",
              host: "oysterclaim.com",
              pathPrefix: "/auth/gmail",
            },
          ],
        },
        {
          action: "VIEW",
          category: ["BROWSABLE", "DEFAULT"],
          data: [
            {
              scheme: "oysterclaim",
              host: "auth",
              pathPrefix: "/gmail",
            },
          ],
        },
      ],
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
      // Only when explicitly installed (local dev). Omit from F-Droid/CI/release — plugin breaks createExpoConfig otherwise.
      ...(process.env.EXPO_USE_DEV_CLIENT === "1" ? ["expo-dev-client"] : []),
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
      // Haymaker (Gmail routes) feature flag.
      haymakerRoutesV1: "1",
      supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? "",
      supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "",
      gmailRedirectUri: process.env.EXPO_PUBLIC_GMAIL_REDIRECT_URI ?? "",
      googleGmailClientId: process.env.EXPO_PUBLIC_GOOGLE_GMAIL_CLIENT_ID ?? "",
      apiUrl: process.env.EXPO_PUBLIC_API_URL ?? process.env.EXPO_PUBLIC_CLAIMLY_API_URL ?? "",
      oysterDonationUrl: process.env.EXPO_PUBLIC_OYSTER_DONATION_URL ?? "https://oysterclaim.com/support",
      // Play-store builds only (set in oysterclaim-private `.env`, not F-Droid).
      posthogApiKey: process.env.EXPO_PUBLIC_POSTHOG_API_KEY ?? "",
      posthogHost: process.env.EXPO_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com",
    },
  },
};
