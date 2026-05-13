# F-Droid build recipe (Gradle from source)

Phase **5** of [`FDROID_FOSS_ROADMAP.md`](./FDROID_FOSS_ROADMAP.md): build the **`fdroid`** Android flavor **without EAS**, the way F-Droid’s buildserver would.

## What is already in this repo

- **`apps/mobile/android/`** — committed native tree with **`play`** / **`fdroid`** [`productFlavors`](https://developer.android.com/build/build-variants) (`apps/mobile/android/app/build.gradle`).
- **Unsigned fdroid release** — Gradle property **`-PclaimlyUnsignedRelease=true`** (used in CI) for APKs that are not Play-signed.
- **F-Droid channel at bundle time** — set **`EXPO_PUBLIC_BUILD_CHANNEL=fdroid`** so JS config and autolinking match the fdroid flavor (see `apps/mobile/app.config.js`, `react-native.config.js`).
- **Postinstall** — use **`OYSTER_POSTINSTALL_MODE=fdroid`** during **`npm ci`** so the Play-oriented Android patch chain is skipped (see `apps/mobile/scripts/postinstall.cjs`).

## Local / CI build (Ubuntu-style)

From the **repository root** (requires JDK **17**, Android SDK / `ANDROID_HOME`, Node **20+**):

```bash
export EXPO_PUBLIC_BUILD_CHANNEL=fdroid
export OYSTER_POSTINSTALL_MODE=fdroid
npm ci
cd apps/mobile/android
chmod +x gradlew
./gradlew :app:assembleFdroidRelease -PclaimlyUnsignedRelease=true --no-daemon
```

APK output (typical Gradle path):

`apps/mobile/android/app/build/outputs/apk/fdroid/release/`

## fdroiddata merge request

A **starting** F-Droid metadata YAML lives at:

`contrib/fdroid/com.oysterclaim.app.fdroid.yml`

Copy it into **`fdroiddata/metadata/com.oysterclaim.app.fdroid.yml`** (or the name F-Droid maintainers prefer), **pin `commit` to a tag or SHA**, and adjust **`prebuild:`** / **`build:`** after the first **`fdroid build`** / scanner run. See [`contrib/fdroid/README.md`](../contrib/fdroid/README.md).

## `sudo:` / `scanignore:` (Phase 5.3)

- Add **`sudo:`** steps **only** if the official F-Droid build image lacks a tool you truly need and you can justify it in the MR (see [Build Metadata Reference — sudo](https://f-droid.org/en/docs/Build_Metadata_Reference/#sudo)).
- Add **`scanignore:`** entries **only** to silence **documented** false positives from `fdroid scanner` (Hermes bytecode, vendored blobs, etc.). **Do not** blanket-ignore `node_modules` to hide license problems — reviewers will object.

Document every ignore in the MR text and, if it sticks, in this file under a **“Scanner overrides”** subsection.

## Reproducible builds (Phase 5.4)

Treat as **follow-up** after the first **green** listing: see F-Droid’s [Reproducible Builds](https://f-droid.org/en/docs/Reproducible_Builds/) and your RN/Expo/Hermes versions.

## Related

- [Inclusion How-To](https://f-droid.org/en/docs/Inclusion_How_To/)
- [`docs/NETWORK_DESTINATIONS.md`](./NETWORK_DESTINATIONS.md) — network / anti-feature honesty
- [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) — `compile-android-flavors` runs **`assemblePlayDebug`** and attempts **`assembleFdroidRelease`**
