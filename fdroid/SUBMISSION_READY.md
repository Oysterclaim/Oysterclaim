# F-Droid submission readiness

Upstream: https://github.com/Oysterclaim/oysterclaim

## Release line (pin everything to this)

| Item | Value |
|------|--------|
| App version | **1.0.7** |
| `versionCode` | **96** |
| Git tag | **`v1.0.7`** (must include full `apps/mobile/android/` tree) |
| fdroiddata ApplicationId | `com.oysterclaim.app` |
| Play package (separate) | `com.anonymous.claimlynative` |

## One-pass preflight (run before tag + MR)

```bash
npm ci
npm run fdroid:preflight
```

Linux / WSL (reproducible recipe — must match F-Droid):

```bash
./scripts/fdroid-reproducible-build.sh
```

See [`REPRODUCIBLE_BUILDS.md`](./REPRODUCIBLE_BUILDS.md).

Windows: use WSL2 or clone to a short path — see [`BUILD.md`](./BUILD.md).

## CI must be green

- `validate` — ESLint + `fdroid:lint`
- `compile-android-flavors` — `assembleFdroidRelease` (unsigned)

## Tag + push (required before MR)

```bash
git tag -a v1.0.7 -m "Release 1.0.7 (F-Droid)"
git push origin v1.0.7
```

## Open fdroiddata MR

1. `pip install fdroidserver` (for local lint)
2. `python scripts/download-play-screenshots.py` (optional refresh)
3. `python scripts/prepare-fdroiddata-mr.py` → copies `fdroid/metadata/com.oysterclaim.app.fdroid.yml` + screenshots
4. Push branch `add-com.oysterclaim.app` to your GitLab fork — see [`fdroiddata-mr/PUSH_AND_OPEN_MR.md`](./fdroiddata-mr/PUSH_AND_OPEN_MR.md)
5. Paste [`fdroiddata-mr/MR_DESCRIPTION.md`](./fdroiddata-mr/MR_DESCRIPTION.md)

## Anti-features (stock recipe)

| Label | Why |
|-------|-----|
| **NonFreeNet** | User-opened settlement HTTPS; optional oysterclaim.com links |
| **Tracking** | **Not** declared — no analytics SDKs or cloud telemetry in the stock fdroid recipe |

## Reproducible builds

- **`scripts/fdroid-reproducible-prebuild.sh`** — single prebuild used by metadata, CI, and local verify
- **`scripts/fdroid-reproducible-build.sh`** — full unsigned fdroid APK
- Pinned Node **20.19.4**, JDK **21**, `SOURCE_DATE_EPOCH`, ABIs `armeabi-v7a,arm64-v8a`
- `dependenciesInfo { includeInApk = false }`, ArtProfile disabled, `org.gradle.caching=false`
- After pushing upstream, **move tag `v1.0.7`** to the commit that includes these scripts (metadata `prebuild:` calls the script at the tag)

## Reviewer packet

- [`ANTI-FEATURES.md`](../ANTI-FEATURES.md)
- [`docs/NETWORK_DESTINATIONS.md`](../docs/NETWORK_DESTINATIONS.md)
- [`docs/FDROID_INCLUSION_POLICY_CHECKLIST.md`](../docs/FDROID_INCLUSION_POLICY_CHECKLIST.md)
