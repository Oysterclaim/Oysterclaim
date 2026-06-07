# Reproducible build environment

F-Droid and third-party builders should use **pinned toolchains**. Two machines following this doc and building the **same git tag** should produce the same APK bytes ([reproducible builds](https://f-droid.org/en/docs/Reproducible_Builds/)). Use **`./scripts/fdroid-reproducible-build.sh`** on Linux/WSL — see **[`REPRODUCIBLE_BUILDS.md`](./REPRODUCIBLE_BUILDS.md)**.

## Pinned toolchain (OysterClaim 1.0.7 / Expo SDK 54)

| Component | Version | Where defined |
|-----------|---------|---------------|
| **Node.js** | **20.x** (CI uses 20) | [`.nvmrc`](../.nvmrc), GitHub Actions |
| **npm** | **10+** | Bundled with Node 20 |
| **JDK** | **21** for fdroid release (F-Droid image + `scripts/fdroid-reproducible-prebuild.sh`); **17** OK for playDebug | F-Droid `sudo:` / GitHub Actions fdroid job |
| **Gradle** | **8.14.3** | [`apps/mobile/android/gradle/wrapper/gradle-wrapper.properties`](../apps/mobile/android/gradle/wrapper/gradle-wrapper.properties) |
| **Android compile SDK** | **35** | Expo root project defaults (`expoLibs` catalog) |
| **Android target SDK** | **35** | Same |
| **Android min SDK** | **29** | `expo-build-properties` in `app.config.js`, `gradle.properties` |
| **Android Build-Tools** | **35.0.0** | Expo defaults |
| **NDK** | **27.1.12297006** | Expo defaults |
| **Kotlin** | **2.0.21** | Expo Gradle plugin |
| **Hermes** | **enabled** | `gradle.properties` `hermesEnabled=true` |
| **Expo SDK** | **~54.0.34** | `apps/mobile/package.json` → lockfile |

Install Node 20:

```bash
nvm install    # reads .nvmrc
```

## Dependency locking (offline-safe `npm ci`)

| Rule | Why |
|------|-----|
| Always **`npm ci`** at repo root | Uses **`package-lock.json`** only; fails if lock out of sync |
| Never **`npm install`** on F-Droid builders | Can resolve new versions from the registry |
| Commit **`package-lock.json`** with every dependency change | Required for reproducibility |

F-Droid **`prebuild:`** should run `npm ci` from the repository root, not `npm install`.

## Android: no mystery downloads in our recipe

| Area | Offline / pinned behavior |
|------|---------------------------|
| **Gradle wrapper** | Fixed URL in `gradle-wrapper.properties` (Gradle 8.14.3 zip). F-Droid infrastructure caches wrapper dists. |
| **Maven dependencies** | Resolved from `google()` / `mavenCentral()` with versions from React Native + Expo catalogs (lock via lockfile + committed native project). |
| **Postinstall (fdroid)** | Set **`OYSTER_POSTINSTALL_MODE=fdroid`** so Play-only **bytecode patch scripts** do not run during `npm ci` (no extra jar compile step). |
| **Gradle dependency metadata** | **`dependenciesInfo { includeInApk = false }`** in `apps/mobile/android/app/build.gradle` (F-Droid reproducible builds). |
| **No `expo prebuild` in recipe** | Native tree is **committed** under `apps/mobile/android/`. |
| **App runtime** | Must not fetch settlement HTML during **compile**; user network is runtime-only. |

Do **not** add Gradle `url 'https://…'` dependencies with floating versions or download tasks in `prebuild` without documenting them for F-Droid reviewers.

## Architectures

Release builds use ABIs from `gradle.properties`:

```
reactNativeArchitectures=armeabi-v7a,arm64-v8a,x86,x86_64
```

Changing this changes APK hashes — keep stable across F-Droid and local release builds.

## Verify locally at a tag

```bash
git checkout v1.0.7
./scripts/fdroid-reproducible-build.sh
```

Compare the unsigned APK with the F-Droid pipeline artifact using `diffoscope`. See [`REPRODUCIBLE_BUILDS.md`](./REPRODUCIBLE_BUILDS.md).

## Related

- [`BUILD.md`](./BUILD.md) — command sequence
- [`RELEASE_TAGS.md`](./RELEASE_TAGS.md) — git tags vs versions
- [`../docs/FDROID_BUILD_RECIPE.md`](../docs/FDROID_BUILD_RECIPE.md)
