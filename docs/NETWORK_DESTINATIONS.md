# Network destinations (F-Droid / transparency)

This document supports **Phase 4** of [`FDROID_FOSS_ROADMAP.md`](./FDROID_FOSS_ROADMAP.md): a single place listing **hosts and service classes** the Oyster app is designed to contact when used as intended.

## Always (core product)

| Destination / class | Role |
|---------------------|------|
| **User-chosen HTTPS URLs** | Official settlement / class-action administrator sites opened in the **system browser** when the user files or reads notices. Hosts are not hard-coded; TLS uses the **system trust store** (see Android `network_security_config` applied via `plugins/withNetworkSecurityConfig.js` after prebuild). |
| **`oysterclaim.com`** | Privacy policy, terms, support / donation links, account deletion flow, and other first-party pages linked from the app. |
| **`www.oysterclaim.com`** | Same site on the `www` host; included in the **OAuth redirect allowlist** (`src/lib/trustedAuthRedirect.ts`). |

## Optional (build-time configuration)

| Destination / class | When |
|---------------------|------|
| **Supabase auth deep links** | If you configure email recovery or magic links to open the app, **`claimly://`** / **`oysterclaim://`** and **`https://oysterclaim.com/...`** auth paths are allowlisted in **`src/lib/trustedAuthRedirect.ts`** (no in-app Google OAuth UI in the current tree). |
| **Supabase project** (`EXPO_PUBLIC_SUPABASE_URL`) | If URL + anon key are set at build time: authentication, optional remote claim catalog, edge functions, and related tables. If unset, the app runs **without** a Supabase client (`src/lib/supabase.ts`). |
| **Google Gmail API** | Only relevant if Gmail is connected: server-side sync (`supabase/functions/_shared/gmail-sync.ts` and related jobs) uses stored tokens; the app UI does not currently run a Gmail OAuth web flow in-tree. |
| **Payment / API host** (`EXPO_PUBLIC_CLAIMLY_API_URL` or `EXPO_PUBLIC_API_URL`) | Card verification / payment flows when that feature is enabled and configured. |

## F-Droid anti-features (expected labels)

When you publish on F-Droid, expect at least:

- **`NonFreeNetwork`** — the app can contact **third-party** HTTPS endpoints (settlement sites, Google, Supabase, payment API) depending on configuration and user actions.

`NonFreeAssets` applies only if you ship assets with non-commercial restrictions; default Oyster icons/marketing are described under [`ASSETS.md`](./ASSETS.md).

## Build (F-Droid / Gradle)

See **[`FDROID_BUILD_RECIPE.md`](./FDROID_BUILD_RECIPE.md)** for `assembleFdroidRelease` from a clean checkout and the **fdroiddata** metadata template under **`contrib/fdroid/`**.
