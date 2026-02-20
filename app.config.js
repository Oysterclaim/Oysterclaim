// Load .env so EXPO_PUBLIC_* are available when config is evaluated (Node).
require("dotenv").config();

const appJson = require("./app.json");

module.exports = {
  expo: {
    ...appJson.expo,
    scheme: ["claimly", "exp"],
    android: {
      ...appJson.expo.android,
      package: "com.anonymous.claimlynative",
    },
    plugins: [
      [
        "@stripe/stripe-react-native",
        {
          enableGooglePay: false,
        },
      ],
    ],
    extra: {
      eas: {
        projectId: "2ae1fd34-f0d9-47e6-a94f-64559432a82d",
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
