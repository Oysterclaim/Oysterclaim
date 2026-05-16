# F-Droid build recipe (from source only)

F-Droid **must** compile this app on their build servers from a **git checkout**. Do **not** submit pre-built APKs or rely on EAS/Play signing for the F-Droid listing.

## Requirements

| Tool | Version |
|------|---------|
| Node.js | 20+ |
| npm | 10+ (use `npm ci` at repo root) |
| JDK | 17 (Temurin recommended) |
| Android SDK | API levels per `apps/mobile/android/build.gradle` (`ANDROID_HOME` set) |

## Environment (fdroid flavor)

```bash
export EXPO_PUBLIC_BUILD_CHANNEL=fdroid
export OYSTER_POSTINSTALL_MODE=fdroid
```

- **`EXPO_PUBLIC_BUILD_CHANNEL=fdroid`** — disables Expo OTA updates autolinking on Android and matches fdroid JS config (`apps/mobile/app.config.js`, `react-native.config.js`).
- **`OYSTER_POSTINSTALL_MODE=fdroid`** — skips Play-oriented `node_modules` bytecode patch scripts during `npm ci` (see `apps/mobile/scripts/postinstall.cjs`).

Optional: leave `EXPO_PUBLIC_SUPABASE_*` unset for a fully offline-catalog build, or set them at build time if your F-Droid recipe ships a specific Supabase project (document in `ANTI-FEATURES.md`).

## Exact commands (production APK)

From the **repository root**:

```bash
export EXPO_PUBLIC_BUILD_CHANNEL=fdroid
export OYSTER_POSTINSTALL_MODE=fdroid
npm ci
cd apps/mobile/android
chmod +x gradlew
./gradlew :app:assembleFdroidRelease -PclaimlyUnsignedRelease=true --no-daemon
```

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

GitHub Actions runs `assemblePlayDebug` and attempts `assembleFdroidRelease` — see `.github/workflows/ci.yml`.

## What we do **not** use for F-Droid

| Pipeline | Used for F-Droid? |
|----------|-------------------|
| EAS Build (`eas build`) | **No** |
| Prebuilt APK upload | **No** |
| `expo prebuild` on F-Droid builders | **No** (native `apps/mobile/android/` is committed) |
| Play App Signing | **No** (unsigned fdroid release + F-Droid signing) |

## fdroiddata metadata

Copy [`metadata/com.oysterclaim.app.fdroid.yml`](./metadata/com.oysterclaim.app.fdroid.yml) into [fdroiddata](https://gitlab.com/fdroid/fdroiddata) and **pin `commit`** to a release tag or SHA.

## Related docs

- [`../ANTI-FEATURES.md`](../ANTI-FEATURES.md) — network + anti-feature disclosure
- [`../docs/NETWORK_DESTINATIONS.md`](../docs/NETWORK_DESTINATIONS.md) — destination classes
- [`../docs/FDROID_BUILD_RECIPE.md`](../docs/FDROID_BUILD_RECIPE.md) — extended notes and scanner overrides
