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

Use the **full 40-character git commit hash**, not a tag or branch name:

```yaml
commit: f47452277ecf58230402943d74745c2523787f71
```

Resolve from a release tag when updating metadata:

```bash
git rev-parse v1.0.7^{commit}
```

Never ship fdroiddata with `commit: main` or `commit: v1.0.7` for production.
