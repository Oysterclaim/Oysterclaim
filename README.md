# Oyster — Open-source settlement claim tracker (React Native / Expo)

Oyster is an open-source React Native app (Expo + TypeScript) for **discovering class action settlements**, **tracking claims**, and **filing on official settlement sites**.

It’s built to help users:
- Browse settlement opportunities by brand
- Add claims to a personal list and mark status (queued/submitted/paid)
- Jump to official claim forms to file in a browser

## How filing works
This build opens the **official claim URL** in the system browser (Safari/Chrome) and lets the user file directly on the settlement administrator’s site.

## Getting started

### Prerequisites
- Node.js + npm
- Expo CLI (installed automatically via `npx expo`)

### Install

From the repository root:

```bash
npm install
```

### Run (development)

```bash
npm start
```

Alternatively, from `apps/mobile`:

```bash
cd apps/mobile
npx expo start
```

Android dev install (defaults to **Play** flavor / store id): `npm run android` → `expo run:android --variant playDebug`. F-Droid flavor locally (sets `EXPO_PUBLIC_BUILD_CHANNEL` for autolinking): `npm run android:fdroid` from `apps/mobile` (or `npm run android:fdroid -w oysterclaim-mobile` from repo root). Raw `./gradlew :app:assembleFdroidRelease` needs `EXPO_PUBLIC_BUILD_CHANNEL=fdroid` in the environment so `expo-updates` is not autolinked on Android.

## Layout
- **`src/`**, **`App.tsx`** — React Native / Expo app source
- **`apps/mobile`** — mobile workspace (Android flavors, EAS, postinstall)
- **`scripts/android/`** — Android build patch scripts (postinstall)
- **`tools/`** — scrapers, audits, and ops automation (not shipped in the app)
- **`apps/workflows/ci`** — reusable CI steps (GitHub entry file is `.github/workflows/ci.yml`)
- **`supabase/`** — database migrations and edge functions
- **`scraped_data/`** — local recon captures (gitignored)

## Configuration
Copy `.env.example` to the repository root as `.env` (or create `apps/mobile/.env` for local overrides) and fill in `EXPO_PUBLIC_*` values as needed (Supabase, OAuth, etc.). Restart the dev server after changes.

## Tech stack
- React Native + Expo
- TypeScript
- React Navigation
- Supabase (optional; controlled via `EXPO_PUBLIC_*` env vars)

## F-Droid transparency (Phases 4–5)

Oyster ships a separate **`fdroid`** Android flavor (`EXPO_PUBLIC_BUILD_CHANNEL=fdroid`) with **no Expo OTA** and stricter disclosure. For F-Droid metadata and reviewers:

- **[`ANTI-FEATURES.md`](ANTI-FEATURES.md)** — anti-feature labels and a **table of every network destination**, what data is sent, and whether it is required.
- **[`fdroid/BUILD.md`](fdroid/BUILD.md)** — **exact** `./gradlew` commands to compile the fdroid release APK from source (no EAS, no prebuilt binaries).
- **[`fdroid/SUBMISSION_READY.md`](fdroid/SUBMISSION_READY.md)** — F-Droid pre-MR checklist (do not submit until ready).
- **[`fdroid/RELEASE_TAGS.md`](fdroid/RELEASE_TAGS.md)** — git tags (`v1.0.5`) must match app version; F-Droid pins tags, not `main`.
- **[`fdroid/ENVIRONMENT.md`](fdroid/ENVIRONMENT.md)** — pinned Node 20, JDK 17, SDK/NDK, `npm ci` / lockfile rules for offline reproducible builds.
- **[`docs/PROPRIETARY_SDK_AUDIT.md`](docs/PROPRIETARY_SDK_AUDIT.md)** — confirmation that Play Services / Firebase Analytics / tracking SDKs are not bundled.
- **[`docs/NETWORK_DESTINATIONS.md`](docs/NETWORK_DESTINATIONS.md)** — destination classes in prose.
- **fdroiddata template:** [`fdroid/metadata/com.oysterclaim.app.fdroid.yml`](fdroid/metadata/com.oysterclaim.app.fdroid.yml) (also under `contrib/fdroid/`).
- **In-app (fdroid builds):** first-launch **network disclosure** modal (`FdroidNetworkDisclosureModal`) plus extra Gmail / OAuth copy on Profile and in the Gmail data-use modal.
- **Phase 6 (fdroid branding):** F-Droid builds use **`support@oysterclaim.com`** for admin/secrets fallbacks (Play keeps **`support@claimly.com`** unless overridden). **`trustedAuthRedirect`** still allows **`oysterclaim:`** / **`claimly:`** and **`https://oysterclaim.com/...`** for optional Supabase auth deep links. In-app Google sign-in / Gmail browser OAuth modules were removed as unused. See [`docs/FDROID_PHASE6_GREP.md`](docs/FDROID_PHASE6_GREP.md) for a grep checklist and intentional exceptions.

`NonFreeAssets` is only relevant if you redistribute assets under a non-commercial-only license; see [`docs/ASSETS.md`](docs/ASSETS.md).

## Contributing
Issues and PRs are welcome.

- See `CONTRIBUTING.md` for dev workflow and repo rules.
- See `PRIVACY.md` for data-handling principles.
- See `SECURITY.md` for responsible disclosure.
- See `docs/FDROID_AND_DISTRIBUTION.md` for the private sandbox remote notes and a strict F-Droid–oriented audit of the current stack.
- See `docs/FDROID_FOSS_ROADMAP.md` for the phased plan to ship an F-Droid–true flavor without breaking the Play app.

