# Anti-features and network transparency

OysterClaim is **GPL-3.0-only** free software. This document is for **F-Droid maintainers**, packagers, and users who want to know what the app can contact and why.

## F-Droid anti-feature labels (expected)

| Anti-feature | Applies? | Why |
|--------------|----------|-----|
| **NonFreeNet** | **Yes** | The app opens **user-chosen HTTPS** settlement administrator sites and may contact **optional** configured backends (Supabase, payment API, HIBP). |
| **Tracking** | **No** (default fdroid recipe) | No Firebase Analytics, no ad SDK, no crash/telemetry SDK in `apps/mobile/package.json`. Supabase `app_events` (`emitAppEvent`) runs **only when** `EXPO_PUBLIC_SUPABASE_*` is set at build time; the stock F-Droid recipe leaves those unset. Add **Tracking** in fdroiddata only if you ship a build with Supabase configured. |
| **NonFreeDep** | **No** (runtime) | App dependencies are open-source npm packages; native build uses React Native / Expo FOSS stack. Settlement **websites** are third-party. |
| **NonFreeAssets** | **Only if** you ship NC-licensed art | See [`docs/ASSETS.md`](docs/ASSETS.md). Default brand assets are project-owned or permissively licensed. |

## Network destinations (what, when, data)

| Destination | Trigger | Data sent | Required? |
|-------------|---------|-----------|-----------|
| **Settlement administrator HTTPS sites** | User taps “file claim” / opens official URL | Whatever the user submits on **that site** (in system browser or WebView to official host) | **Core product** — user-initiated only |
| **`https://oysterclaim.com`** / **`https://www.oysterclaim.com`** | Legal, support, donation, delete-account links | Standard HTTPS page loads; no hidden beacon SDK | **Yes** for linked policies |
| **Supabase** (`EXPO_PUBLIC_SUPABASE_URL`) | If set at **build time**: auth, catalog sync, edge functions | Auth tokens, claim metadata per your project RLS — see [`PRIVACY.md`](PRIVACY.md) | **Optional** — app runs without Supabase if unset |
| **Supabase Edge Functions** (`EXPO_PUBLIC_API_URL` / functions base) | Payments, Gmail sync jobs, HIBP proxy when enabled | Per-function payloads (email hash for HIBP, payment intents, etc.) | **Optional** — feature-gated |
| **Google Gmail API** | Only if user connects Gmail **and** backend sync is deployed | OAuth tokens stored per your Supabase/backend design; not a bundled Google Sign-In SDK in current app UI | **Optional** |
| **Have I Been Pwned (HIBP)** | User runs breach check (via your Supabase function or configured API) | Email or hash per HIBP API rules | **Optional** |
| **Stripe** (or payment host in env) | Donation / card verification when configured | Payment identifiers per Stripe.js / your edge function | **Optional** |
| **Clearbit / favicon CDNs** (web only) | Website marketing pages, not fdroid APK core | Logo preview URLs if web build enabled | **Not in default mobile fdroid build** |

TLS uses the **Android system trust store** (`network_security_config` via Expo config plugin). No custom certificate pinning to proprietary CAs in-tree.

## What we do **not** bundle

| Proprietary stack | In this repo? |
|-------------------|---------------|
| Google Play Services / GMS client SDK | **No** dependency in `package.json` |
| Firebase Analytics / Crashlytics | **No** |
| Facebook / Meta SDK | **No** |
| Proprietary push (FCM) in fdroid flavor | **Stripped** — see `plugins/withRemovedAndroidReceivers.js` and manifest `tools:node="remove"` for Firebase IID receiver |
| Expo OTA (`expo-updates`) on fdroid channel | **Disabled** via `EXPO_PUBLIC_BUILD_CHANNEL=fdroid` autolinking |

Full dependency audit: [`docs/PROPRIETARY_SDK_AUDIT.md`](docs/PROPRIETARY_SDK_AUDIT.md).

## Build-time secrets

Secrets belong in **Supabase Edge Function secrets** or the packager’s build env — **not** committed. Template: [`.env.example`](.env.example).

## In-app disclosure (fdroid builds)

First launch shows **`FdroidNetworkDisclosureModal`** summarizing optional network use.

## Questions

Open an issue: https://github.com/Oysterclaim/oysterclaim/issues
