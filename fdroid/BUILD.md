# F-Droid build recipe (from source only)

F-Droid **must** compile this app on their build servers from a **git checkout**. Do **not** submit pre-built APKs or rely on EAS/Play signing for the F-Droid listing.

## Requirements

See **[`ENVIRONMENT.md`](./ENVIRONMENT.md)** for pinned Node / JDK / Android SDK / NDK / Gradle versions and reproducibility rules.

| Tool | Version |
|------|---------|
| Node.js | **20.x** (see [`.nvmrc`](../.nvmrc)) |
| npm | **10+** — use **`npm ci`** only (lockfile required) |
| JDK | **21** for fdroid release (matches F-Droid); **17** for playDebug |
| Gradle | **8.14.3** (wrapper) |
| Android SDK | compile/target **35**, min **29**, NDK **27.1.12297006** |

## Environment (fdroid flavor)

```bash
export EXPO_PUBLIC_BUILD_CHANNEL=fdroid
export OYSTER_POSTINSTALL_MODE=fdroid
```

- **`EXPO_PUBLIC_BUILD_CHANNEL=fdroid`** — disables Expo OTA updates autolinking on Android and matches fdroid JS config (`apps/mobile/app.config.js`, `react-native.config.js`).
- **`OYSTER_POSTINSTALL_MODE=fdroid`** — skips Play-oriented `node_modules` bytecode patch scripts during `npm ci` (see `apps/mobile/scripts/postinstall.cjs`).

Optional: leave all `EXPO_PUBLIC_*` backend vars unset for a fully local-catalog build (stock F-Droid recipe). Document any packager overrides in `ANTI-FEATURES.md`.

## Exact commands (production APK)

From the **repository root** (Linux or WSL2):

```bash
./scripts/fdroid-reproducible-build.sh
```

This runs the same prebuild F-Droid uses (`scripts/fdroid-reproducible-prebuild.sh`) then `assembleFdroidRelease`.

**Output (typical):**  
`apps/mobile/android/app/build/outputs/apk/fdroid/release/app-fdroid-release-unsigned.apk`

## Debug / CI compile (faster sanity check)

```bash
export EXPO_PUBLIC_BUILD_CHANNEL=fdroid
export OYSTER_POSTINSTALL_MODE=fdroid
npm ci
cd apps/mobile/android
./gradlew :app:assembleFdroidDebug --no-daemon
```

GitHub Actions runs `assemblePlayDebug` and `assembleFdroidRelease` — see `.github/workflows/ci.yml`.

Validate F-Droid metadata locally:

```bash
pip install fdroidserver
npm run fdroid:lint
```

## Windows note (local preflight)

If `./gradlew :app:assembleFdroidRelease` fails with **“Filename longer than 260 characters”**, that is a Windows path-length limit under deep folders like `Downloads\claimly-native\...`. F-Droid builders use Linux and are not affected. For a local APK on Windows, clone to a short path (e.g. `C:\oyster\`), use WSL2, or enable Windows long paths, then rerun the commands above.

## What we do **not** use for F-Droid

| Pipeline | Used for F-Droid? |
|----------|-------------------|
| EAS Build (`eas build`) | **No** |
| Prebuilt APK upload | **No** |
| `expo prebuild` on F-Droid builders | **No** (native `apps/mobile/android/` is committed) |
| Play App Signing | **No** (unsigned fdroid release + F-Droid signing) |

## Git release tags

F-Droid must build a **tag**, not `main`. See **[`RELEASE_TAGS.md`](./RELEASE_TAGS.md)**.

```bash
git tag -a v1.0.5 -m "Release version 1.0.5"
git push origin v1.0.5
```

Tag **`v1.0.5`** must match `expo.version` in `apps/mobile/app.config.js`. See [`SUBMISSION_READY.md`](./SUBMISSION_READY.md) before opening fdroiddata.

## fdroiddata metadata

Copy [`metadata/com.oysterclaim.app.fdroid.yml`](./metadata/com.oysterclaim.app.fdroid.yml) into [fdroiddata](https://gitlab.com/fdroid/fdroiddata) and set **`commit:`** to the full 40-character SHA (see [`RELEASE_TAGS.md`](./RELEASE_TAGS.md)).

## Related docs

- [`../ANTI-FEATURES.md`](../ANTI-FEATURES.md) — network + anti-feature disclosure
- [`../docs/NETWORK_DESTINATIONS.md`](../docs/NETWORK_DESTINATIONS.md) — destination classes
- [`../docs/FDROID_BUILD_RECIPE.md`](../docs/FDROID_BUILD_RECIPE.md) — extended notes and scanner overrides
