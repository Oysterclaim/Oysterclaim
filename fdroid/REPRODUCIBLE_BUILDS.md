# Reproducible builds

**Yes — you can get reproducible builds.** F-Droid verifies that the APK their builders produce matches what anyone else gets from the same git tag and recipe. That is already the goal of this repo’s fdroid metadata; full byte-identical verification is the step **after** the first green `fdroid build`.

## What “reproducible” means on F-Droid

1. **F-Droid builds** your app from the pinned tag (`v1.0.7`) using `metadata/com.oysterclaim.app.yml`.
2. **You (or anyone)** run the **same** prebuild + Gradle steps on Linux with the **same** toolchain.
3. The two **unsigned** APKs should be identical (compare with [diffoscope](https://diffoscope.org/) or `fdroidserver` tooling).
4. Optionally, you publish a **signed** release APK via `Binaries:` in metadata so F-Droid publishes your signature after verification ([docs](https://f-droid.org/en/docs/Reproducible_Builds/)).

## Single source of truth

All F-Droid prebuild mutations live in one script:

```bash
./scripts/fdroid-reproducible-prebuild.sh   # npm ci + JDK 21 sed + ABI pin + applicationId rewrite
./scripts/fdroid-reproducible-build.sh      # prebuild + assembleFdroidRelease
```

Metadata `prebuild:` calls that script so CI, local Linux, and F-Droid never drift.

## Pinned environment (must match)

| Input | Value |
|-------|--------|
| OS | **Linux** (F-Droid builders; use WSL2 locally on Windows) |
| Node | **20.19.4** (metadata `sudo:` on F-Droid; Node 20 locally) |
| JDK | **21** (F-Droid image; CI uses 21 for fdroid job) |
| npm | **`npm ci`** only |
| ABIs | `armeabi-v7a,arm64-v8a` |
| Postinstall | `OYSTER_POSTINSTALL_MODE=fdroid` (no Play JAR patches) |
| Gradle | `org.gradle.caching=false`, `org.gradle.parallel=false` |
| APK metadata | `dependenciesInfo { includeInApk = false }` in `app/build.gradle` |
| Timestamps | `SOURCE_DATE_EPOCH` from git commit time (set in prebuild script) |

## Verify locally (after F-Droid pipeline is green)

1. Check out the release tag: `git checkout v1.0.7`
2. On **Linux** or **WSL2** with JDK **21** and Node **20**:
   ```bash
   ./scripts/fdroid-reproducible-build.sh
   ```
3. Download the unsigned APK from the F-Droid fork pipeline artifact (or `fdroid build` output).
4. Compare:
   ```bash
   diffoscope fdroid-build.apk local-build.apk
   ```
5. Fix any reported differences in source or recipe, tag a new release if needed.

## Optional: developer-signed `Binaries:`

After unsigned builds match, you can let F-Droid publish **your** signature:

1. Sign the unsigned fdroid APK with `apksigner` (not `jarsigner` alone for v2/v3).
2. Attach it to a GitHub Release for the tag.
3. Add to metadata:
   ```yaml
   Builds:
     - versionName: 1.0.7
       ...
       binary: https://github.com/Oysterclaim/oysterclaim/releases/download/v1.0.7/app-fdroid-release.apk
   AllowedAPKSigningKeys: <sha256 of your signing cert>
   ```

F-Droid then runs `fdroid publish` and only ships your APK if it matches their rebuild.

## Known RN/Expo caveats (already mitigated)

| Risk | Mitigation |
|------|------------|
| Play `postinstall` JAR patches | Skipped with `OYSTER_POSTINSTALL_MODE=fdroid` |
| Four ABIs vs two | Prebuild pins `armeabi-v7a,arm64-v8a` |
| Gradle dependency metadata in APK | `includeInApk = false` |
| Non-deterministic baseline profiles | ArtProfile tasks disabled in `app/build.gradle` |
| JDK 17 vs 21 bytecode | Prebuild bumps RN Gradle plugin to JVM 21 |

NDK `.so` hashes can still differ if SDK/NDK paths differ between machines; F-Droid and your verify build should both use the same Linux builder image or matching NDK **27.1.12297006**.

## Related

- [`ENVIRONMENT.md`](./ENVIRONMENT.md) — toolchain table
- [`BUILD.md`](./BUILD.md) — quick build commands
- [`SUBMISSION_READY.md`](./SUBMISSION_READY.md) — release checklist
