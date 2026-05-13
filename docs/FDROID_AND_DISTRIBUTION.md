# F-Droid readiness, distribution, and private worktree

This document records (1) how the **private duplicate** GitHub repo and local clone relate to this project, and (2) a **strict, policy-aligned** pass against [F-Droid’s Inclusion Policy](https://f-droid.org/en/docs/Inclusion_Policy/) for the current codebase layout (`apps/mobile`, etc.). It is **not** a guarantee of inclusion; it is an internal audit trail for what reviewers are likely to flag or reject.

**Step-by-step execution plan (Play-safe + F-Droid–true flavor):** see [`docs/FDROID_FOSS_ROADMAP.md`](./FDROID_FOSS_ROADMAP.md).

---

## 1. Private duplicate repository (sandbox)

### Purpose

- Keep **full git history** and day-to-day work on the primary remote while experimenting in a **private** copy without affecting the public canonical repo’s expectations.

### GitHub

- **Private repo:** `https://github.com/Oysterclaim/oysterclaim-private`
- **Visibility:** private (only org members / invited collaborators).

### Local folder

- **Duplicate clone path (example):** `c:\Users\Ulofe\Downloads\oysterclaim-private`
- That directory was created by cloning the local working tree, then **`origin`** was pointed at **`oysterclaim-private`** and **`git fetch`** run so all remote branches exist locally.

### Mirror push (full refs)

- From the **primary** checkout, a **`git push <remote> --mirror`** was used to populate the private remote with **all branches** (and mirror refs such as `origin/*` on the remote).
- **Note:** A mirror push can make the private repo look **noisy** (e.g. branches named like `origin/main` if those refs were mirrored). If you want a clean private repo with only normal branches (`main`, feature branches), prune redundant refs on GitHub or push selected refs only going forward.

### Optional remote on the primary checkout

- The primary repo may retain a remote named **`oysterclaim-private`** pointing at the private URL for convenience when pushing updates to the sandbox.
- To remove it: `git remote remove oysterclaim-private`

---

## 2. F-Droid inclusion policy — mapped to this repo

References: [Inclusion Policy](https://f-droid.org/en/docs/Inclusion_Policy/), [Anti-Features](https://f-droid.org/en/docs/Anti-Features/). F-Droid **builds from source on their infrastructure**; they do **not** run **EAS Build** or other vendor-hosted Android pipelines unless encoded in their own recipes.

### 2.1 Free software / license

| Policy expectation | This repo |
|-------------------|-----------|
| Application must be FLOSS under a recognized free license (OSI / FSF / DFSG-style). | Root **`LICENSE`** is **GNU GPLv3** — acceptable as FLOSS for policy purposes. |
| Non-code assets must allow redistribution; no copyright infringement. | **Icons, logos, brand images, fonts:** maintainers should keep **provenance** (self-created, licensed, or clearly permitted). Reviewers may ask in a real submission. |

### 2.2 Proprietary tracking, advertising, analytics

| Policy expectation | This repo |
|-------------------|-----------|
| Proprietary tracking, advertising, and common proprietary stacks (e.g. Google Play Services, Firebase, Crashlytics) are **forbidden** in default builds. | **`apps/mobile/package.json`** dependencies: no Firebase, Crashlytics, Segment, Sentry, Adjust, AppsFlyer, etc. **No obvious** bundled proprietary analytics SDK in that manifest. |
| Third-party **networked** services used for core behavior may still trigger **Anti-Features** even if SDKs are “FLOSS.” | **Gmail OAuth** (`apps/mobile/src/lib/gmailAuth.ts`) uses **`https://www.googleapis.com/auth/gmail.readonly`**. That is **user-authenticated access to Google’s service**, not a hidden tracker, but reviewers may still classify related network use under **`NonFreeNet`** (and possibly other flags depending on UX copy). |

### 2.3 Binary dependencies and build transparency

| Policy expectation | This repo |
|-------------------|-----------|
| Dependencies should be built from source or come from **trusted** Maven/npm-style archives; binaries must be **freely licensed** (being on Maven Central is insufficient by itself). | Standard **React Native / Expo / npm** graph — normal for RN apps, but **large surface**; expect automated license and dependency scans in a real submission. |
| F-Droid’s builders use a **FLOSS toolchain**; proprietary build tools are forbidden. | **GitHub Actions** (`.github/workflows`, `apps/workflows/ci`) use **`ubuntu-latest`** and **`actions/setup-node`** — not Oracle JDK in that path. **Actual release builds** may use **Gradle** via Expo; builders typically use **OpenJDK**-style toolchains — still must be **declared** in F-Droid metadata. |
| **Postinstall scripts** that rewrite `node_modules` or patch **`.jar` / `.class`** artifacts | **`apps/mobile/package.json`** defines a long **`postinstall`** chain (`scripts/patch-*.cjs`) that **mutates** dependencies and, in some scripts, **Gradle cache** artifacts. **Risk:** (1) **reproducibility** — F-Droid’s APK must correspond to **auditable** source; (2) **“built from source” narrative** — heavy bytecode patching can draw **manual** scrutiny. Mitigations often include: **fdroid-only flavor** that skips patches, **upstream** fixes, or **full documentation** of every patch in the F-Droid recipe. |

### 2.4 Security and legal (policy bullets)

| # | Policy (summary) | This repo |
|---|------------------|-----------|
| 1 | F-Droid does not obtain API keys for you; keys embedded in app/source must be understood and disclosed. | **`apps/mobile/app.config.js`** `extra`: Supabase URL/anon key, Gmail redirect/client id placeholders via **`EXPO_PUBLIC_*`**. **Must not** commit real **secrets** in git; **public anon keys** are expected for Supabase client pattern — still part of **threat model** documentation. |
| 2 | Donation / funding links should be verifiable as upstream’s. | Default **`oysterDonationUrl`** → **`https://oysterclaim.com/support`** (ensure this matches **your** official site and repo ownership narrative). |
| 3 | No trademark abuse; **unique** Android application id; forks must not squat another app’s id. | Defaults like **`com.anonymous.oysterclaim`** are **weak** vs policy guidance to prefer an id **derived from a domain you control**. Legacy **`claimlynative`** / **Claimly** strings still appear in **Android** packages and native code — **rebrand consistency** matters for store + F-Droid **fork** rules if applicable. |
| 4 | **Anti-Features** label possibly undesirable behavior without always rejecting. | Expect at least **`NonFreeNetwork`** (Supabase, Gmail API, arbitrary settlement HTTPS). Add honest **README** / metadata copy. |
| 5 | **No downloading additional executable binaries** (updates, plugins) **without clear, opt-in consent** that is not dark-patterned. | **`expo-updates`** is a **direct dependency** in **`apps/mobile/package.json`**. Combined with **`eas.json`** channels and comments about **EAS Update**, this is the **highest-severity** F-Droid theme: **OTA JS bundles** bypass F-Droid’s **rebuild-and-sign** model unless **disabled** for the F-Droid flavor and any alternative update mechanism is **opt-in** and clearly explained. **`apps/mobile/index.ts`** does not import `expo-updates` today; the **release APK** must still be checked for **whether the module is linked** and whether **runtime** contacts Expo update endpoints. |

### 2.5 Quality and “wrapper” rules

| Policy expectation | This repo |
|-------------------|-----------|
| App should be maintained, functional, not a trivial rebranded duplicate, and if it wraps web content it should add **native value**. | The product is a **React Native** app with native navigation and flows, not solely a WebView shell — generally **aligned** with “adds native value,” subject to maintainer activity and description accuracy. |

### 2.6 F-Droid build workflow vs Expo / EAS

| Expectation | This repo |
|---------------|-----------|
| F-Droid **does not** run **Expo Application Services (EAS)** as your commercial pipeline. | You need a **documented path**: e.g. **`expo prebuild`** + **Gradle** in **`metadata.yml`** (or equivalent), or a maintained **React Native**-style build. **Expo is not banned**, but it **increases** review friction. |
| Dev-only commands | **`expo start --tunnel`** etc. in **`package.json`** are **development**; not relevant to shipped F-Droid APK if not included in production bundle. |

### 2.7 Additional strict nits (network, permissions, server code)

| Topic | Detail |
|--------|--------|
| **`apps/mobile/android/.../network_security_config.xml`** | Includes **`tryclaimly.app`** alongside Supabase and **`oysterclaim.com`**. Reviewers will ask **who controls** each domain and whether the list matches **privacy claims**. Prefer **owned domains** only or document legacy redirects. |
| **`app.config.js` `blockedAndroidPermissions`** | Includes **`com.google.android.c2dm.permission.RECEIVE`** in the block list — indicates intentional stance on **push** / **FCM**-shaped permissions; good for narrative; still part of “Google-shaped ecosystem” discussion if any code path reintroduces push. |
| **`workers/`**, **`supabase/`** | **Server-side** code is not inside the APK but defines **network behavior** and **data flows** the app can trigger — must be **disclosed** in privacy/security documentation for a serious review. |

### 2.8 Play / EAS baseline vs F-Droid target (Phase 0 snapshot)

Documented at annotated tag **`v1.0.4-pre-fdroid`** (inspect with `git show v1.0.4-pre-fdroid --no-patch`). Update this table when behavior changes.

| Topic | Current Play / default build (this repo) | Target **F-Droid** track (after roadmap) |
|--------|--------------------------------------------|-------------------------------------------|
| **Primary Android `applicationId`** | **`play`** flavor: `com.anonymous.claimlynative`; **`fdroid`** flavor: `com.oysterclaim.app.fdroid` (`apps/mobile/android/app/build.gradle` + `app.config.js` when channel `fdroid`) | Phase 1 ✅ |
| **Expo / EAS OTA (`expo-updates`)** | **`play`:** dependency present. **`fdroid`:** Android autolinking skips `expo-updates` when `EXPO_PUBLIC_BUILD_CHANNEL=fdroid` (`react-native.config.js`); fdroid manifest overlay removes update `meta-data`; **`app.config.js`** disables **`updates`** when channel is `fdroid`; EAS **`fdroid`** profile sets **`env.EXPO_PUBLIC_BUILD_CHANNEL`**. | Phase 2 ✅ |
| **Expo slug / scheme** | `oysterclaim` / `oysterclaim` (`app.config.js`) | Same unless policy requires rename; scheme stays for deep links |
| **EAS / OTA (`expo-updates`)** | Dependency present (`package.json`); `eas.json` **production** channel `production`; `app.config.js` notes **EAS Update** + `runtimeVersion` | **Removed or inert** on `fdroid` flavor — Phase 2 |
| **EAS Build** | Expected for Play (`eas.json` profiles) | F-Droid track: **Gradle from source** — recipe in **`docs/FDROID_BUILD_RECIPE.md`**, metadata template **`contrib/fdroid/com.oysterclaim.app.fdroid.yml`** — Phase 5 ✅ |
| **`postinstall` bytecode / JAR patches** | Long chain runs on **`npm ci`** | **Skipped or reproducible prebuild** on F-Droid — Phase 2 |
| **Supabase** | Optional via `EXPO_PUBLIC_SUPABASE_*` in `extra` | Same path; **README** + in-app **F-Droid disclosure** describe it — Phase 4 ✅ |
| **Gmail OAuth** | `gmail.readonly` scope; feature in app | **Profile + Gmail modal** copy on `fdroid` — Phase 4 ✅ |
| **Settlement filing** | Opens **system browser** (per README / recent product direction) | Same; keep **no** in-app credential WebView for filing |
| **Network security / domains** | Legacy **`tryclaimly.app`** removed from **HTTPS OAuth allowlist** (`src/lib/trustedAuthRedirect.ts`). Android baseline **`network_security_config`** (no legacy domain pins) via **`plugins/withNetworkSecurityConfig.js`** — Phase 4 ✅ |
| **Git workflow** | **`main`** = Play-shippable | Work on **`fdroid/foss-track`** until flavors green — Phase 0 |
| **Branding (fdroid JS)** | Play may still use legacy **`claimly://`** OAuth return URL | **F-Droid:** `oysterclaim://` + **`oyster_*`** OAuth markers + Oysterclaim support fallback — Phase 6 ✅ (see **`docs/FDROID_PHASE6_GREP.md`**) |

---

## 3. Consolidated verdict (internal)

| Area | Severity (for F-Droid-style review) |
|------|-------------------------------------|
| License (GPLv3) | **Low** — generally fine. |
| Obvious proprietary analytics SDKs in `package.json` | **Low** — none listed. |
| **Gmail + Google APIs** (optional feature) | **Medium** — disclosure + anti-feature labels. |
| **Supabase** (optional) | **Medium** — `NonFreeNet` / policy transparency, not necessarily rejection. |
| **`expo-updates` / OTA** | **High** — must be **off** or **strictly opt-in** with clear consent for F-Droid alignment. |
| **Postinstall bytecode / JAR patching** | **High** (process / reproducibility) — expect **manual** review or request to simplify for F-Droid builds. |
| **Expo + non–F-Droid build pipeline** | **Medium–High** — need a **repeatable F-Droid recipe**, not only EAS. |
| **Application id / branding / legacy domains** | **Medium** — cleanup and ownership story. |

---

## 4. Maintenance

- Update this file when you intentionally change: **dependencies**, **update mechanism**, **OAuth scopes**, **domains** in network config, or **build / patch** strategy.
- Before any real **Request For Packaging** (RFP) to F-Droid, replace sections here with **links to concrete commits/tags** and the **exact flavor** you intend to ship (`fdroid` product flavor, etc.).
