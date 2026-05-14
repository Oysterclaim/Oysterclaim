# Roadmap: public Oysterclaim — F-Droid–true, 100% FOSS clean (without killing the app)

This is an **execution plan**, not a promise of F-Droid listing. Goal: **one codebase**, **two distribution personalities** — **Play / EAS / “full”** can keep behaviors you need for revenue and iteration; **F-Droid** is a **strict flavor** that satisfies [Inclusion Policy](https://f-droid.org/en/docs/Inclusion_Policy/) and [Anti-Features](https://f-droid.org/en/docs/Anti-Features/) honestly.

**Strategy in one line:** introduce a **`productFlavor` / build dimension** (e.g. `play` vs `fdroid`) plus **`EXPO_PUBLIC_FDROID=1`** (or equivalent) so the shipped **F-Droid APK** never does things policy forbids, while the **default** flavor keeps the app usable for existing users.

---

## Phase 0 — Safety rail (before risky edits) ✅ executed

| Step | Action | Status |
|------|--------|--------|
| 0.1 | **Tag** `v1.0.4-pre-fdroid` at Phase 0 HEAD (rollback / diff anchor before flavor work). | ✅ annotated tag `v1.0.4-pre-fdroid` |
| 0.2 | **Branch** `fdroid/foss-track` from that baseline for F-Droid work; **`main` unchanged** until merges are deliberate. | ✅ branch created; push to `origin` when ready |
| 0.3 | **Baseline matrix** (Play vs target F-Droid): OTA, EAS, Gmail, Supabase, patches, `applicationId`, network XML. | ✅ `docs/FDROID_AND_DISTRIBUTION.md` §2.8 |
| 0.4 | **CI:** run **`assembleDebug`** on Ubuntu after `npm ci` (proves Android tree compiles; **not** the final `fdroid` flavor yet). Job **`compile-android-debug`** uses `continue-on-error: true` until stable. | ✅ `.github/workflows/ci.yml` |

---

## Phase 1 — Build identity (no user-visible change yet) ✅ executed

| Step | Action | Status |
|------|--------|--------|
| 1.1 | Android **`productFlavors`** `play` + `fdroid`, dimension `distribution`. | ✅ `apps/mobile/android/app/build.gradle` |
| 1.2 | **`play`** uses **`com.anonymous.claimlynative`** (matches existing Gradle / Play id). | ✅ same as pre–Phase 1 native id |
| 1.3 | **`fdroid`** uses **`com.oysterclaim.app.fdroid`**. | ✅ |
| 1.4 | **`EXPO_PUBLIC_BUILD_CHANNEL`**: Gradle `createBundle*JsAndAssets` Exec tasks set `play` \| `fdroid`; **`app.config.js`** reads it for `android.package` + `extra.buildChannel`; **`eas.json`** sets `env` on all Play profiles + adds **`fdroid`** EAS profile. | ✅ |
| 1.5 | **`missingDimensionStrategy`**, **`react { debuggableVariants }`**, npm **`android`** script `expo run:android --variant playDebug`. | ✅ |

**Exit criterion (local / CI):** `:app:assemblePlayDebug` required; `:app:assembleFdroidRelease -PclaimlyUnsignedRelease=true` for unsigned fdroid release (CI second step, `continue-on-error` until stable on runners).

---

## Phase 2 — F-Droid “hard nos” (binary policy + OTA) ✅ executed

| Step | Action | Status |
|------|--------|--------|
| 2.1 | **`fdroid`:** Android autolinking skips **`expo-updates`** when `EXPO_PUBLIC_BUILD_CHANNEL=fdroid` via **`react-native.config.js`**; **`src/fdroid/AndroidManifest.xml`** removes expo-updates `meta-data` for the fdroid flavor. | ✅ |
| 2.2 | **`play`:** unchanged — **`expo-updates`** remains in the graph when channel is not `fdroid`. | ✅ |
| 2.3 | **`app.config.js`:** `updates.enabled: false` and `extra.eas: {}` when `fdroid`; **`eas.json`** `fdroid` profile sets **`env.EXPO_PUBLIC_BUILD_CHANNEL`** (EAS CLI does not accept a profile-level **`updates`** block in this project’s schema). | ✅ |
| 2.4 | **`OYSTER_POSTINSTALL_MODE=fdroid`** (or `skip-android-patches`) skips the **`postinstall.cjs`** patch chain; default **`postinstall`** runs existing scripts. Documented in **`.env.example`**. | ✅ |
| 2.5 | If fdroid **without** patches breaks a future build, fall back to **quilt** / metadata `prebuild:` (not needed in this repo state). | ⏳ follow if CI/F-Droid fails |

**Exit criterion:** **`fdroid`** Android build with **`EXPO_PUBLIC_BUILD_CHANNEL=fdroid`** omits native **`expo-updates`** (autolink + manifest strip). CI fdroid step sets that env.

---

## Phase 3 — FOSS license compliance (dependencies) ✅ executed

| Step | Action | Why |
|------|--------|-----|
| 3.1 | Run **`npx license-checker-rseidelsohn`** (or REUSE + SPDX) on `apps/mobile` and root lockfile; export CSV. | Prove deps are FLOSS-licensed. |
| 3.2 | Flag **LGPL/MPL/ambiguous** deps; replace or document. | Debian/F-Droid edge cases. |
| 3.3 | Ensure **no** `package.json` dependency is **proprietary** (no Firebase, no closed SDKs). | Already mostly clean; re-verify after flavor splits. |
| 3.4 | **Fonts / images:** add **`LICENSE` / `NOTICE`** next to assets or a single `docs/ASSETS.md` with sources. | Policy: redistributable assets. |

**Exit criterion:** One checked-in **`docs/THIRD_PARTY_LICENSES.md`** (or SPDX SBOM) the F-Droid bot can grep.  
**Artifacts:** [`THIRD_PARTY_LICENSES.md`](./THIRD_PARTY_LICENSES.md), [`licenses-npm-workspace.csv`](./licenses-npm-workspace.csv), [`licenses-workspace-root.json`](./licenses-workspace-root.json), [`ASSETS.md`](./ASSETS.md). Root and `apps/mobile` declare **`GPL-3.0-only`** in `package.json` (see root [`LICENSE`](../LICENSE)).

---

## Phase 4 — Network, anti-features, and honesty ✅ executed

| Step | Action | Why |
|------|--------|-----|
| 4.1 | **`network_security_config.xml`:** remove **`tryclaimly.app`** or replace with **`oysterclaim.com`** + redirect server you control. | Reviewer question: “who owns this domain?” |
| 4.2 | **`README` + app description:** list **Anti-Features** you accept: **`NonFreeNetwork`** (settlement sites, Supabase, Google Gmail API), **`NonFreeAssets`** only if any asset is non-commercial restricted. | F-Droid metadata alignment. |
| 4.3 | **Gmail:** on **`fdroid`**, either **hide** the feature entirely **or** keep with **first-run** screen: “Opens Google OAuth in browser; subject to Google terms.” | Not hidden proprietary dependency. |
| 4.4 | **Supabase:** same — **off by default** on fdroid **or** on with explicit copy. | Reduces `NonFreeNet` surprise. |

**Exit criterion:** A reviewer can read one screen + README and know **every network destination** the app may use.  
**Artifacts:** [`README.md`](../README.md) (F-Droid / anti-features section), [`docs/NETWORK_DESTINATIONS.md`](./NETWORK_DESTINATIONS.md), in-app **`FdroidNetworkDisclosureModal`** (`src/components/FdroidNetworkDisclosureModal.tsx`), **`plugins/withNetworkSecurityConfig.js`**, OAuth allowlist **`src/lib/trustedAuthRedirect.ts`** (no `tryclaimly.app`), **`ProfileScreen`** / **`GmailDataUseModal`** fdroid copy.

---

## Phase 5 — F-Droid build recipe (their infra) ✅ executed (upstream template + docs)

| Step | Action | Why |
|------|--------|-----|
| 5.1 | **`expo prebuild`** (or maintain `android/` in repo) so F-Droid runs **`./gradlew assembleFdroidRelease`** without EAS. | They don’t run `eas build`. |
| 5.2 | Add **`contrib/fdroid/com.oysterclaim.app.fdroid.yml`** (copy to **fdroiddata** `metadata/`) — follow [Inclusion How-To](https://f-droid.org/en/docs/Inclusion_How_To/). | Official inclusion path. |
| 5.3 | **`sudo` / `scanignore`:** only if needed for Hermes / RN; document every ignore. | Transparency. |
| 5.4 | **Reproducible builds:** after first green build, follow F-Droid reproducible steps for your RN/Expo stack. | Gold standard, not day one. |

**Exit criterion:** F-Droid **buildserver** produces a signed APK (test merge or your own `fdroid build` CI mirror).  
**Upstream status:** Committed **`apps/mobile/android/`** tree + CI **`assembleFdroidRelease`** attempt; human MR to **fdroiddata** still required for a **signed** store listing.  
**Artifacts:** [`docs/FDROID_BUILD_RECIPE.md`](./FDROID_BUILD_RECIPE.md), [`contrib/fdroid/README.md`](../contrib/fdroid/README.md), [`contrib/fdroid/com.oysterclaim.app.fdroid.yml`](../contrib/fdroid/com.oysterclaim.app.fdroid.yml) (package id **`com.oysterclaim.app.fdroid`**).

---

## Phase 6 — Branding / package hygiene (can lag Play) ✅ executed

| Step | Action | Why |
|------|--------|-----|
| 6.1 | **`fdroid`** flavor uses **`Oysterclaim`** strings and **`oysterclaim`** scheme only — no **Claimly** in user-visible strings for that flavor. | Fork/rebrand clarity. |
| 6.2 | Native Kotlin **`com.anonymous.claimlynative`** → migrate to **`com.oysterclaim...`** on a **major** version with Play signing plan **or** only rename for **`fdroid`** applicationId first. | Big bang vs staged. |
| 6.3 | **`applicationId` tied to domain you own** — align with **oysterclaim.com** DNS. | Policy guidance. |

**Exit criterion:** F-Droid flavor passes **your** grep for `claimly` / `tryclaimly` in **shipped** resources (allowlist SQL migrations in `supabase/` if not shipped in APK).  
**What changed (historical):** fdroid **admin / secrets fallbacks** use **`support@oysterclaim.com`**; **`trustedAuthRedirect`** accepts **`oysterclaim:`** (and **`claimly:`**) for optional Supabase deep links. In-app Google/Gmail OAuth helpers (**`oauthAppBranding`**, **`secureOAuth`**, **`AuthScreen`**, **`gmailAuth`**) were later **removed** as unused; grep Phase 6 doc updated accordingly. **6.2:** **`fdroid`** already uses **`com.oysterclaim.app.fdroid`**; Kotlin **`namespace`** / `MainActivity` package remain **`com.anonymous.claimlynative`** for Play parity until a deliberate native rename.  
**Audit cheat sheet:** [`FDROID_PHASE6_GREP.md`](./FDROID_PHASE6_GREP.md).

---

## Phase 7 — Submission and maintenance

| Step | Action | Why |
|------|--------|-----|
| 7.1 | Open **Request For Packaging** (RFP) or MR to **fdroiddata** with **upstream** contact, flavor instructions, anti-features. | Starts review. |
| 7.2 | Respond to maintainer nits within **72h** during review. | Speed = merge. |
| 7.3 | **Policy:** every Play release that bumps deps, re-run Phase 3 + fdroid CI. | Stay clean. |

---

## Risk register (“don’t kill the app”)

| Risk | Mitigation |
|------|------------|
| Two `applicationId`s confuse users | Clear store names: “Oysterclaim (F-Droid)” vs “Oysterclaim” on Play; FAQ link. |
| Removing OTA on Play by mistake | **Only** `fdroid` flavor strips `expo-updates`. |
| F-Droid build fails without patches | Staged Phase 2.5; never delete Play path until fdroid green. |
| Gmail users on F-Droid | Keep feature with disclosure **or** ship fdroid without Gmail until OAuth UX is perfect. |

---

## Definition of “100% FOSS clean” (for this project)

Means:

1. **All** shipped code and assets in the **fdroid** flavor are under **FLOSS licenses** you can point to.  
2. **No** proprietary SDKs; **no** silent OTA of executable content.  
3. **All** optional non-free **network** use is **disclosed** (anti-features + in-app copy).  
4. **F-Droid** can **build** the APK from **published source** without **EAS** or **your** laptop’s Gradle cache.  
5. **Play** flavor may remain richer **until** you voluntarily converge — that does not break “F-Droid track is clean.”

---

## Suggested order of operations (short)

`0 → 1 → 2 → 3 → 4` in parallel where possible → **`5` only when 1–2 green** → `6` as polish → `7` last.

---

## Related doc

- Baseline audit: [`docs/FDROID_AND_DISTRIBUTION.md`](./FDROID_AND_DISTRIBUTION.md)
- Inclusion Policy → repo checklist: [`docs/FDROID_INCLUSION_POLICY_CHECKLIST.md`](./FDROID_INCLUSION_POLICY_CHECKLIST.md)
