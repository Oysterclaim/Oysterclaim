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

## Phase 1 — Build identity (no user-visible change yet)

| Step | Action | Why |
|------|--------|-----|
| 1.1 | Add Android **`productFlavors`**: `play` (default) and `fdroid`. | Lets Gradle choose different `applicationId`, manifest placeholders, and dependencies per store. |
| 1.2 | Keep **`play`** identical to today’s **`applicationId`** and signing so **Play updates do not break**. | “Don’t kill the app.” |
| 1.3 | Assign **`fdroid`** a **distinct `applicationId`** (e.g. `com.oysterclaim.app.fdroid` or `org.oysterclaim.app` once you own the domain pattern F-Droid prefers). | F-Droid policy: unique id; can differ from Play **if** you accept two store listings as “cousin” apps unless you later unify (hard). |
| 1.4 | Wire **`EXPO_PUBLIC_BUILD_CHANNEL=play|fdroid`** (or `EXPO_PUBLIC_FDROID`) from Gradle into `app.config.js` / Metro `EXPO_PUBLIC_*`. | Single source of truth for JS branching. |

**Exit criterion:** `./gradlew :app:assemblePlayRelease` and `:app:assembleFdroidRelease` both succeed; Play flavor binary matches current behavior.

---

## Phase 2 — F-Droid “hard nos” (binary policy + OTA)

| Step | Action | Why |
|------|--------|-----|
| 2.1 | **`fdroid` flavor:** exclude **`expo-updates`** from the dependency graph **or** stub module so **no OTA JS** and no Expo Update endpoint contact. | Policy: no extra executables without opt-in; F-Droid signs builds. |
| 2.2 | **`play` flavor:** leave **`expo-updates`** as today (or behind existing EAS config). | Preserves Play patch pipeline. |
| 2.3 | **`fdroid` flavor:** disable **EAS project id** / update channels in `app.config.js` when `fdroid`. | Avoid accidental config. |
| 2.4 | Audit **postinstall `patch-*.cjs`**: for **`fdroid`**, either **skip** (preferred first) **or** generate **patch files** (`patch -p1`) applied in **fdroid metadata** `prebuild:` so F-Droid builders repeat the same transforms from **source**. | Transparency + reproducibility. |
| 2.5 | If skipping patches on `fdroid` **breaks** the build, **split**: minimal patches as **quilt**/`fdroid` prebuild; drop **Gradle-cache** patching entirely on F-Droid. | F-Droid builders won’t have your local `~/.gradle` cache. |

**Exit criterion:** Static analysis / network capture shows **fdroid** APK does not load `expo-updates` and does not phone home to Expo update servers.

---

## Phase 3 — FOSS license compliance (dependencies)

| Step | Action | Why |
|------|--------|-----|
| 3.1 | Run **`npx license-checker-rseidelsohn`** (or REUSE + SPDX) on `apps/mobile` and root lockfile; export CSV. | Prove deps are FLOSS-licensed. |
| 3.2 | Flag **LGPL/MPL/ambiguous** deps; replace or document. | Debian/F-Droid edge cases. |
| 3.3 | Ensure **no** `package.json` dependency is **proprietary** (no Firebase, no closed SDKs). | Already mostly clean; re-verify after flavor splits. |
| 3.4 | **Fonts / images:** add **`LICENSE` / `NOTICE`** next to assets or a single `docs/ASSETS.md` with sources. | Policy: redistributable assets. |

**Exit criterion:** One checked-in **`docs/THIRD_PARTY_LICENSES.md`** (or SPDX SBOM) the F-Droid bot can grep.

---

## Phase 4 — Network, anti-features, and honesty

| Step | Action | Why |
|------|--------|-----|
| 4.1 | **`network_security_config.xml`:** remove **`tryclaimly.app`** or replace with **`oysterclaim.com`** + redirect server you control. | Reviewer question: “who owns this domain?” |
| 4.2 | **`README` + app description:** list **Anti-Features** you accept: **`NonFreeNetwork`** (settlement sites, Supabase, Google Gmail API), **`NonFreeAssets`** only if any asset is non-commercial restricted. | F-Droid metadata alignment. |
| 4.3 | **Gmail:** on **`fdroid`**, either **hide** the feature entirely **or** keep with **first-run** screen: “Opens Google OAuth in browser; subject to Google terms.” | Not hidden proprietary dependency. |
| 4.4 | **Supabase:** same — **off by default** on fdroid **or** on with explicit copy. | Reduces `NonFreeNet` surprise. |

**Exit criterion:** A reviewer can read one screen + README and know **every network destination** the app may use.

---

## Phase 5 — F-Droid build recipe (their infra)

| Step | Action | Why |
|------|--------|-----|
| 5.1 | **`expo prebuild`** (or maintain `android/` in repo) so F-Droid runs **`./gradlew assembleFdroidRelease`** without EAS. | They don’t run `eas build`. |
| 5.2 | Add **`metadata/org.oysterclaim.app.yml`** (exact id TBD) in a small **`fdroid` data repo** or submit to **fdroiddata** — follow [Inclusion How-To](https://f-droid.org/en/docs/Inclusion_How_To/). | Official inclusion path. |
| 5.3 | **`sudo` / `scanignore`:** only if needed for Hermes / RN; document every ignore. | Transparency. |
| 5.4 | **Reproducible builds:** after first green build, follow F-Droid reproducible steps for your RN/Expo stack. | Gold standard, not day one. |

**Exit criterion:** F-Droid **buildserver** produces a signed APK (test merge or your own `fdroid build` CI mirror).

---

## Phase 6 — Branding / package hygiene (can lag Play)

| Step | Action | Why |
|------|--------|-----|
| 6.1 | **`fdroid`** flavor uses **`Oysterclaim`** strings and **`oysterclaim`** scheme only — no **Claimly** in user-visible strings for that flavor. | Fork/rebrand clarity. |
| 6.2 | Native Kotlin **`com.anonymous.claimlynative`** → migrate to **`com.oysterclaim...`** on a **major** version with Play signing plan **or** only rename for **`fdroid`** applicationId first. | Big bang vs staged. |
| 6.3 | **`applicationId` tied to domain you own** — align with **oysterclaim.com** DNS. | Policy guidance. |

**Exit criterion:** F-Droid flavor passes **your** grep for `claimly` / `tryclaimly` in **shipped** resources (allowlist SQL migrations in `supabase/` if not shipped in APK).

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
