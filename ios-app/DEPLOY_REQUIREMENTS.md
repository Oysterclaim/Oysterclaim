# Deploy Requirements

This folder is self-contained as an Expo mobile app, but production behavior still depends on external services.

## Required Environment Variables

Copy `.env.example` to `.env` and set:

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`
- `APP_IOS_BUNDLE_ID`
- `EXPO_PUBLIC_GOOGLE_GMAIL_CLIENT_ID`
- `EXPO_PUBLIC_GMAIL_REDIRECT_URI`
- `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY`
- `EXPO_PUBLIC_CLAIMLY_API_URL`

## External Dependencies

- Supabase project for auth, data, and edge functions
- Stripe publishable key and deployed payment endpoints
- Hosted Gmail OAuth redirect page at the URL configured by `EXPO_PUBLIC_GMAIL_REDIRECT_URI`

## Notes

- The app expects the Gmail redirect URL to be hosted externally.
- The app can build without the old repo `site/` folder as long as that hosted redirect page still exists somewhere.
- `sp-react-native-in-app-updates` is Android-oriented and harmless to keep for parity with the source app.
