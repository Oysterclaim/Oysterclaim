# F-Droid Inclusion Policy — mapped checklist (Oysterclaim)

This document maps [F-Droid’s Inclusion Policy](https://f-droid.org/en/docs/Inclusion_Policy/) to **this repository** and your **fdroid** flavor. Use it as an internal pre-submission audit. It is **not** a guarantee of acceptance.

**Policy source (frozen reference):** same URL as above; sections below mirror the policy’s headings and bullets.

---

## Free Software Requirement

| Policy expectation | Repo / product notes | Evidence or action |
|-------------------|----------------------|---------------------|
| App must be **FLOSS** (e.g. GPL, Apache); F-Droid verifies by inspection + **build from published source**. | Root and `apps/mobile` declare **`GPL-3.0-only`** in `package.json`; `LICENSE` at repo root. | Keep `LICENSE` accurate; ensure **no** proprietary license overrides in vendored trees. |
| License judgment defers to **DFSG / FSF / GNU list / OSI / SPDX**. | `docs/THIRD_PARTY_LICENSES.md` + `docs/licenses-npm-workspace.csv` / `docs/licenses-workspace-root.json` (Phase 3). | Re-run license export after **any** dependency bump; fix **LGPL/MPL/ambiguous** rows per your roadmap. |
| **All binary deps (JARs)** from **source compile** or **Debian**, or allowed trusted prebuilts per policy. | RN/Expo/Hermes use **Node + Maven** ecosystem; `postinstall` can patch JARs under **`OYSTER_POSTINSTALL_MODE=full`**; **fdroid** skips patches (`apps/mobile/scripts/postinstall.cjs`). | **Prove** `assembleFdroidRelease` is green **with** `OYSTER_POSTINSTALL_MODE=fdroid` and document if any patch is **required** for security (Phase 2.5 in roadmap). |
| **Non-functional assets** (art, fonts): valid license, redistribution OK; non-commercial OK if license allows redistribution. | `docs/ASSETS.md` (referenced in roadmap). | Ensure every shipped asset is listed with license/source; no “all rights reserved” art. |
| **No proprietary tracking / advertising / analytics SDKs** (examples: Play Services, Firebase, Crashlytics, proprietary ad/tracking). | No Firebase/Crashlytics in `apps/mobile/package.json` `dependencies`. `emitAppEvent` → **`app_events`** in **your** Supabase is still **operator telemetry** (not a Google SDK). | Disclose in **Anti-Features** + privacy policy; consider **`Tracking`** if events are cross-session and non-essential. Optional **`relay-app-events-posthog`** → PostHog is **third-party analytics** on **your** infra—keep **off** for fdroid track or disclose hard. |
| If a feature needs a non-free dep, upstream must offer **FLOSS alternative** or **flavor without it**. | **fdroid** flavor strips **`expo-updates`** (`apps/mobile/react-native.config.js`, `apps/mobile/android/app/src/fdroid/AndroidManifest.xml`, `app.config.js` when channel is fdroid). | Ship proof: merged manifest / `apk` dependency list showing **no** OTA module; no silent download of executable content. |

---

## Build Transparency and Reproducibility

| Policy expectation | Repo / product notes | Evidence or action |
|-------------------|----------------------|---------------------|
| F-Droid **builds from public source** to verify binaries match source. | `contrib/fdroid/com.oysterclaim.app.fdroid.yml` template: `npm ci` + `./gradlew :app:assembleFdroidRelease`. | **Pin `commit` to a tag/SHA** in real **fdroiddata** MR (template currently shows `main` as a placeholder—**do not ship that**). |
| **100% FLOSS toolchain** on buildserver; **no proprietary build tools** (policy names Oracle JDK, some pre-release toolchains). | Build uses Node, npm, Gradle, Android SDK (policy allows official SDK/Hermes prebuilts until Debian alternatives). | Document Node version if fdroiddata requires it; avoid proprietary JDK in recipe. |
| Prebuilt FLOSS only from **allowed lists** (Debian main, Maven Central, Google Maven, Sonatype, JitPack, Clojars, etc.) — **license must still be free**. | Standard RN/Expo dependency graph from npm + Gradle. | After `npm ci`, spot-check for **non-free** native blobs or unexpected Maven repos in `build.gradle` / lockfile. |
| Android SDK / Flutter / Hermes prebuilts allowed under policy. | Hermes via React Native. | Acceptable per policy; note in metadata if maintainers ask. |
| PyPI / Nix / Rust / Go / **Node current** may be acceptable when Debian lacks packages. | `npm ci` at repo root from recipe. | Ensure **lockfile** is committed and recipe uses **`npm ci`**, not floating `npm install`. |

---

## Security & Legal Compliance

| # | Policy expectation | Repo / product notes | Evidence or action |
|---|-------------------|----------------------|---------------------|
| 1 | F-Droid **does not sign up for API keys**; keys in **binary and source** if provided. | `EXPO_PUBLIC_*` are **build-time** public config; **no** service-role keys in app source. Supabase **anon** key is public by design. | Never commit secrets; list every key-bearing env in README / `NETWORK_DESTINATIONS.md` honestly. |
| 2 | **Donation links** must be **verifiable** upstream (`funding.json`, `FUNDING.yml`, README, or same forge account / official site). | Donation URL from `EXPO_PUBLIC_OYSTER_DONATION_URL` / `src/lib/donations.ts` pattern. | Add **`FUNDING.yml`** or `funding.json` pointing to the **same** URLs the app opens; keep app + site in sync. |
| 3 | **No IP infringement**; trademark permissions; **duplicate applicationId vs someone else’s domain** → auto rejection. | **fdroid** id: `com.oysterclaim.app.fdroid` (see `apps/mobile/android/app/build.gradle`, `app.config.js`). **Play** id differs. | Confirm **you DNS-own** the domain tied to the id policy expects; resolve any **Claimly** / **tryclaimly** naming conflicts in **store listing** vs **code** (Kotlin namespace still `com.anonymous.claimlynative` — expect questions). |
| 4 | **Anti-Features** label non-free / privacy issues **without** always banning the app. | README + `contrib/fdroid/...yml` use **`NonFreeNet`**. | Re-read [Anti-Features](https://f-droid.org/en/docs/Anti-Features/); add **`Tracking`** if `app_events` / PostHog relay applies to production fdroid users. |
| 5 | **No downloading extra executable binaries** without **opt-in** consent (not dark-pattern; must explain bypassing F-Droid checks). | **fdroid**: `updates.enabled: false`, strip expo-updates metadata, autolink exclude. **Play** may use EAS/updates—must not affect **fdroid** APK. | Regression test: cold start fdroid APK with Charles/mitmproxy—**no** unexpected bundle download. |

---

## Quality Control

| # | Policy expectation | Repo / product notes | Evidence or action |
|---|-------------------|----------------------|---------------------|
| 1 | **Actively maintained**; author commits to ongoing maintenance. | Judgment call for MR text + issue responsiveness. | Keep issue tracker triage; state maintenance intent in RFP/MR. |
| 2 | **Functional**; implements **features described in the store description**. | `contrib/fdroid/...yml` **Description** must match app (e.g. if **Gmail OAuth** is not in current `src/`, **remove** that claim from metadata). | Diff **fdroiddata description** vs **actual** Profile/Gmail/Connect flows before each release. |
| 3 | If app **wraps a website**, provide **native** value. | App is native RN with catalog, queue, WebView for **user-chosen** filing URLs—not a thin WebView shell only. | One paragraph in MR: native surfaces vs browser-only. |
| 4 | **Useful** to end users; **no demos**. | Production product. | — |
| 5 | **Unique value**; not trivial rebrand of another listed app. | Position vs generic “settlement browser” apps in MR. | Short differentiation note for reviewers. |

---

## Build & Verification Workflow

| Policy expectation | Repo / product notes | Evidence or action |
|-------------------|----------------------|---------------------|
| **Unique Application ID** | `play` vs `fdroid` flavors in `apps/mobile/android/app/build.gradle`. | fdroiddata package id **must** match **fdroid** `applicationId`. |
| **Domain-owned id advised** | `com.oysterclaim.app.fdroid` ↔ **oysterclaim.com**. | DNS + site contact consistent with metadata `WebSite` / `IssueTracker`. |
| **Forks** need new id + name/icon/strings. | Not a fork MR scenario for you, but if you fork yourself, retheme fully. | — |
| **Dependencies** built from source or trusted Maven; scanignore only with justification. | Hermes/SDK per policy; optional `scanignore` docs in roadmap Phase 5.3. | List every scanignore in fdroiddata MR if needed. |
| **Automated checks** (license, source, buildability, policy). | CI runs `assemblePlayDebug` / fdroid attempt (see roadmap). | Keep CI green; attach logs to MR when asking for human review. |
| **Manual review** discretion. | Expect nits on telemetry, `app_events`, HIBP, payments, WebView filing. | Prepare honest answers + links to `docs/NETWORK_DESTINATIONS.md`. |

---

## Mission alignment (“privacy-respecting”, suitable for broad audience)

| Policy expectation | Repo / product notes | Evidence or action |
|-------------------|----------------------|---------------------|
| Mission: **trusted**, **privacy-respecting**, **FLOSS** distribution. | In-app **FdroidNetworkDisclosureModal**; anonymous Supabase option. | Privacy policy at **oysterclaim.com** matches **actual** data flows (events table, HIBP, optional Gmail backend). |
| **Children / general audience** suitability considered. | Settlement/finance content; no child-specific marketing assumed. | Age guidance / content note if reviewers ask. |

---

## Policy Enforcement (what gets you rejected or removed)

| Policy expectation | Repo / product notes | Evidence or action |
|-------------------|----------------------|---------------------|
| Non-compliant apps **removed or rejected** until fixed. | Treat fdroid track as **compliance-critical**. | Fix nits within **72h** when possible (your roadmap Phase 7.2). |
| **Fail to rebuild** (e.g. Play Services) or **undisclosed anti-features** → rejection. | No Play Services dep in mobile `dependencies`; disclose **NonFreeNet** etc. | Run full clean-room build before MR; sync Anti-Features with README. |
| Re-review after fixes. | Normal process. | Tag releases; ping fdroiddata MR. |
| Persistent abuse → sanctions (policy text). | N/A if you cooperate. | Professional tone in review threads. |

---

## Quick cross-links (this repo)

| Topic | Where |
|-------|--------|
| Flavors, OTA, postinstall | `docs/FDROID_FOSS_ROADMAP.md`, `docs/FDROID_AND_DISTRIBUTION.md` |
| Network & services | `docs/NETWORK_DESTINATIONS.md` |
| String / branding audit | `docs/FDROID_PHASE6_GREP.md` |
| Build recipe / Gradle | `docs/FDROID_BUILD_RECIPE.md`, `contrib/fdroid/` |

---

## Appendix — strict reviewer nits (explicit coverage map)

Use this when someone asks: *“Are the ‘likely questions’ from the audit in the checklist?”*  
**Most** appear in the tables above; this appendix names each nit **once** and points to where it is covered (or flags a **gap**).

| Nit | Covered in checklist? | Where / what to do |
|-----|----------------------|-------------------|
| **`expo-updates` still in `package.json`** while fdroid omits native OTA | **Partial** — flavor + manifest strip + proof of no OTA | **Free Software** row (expo-updates / OTA). **Gap:** spell out that the **npm dependency can remain** while reviewers want **binary** proof (`./gradlew :app:dependencies --configuration fdroidReleaseRuntimeClasspath`, merged manifest, or `apkanalyzer`). Add CI artifact or MR attachment when submitting. |
| **`OYSTER_POSTINSTALL_MODE=fdroid` skips JAR/string patch chain** | **Yes** | **Free Software** row (JARs / `postinstall.cjs`). Same row: prove **fdroid** build green + security baseline without patches (Phase 2.5). |
| **First-party “analytics” via Supabase `app_events` (`emitAppEvent`)** | **Yes** | **Free Software** row (no proprietary SDKs) + **Security** §4 Anti-Features. Optional **`relay-app-events-posthog`**: same row + disclose if deployed. |
| **HIBP — `haveibeenpwned.com`, email via your Edge Function** | **Partial** | **Mission** row (privacy flows); **Manual review** row. **Gap:** add explicit bullet in `NETWORK_DESTINATIONS.md` / MR text: **who processes email**, retention, and that HIBP is **third party**. |
| **Payments / Stripe-shaped surface (`paymentApi`, fee UI, `EXPO_PUBLIC_*`)** | **Partial** | **Security** §4 + **Manual review** row. **Gap:** state in MR whether **fdroid** builds ship **live** payment endpoints; if yes, **`NonFreeNet`** (+ copy) is mandatory; align Anti-Features. |
| **`contrib/fdroid/...yml`: `commit: main`** | **Yes** | **Build Transparency** — pin tag/SHA for real fdroiddata MR. |
| **fdroiddata description still says “Gmail OAuth”** while in-app Gmail OAuth was removed from `src/` | **Yes** | **Quality Control** §2 — description must match app; fix YAML before MR. |
| **`AntiFeatures: NonFreeNet` only — may be under-labeled** | **Yes** | **Security** §4 — consider **`Tracking`** for `app_events` / PostHog; re-read Anti-Features doc. |
| **Branding: Kotlin `com.anonymous.claimlynative`, native `Claimly*` listener names** vs **`com.oysterclaim.app.fdroid`** | **Yes** | **Security** §3 (trademark / consistency). Roadmap Phase 6.2 documents intentional staging. |
| **`app.config.js` single `scheme: "oysterclaim"`** vs **`trustedAuthRedirect` still allows `claimly:`** | **No (gap)** | Product/consistency issue: verify **Android intent filters** / Expo scheme for **Play** if you still advertise `claimly://` recovery links. Document intended scheme matrix in `NETWORK_DESTINATIONS` or MR. |
| **`runtimeVersion: "1.0.3"` vs `version: "1.0.4"`** | **No (gap)** | Cosmetic but reviewers ask — align in `apps/mobile/app.config.js` or document why (EAS vs store). |
| **Edge Function `HIBP_USER_AGENT = "claimly-native/hibp-breach-scan"`** | **No (gap)** | Server-side only; rename to **`oysterclaim`**-branded UA when you touch that function (no APK impact). |
| **`ops-metrics-alerts` default `tryclaimly.app` dashboard URL** | **No (gap)** | Server-side; migrate default to **`oysterclaim.com`** or remove if unused; reduces reviewer confusion with legacy domain. |
| **Repo hygiene: root `tmp_*.js`, `.expo-web-test/`, vendored bundles with Sentry strings** | **No (gap)** | Not Inclusion Policy per se — add **repo hygiene** task: `.gitignore` / delete tracked junk / fdroiddata `scanignore` **with** justification if anything must stay. |
| **Docs still mention `tryclaimly.app` (historical)** | **No (gap)** | Confuses **human** reviewers; archive or add banner at top of legacy docs pointing to **oysterclaim.com**. |

---

## Maintenance

When **F-Droid changes the Inclusion Policy**, diff this checklist against the new page and update rows. Last aligned to policy text structure as of **2026-05-13** (policy URL above).
