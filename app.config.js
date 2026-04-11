// Load .env so EXPO_PUBLIC_* are available when config is evaluated (Node).
require("dotenv").config({ quiet: true });

const buildProfile = process.env.EAS_BUILD_PROFILE ?? "";
const isReleaseLikeProfile = buildProfile === "preview" || buildProfile === "production";
const androidPackage = process.env.APP_ANDROID_PACKAGE ?? "com.anonymous.claimlynative";
const iosBundleIdentifier = process.env.APP_IOS_BUNDLE_ID ?? "com.anonymous.claimlynative";
const easProjectId = "2ae1fd34-f0d9-47e6-a94f-64559432a82d";
const updatesUrl = process.env.EXPO_UPDATES_URL ?? `https://u.expo.dev/${easProjectId}`;
const blockedAndroidPermissions = [
  "android.permission.READ_EXTERNAL_STORAGE",
  "android.permission.WRITE_EXTERNAL_STORAGE",
  "android.permission.SYSTEM_ALERT_WINDOW",
  "android.permission.USE_BIOMETRIC",
  "android.permission.USE_FINGERPRINT",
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
];

module.exports = {
  expo: {
    name: "Oyster",
    slug: "claimly-native",
    owner: "hellohellogoodsir",
    version: "1.0.3",
    runtimeVersion: {
      policy: "appVersion",
    },
    updates: updatesUrl
      ? {
          url: updatesUrl,
          checkAutomatically: isReleaseLikeProfile ? "ON_ERROR_RECOVERY" : "NEVER",
          fallbackToCacheTimeout: 0,
        }
      : undefined,
    orientation: "portrait",
    icon: "./assets/icon.png",
    userInterfaceStyle: "light",
    newArchEnabled: true,
    splash: {
      image: "./assets/splash-icon.png",
      resizeMode: "contain",
      backgroundColor: "#ffffff",
    },
    ios: {
      supportsTablet: true,
      bundleIdentifier: iosBundleIdentifier,
    },
    android: {
      versionCode: 30,
      adaptiveIcon: {
        foregroundImage: "./assets/adaptive-icon.png",
        backgroundColor: "#ffffff",
      },
      edgeToEdgeEnabled: true,
      predictiveBackGestureEnabled: false,
      package: androidPackage,
      blockedPermissions: blockedAndroidPermissions,
    },
    web: {
      favicon: "./assets/favicon.png",
    },
    scheme: "claimly",
    plugins: [
      "expo-notifications",
      [
        "expo-build-properties",
        {
          android: {
            minSdkVersion: 29,
          },
        },
      ],
    ],
    extra: {
      eas: {
        projectId: easProjectId,
      },
      supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? "",
      supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "",
      gmailRedirectUri: process.env.EXPO_PUBLIC_GMAIL_REDIRECT_URI ?? "",
      googleGmailClientId: process.env.EXPO_PUBLIC_GOOGLE_GMAIL_CLIENT_ID ?? "",
      claimlyApiUrl: process.env.EXPO_PUBLIC_CLAIMLY_API_URL ?? "",
      posthogHost: process.env.EXPO_PUBLIC_POSTHOG_HOST ?? "",
      posthogKey: process.env.EXPO_PUBLIC_POSTHOG_KEY ?? "",
    },
  },
};
