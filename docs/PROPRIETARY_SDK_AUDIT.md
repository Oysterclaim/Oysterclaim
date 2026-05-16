# Proprietary SDK audit (F-Droid)

Last reviewed: 2026-05-16. Scope: **`apps/mobile/package.json`** (shipped app) and **Android native** config under `apps/mobile/android/`.

## Method

1. Grep `package.json` / lockfile for `firebase`, `google-services`, `@react-native-firebase`, `sentry`, `amplitude`, `segment`, `facebook`, `appsflyer`, `adjust`, `bugsnag`.
2. Inspect `apps/mobile/android/app/build.gradle` for `com.google.gms` / Firebase plugins.
3. Inspect merged manifest stubs for removed Google receivers.

## `apps/mobile/package.json` — runtime dependencies

| Package | FOSS? | Notes |
|---------|-------|-------|
| `expo` | Yes (MIT) | Core toolkit; fdroid channel disables OTA updates module on Android |
| `react-native` | Yes (MIT) | Meta OSS license |
| `@supabase/supabase-js` | Yes (MIT) | Client library; talks to **your** Supabase host if configured |
| `react-native-mmkv`, `react-native-webview`, navigation libs | Yes | Standard RN ecosystem |

**Not present:** `@react-native-firebase/*`, `react-native-google-signin`, `expo-analytics-*`, Sentry, Amplitude, Facebook SDK.

## Android Gradle

- **No** `com.google.gms.google-services` plugin on the application module.
- **No** `firebase-*` or `play-services-*` `implementation` lines in `app/build.gradle`.
- `google()` Maven repo in root `build.gradle` is used only to resolve **AndroidX / React Native** artifacts, not a proprietary client SDK.

## Manifest hardening

`plugins/withRemovedAndroidReceivers.js` and `AndroidManifest.xml` remove:

- `com.google.firebase.iid.FirebaseInstanceIdReceiver`
- `com.google.android.datatransport...AlarmManagerSchedulerBroadcastReceiver`
- `com.google.android.c2dm.permission.RECEIVE`

These can appear transitively from dependencies; they are **explicitly stripped** for fdroid-oriented builds.

## Push notifications

No FCM registration in application code for the fdroid product path. Do not add `@react-native-firebase/messaging` without revisiting this audit and F-Droid anti-features.

## Recommended alternatives (already used)

| Need | Approach |
|------|----------|
| Backend | Self-hosted or user-chosen **Supabase** (Postgres + Edge Functions, OSS server) |
| Auth | Supabase Auth email/OAuth; deep links allowlisted in `src/lib/trustedAuthRedirect.ts` |
| Local storage | **MMKV** on device |
| Updates on F-Droid | **F-Droid repo**, not Expo OTA |

## Re-audit before release

When adding any npm dependency, re-run:

```bash
rg -i "firebase|google-signin|play-services|sentry|amplitude|segment|facebook|crashlytics" package.json apps/mobile/package.json package-lock.json
```

Update [`ANTI-FEATURES.md`](../ANTI-FEATURES.md) if network behavior changes.
