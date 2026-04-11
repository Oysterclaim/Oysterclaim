// Load .env so EXPO_PUBLIC_* are available when config is evaluated (Node).
require("dotenv").config({ quiet: true });

const buildProfile = process.env.EAS_BUILD_PROFILE ?? "";
const isReleaseLikeProfile = buildProfile === "preview" || buildProfile === "production";
const androidPackage = process.env.APP_ANDROID_PACKAGE ?? "com.anonymous.claimlynative";
const iosBundleIdentifier = process.env.APP_IOS_BUNDLE_ID ?? "com.anonymous.claimlynative";
const easProjectId = "2ae1fd34-f0d9-47e6-a94f-64559432a82d";
const updatesUrl = process.env.EXPO_UPDATES_URL ?? `https://u.expo.dev/${easProjectId}`;

module.exports = {
  expo: {
    name: "oyster",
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
    },
    web: {
      favicon: "./assets/favicon.png",
    },
    scheme: ["claimly", "exp"],
    plugins: [
      [
        "@stripe/stripe-react-native",
        {
          enableGooglePay: false,
        },
      ],
      "expo-notifications",
    ],
    extra: {
      eas: {
        projectId: easProjectId,
      },
      supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? "",
      supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "",
      gmailRedirectUri: process.env.EXPO_PUBLIC_GMAIL_REDIRECT_URI ?? "",
      googleGmailClientId: process.env.EXPO_PUBLIC_GOOGLE_GMAIL_CLIENT_ID ?? "",
      stripePublishableKey: process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "",
      claimlyApiUrl: process.env.EXPO_PUBLIC_CLAIMLY_API_URL ?? "",
    },
  },
};
