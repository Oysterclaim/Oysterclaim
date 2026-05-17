# F-Droid submission readiness (do not open MR until you intend to)

This repo is prepared for a smooth **fdroiddata** merge request. **Do not submit** until you deliberately choose to.

## Release line for F-Droid

| Item | Value |
|------|--------|
| App version | **1.0.5** |
| `versionCode` | **33** |
| Git tag | **`v1.0.5`** (must include full `apps/mobile/android/` tree) |
| Package id (fdroid flavor) | `com.oysterclaim.app.fdroid` |
| fdroiddata app id | `com.oysterclaim.app` |

**Do not use tag `v1.0.4` for F-Droid** — it predates the committed native Android project.

## Preflight (run locally before any MR)

```bash
npm ci
npm run fdroid:preflight
```

On Linux (or CI), also confirm the release APK:

```bash
export EXPO_PUBLIC_BUILD_CHANNEL=fdroid OYSTER_POSTINSTALL_MODE=fdroid
npm ci
cd apps/mobile/android
./gradlew :app:assembleFdroidRelease -PclaimlyUnsignedRelease=true --no-daemon
```

Windows: use WSL2 or a short path (`C:\oyster\`) — see [`BUILD.md`](./BUILD.md).

## CI must be green

- `validate` — `npm ci`, ESLint, `fdroid lint`
- `compile-android-flavors` — `assemblePlayDebug` + `assembleFdroidRelease` (unsigned)

## When you are ready to submit (later)

1. Push tag **`v1.0.5`** to GitHub.
2. Copy [`metadata/com.oysterclaim.app.fdroid.yml`](./metadata/com.oysterclaim.app.fdroid.yml) → fdroiddata `metadata/com.oysterclaim.app.yml`.
3. Set **`commit: v1.0.5`** (or exact SHA from `git rev-list -n 1 v1.0.5`).
4. Add **screenshots** under fdroiddata `metadata/com.oysterclaim.app/en-US/images/` (phone + feature graphic if required).
5. Open GitLab MR on [fdroiddata](https://gitlab.com/fdroid/fdroiddata) with links to:
   - [`ANTI-FEATURES.md`](../ANTI-FEATURES.md)
   - [`docs/NETWORK_DESTINATIONS.md`](../docs/NETWORK_DESTINATIONS.md)
   - [`docs/FDROID_INCLUSION_POLICY_CHECKLIST.md`](../docs/FDROID_INCLUSION_POLICY_CHECKLIST.md)
6. Answer reviewer questions (Kotlin namespace `com.anonymous.claimlynative` vs fdroid id, optional Supabase at build time, no default `Tracking` anti-feature when Supabase unset).

## Anti-features (stock recipe)

| Label | Why |
|-------|-----|
| **NonFreeNet** | User-opened settlement HTTPS sites; optional packager-configured Supabase / oysterclaim.com links. |
| **Tracking** | **Not** declared — default fdroid build leaves `EXPO_PUBLIC_SUPABASE_*` unset; `emitAppEvent` is a no-op. Add **Tracking** only if you ship a build with Supabase configured. |

## Donations

[`FUNDING.yml`](../FUNDING.yml) matches in-app donation URL (`https://oysterclaim.com/support`).

## Store assets (capture before MR)

Place PNGs in fdroiddata (not required in this upstream repo):

- `phoneScreenshots/` — 2+ screenshots of browse / claims / filing flow
- `featureGraphic.png` — 1024×500 (if requested by reviewers)

Capture from a **fdroidRelease** build or dev client with `EXPO_PUBLIC_BUILD_CHANNEL=fdroid`.
