// Load .env so EXPO_PUBLIC_* are available when config is evaluated (Node).
require("dotenv").config({ quiet: true });

const androidPackage = process.env.APP_ANDROID_PACKAGE ?? "com.anonymous.claimlynative";
const iosBundleIdentifier = process.env.APP_IOS_BUNDLE_ID ?? "com.anonymous.claimlynative";
const easProjectId = "2ae1fd34-f0d9-47e6-a94f-64559432a82d";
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

module.exports = {
  expo: {
    name: "Oyster",
    slug: "claimly-native",
    owner: "hellohellogoodsir",
    version: "1.0.3",
    runtimeVersion: "1.0.3",
    orientation: "default",
    icon: "./assets/adaptive-icon.png",
    userInterfaceStyle: "light",
    // Disabled: Play pre-launch on Android 16 / 16KB-page devices showed a black screen; New Arch + native
    // modules (e.g. MMKV/Nitro) is a common failure mode until all .so blobs are 16KB-aligned on that stack.
    newArchEnabled: false,
    splash: {
      image: "./assets/adaptive-icon.png",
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
      favicon: "./assets/adaptive-icon.png",
    },
    scheme: "claimly",
    autolinking: {
      android: {
        exclude: [
          "expo-device",
          "expo-file-system",
          "expo-font",
          "expo-keep-awake",
          "expo-linking",
          // JS uses `src/shims/asyncStorage` via Metro; native AsyncStorage was null in release → black screen.
          "@react-native-async-storage/async-storage",
        ],
      },
    },
    plugins: [
      "./plugins/withRemovedAndroidReceivers",
      [
        "expo-build-properties",
        {
          android: {
            minSdkVersion: 29,
            // Match Play target expectations; ensures modern AGP/alignment behavior for release builds.
            compileSdkVersion: 35,
            targetSdkVersion: 35,
          },
        },
      ],
      // Run after Expo's Orientation plugin + build-properties so merger overrides win.
      "./plugins/withAndroidNoPortraitLock",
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
      oysterDonationUrl: process.env.EXPO_PUBLIC_OYSTER_DONATION_URL ?? "https://oysterclaim.com/support",
    },
  },
};
