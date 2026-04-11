# Claimly iOS App

Standalone Expo app package extracted from the larger Claimly repo for iOS-focused development and builds.

## Included

- App shell and navigation
- Stripe payment UI and payment API client
- Gmail OAuth flow and Gmail-connected app features
- WebView claim filing runner, adapters, assets, and logos

## Not Included

- Hosted website/static web app
- Repo docs and research notes
- Local Supabase migrations/functions source

## Run

```bash
npm install
npm run start
```

## Build

For a local iOS build you need macOS + Xcode:

```bash
npm install
npx expo prebuild
npm run ios
```

For cloud builds, use EAS with the included `eas.json`.
