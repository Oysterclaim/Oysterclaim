# Release tags (F-Droid)

F-Droid builds from a **pinned git tag**, not floating `main`.

## Version sources of truth

| File | Fields |
|------|--------|
| `apps/mobile/app.config.js` | `expo.version`, `android.versionCode`, `runtimeVersion` |
| `apps/mobile/android/app/build.gradle` | `versionName`, `versionCode` |
| `fdroid/metadata/com.oysterclaim.app.fdroid.yml` | `versionName`, `versionCode`, `commit`, `CurrentVersion*` |

Current line: **1.0.7** (`versionCode` **96**). Tag **`v1.0.7`**.

## Tag workflow

```bash
npm run fdroid:preflight   # must pass first
git tag -a v1.0.7 -m "Release 1.0.7 (F-Droid ready)"
git push origin v1.0.7
```

## fdroiddata `commit` field

```yaml
commit: v1.0.7
```

Or exact SHA: `git rev-list -n 1 v1.0.6`

Never ship fdroiddata with `commit: main` for production.
