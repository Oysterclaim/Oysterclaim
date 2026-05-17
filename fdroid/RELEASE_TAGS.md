# Release tags (F-Droid)

F-Droid builds from a **pinned git tag or commit**, not from floating `main`.

## Version sources of truth

Keep these aligned before every store / F-Droid release:

| File | Fields |
|------|--------|
| `apps/mobile/app.config.js` | `expo.version`, `android.versionCode` |
| `apps/mobile/android/app/build.gradle` | `versionName`, `versionCode` |
| `fdroid/metadata/com.oysterclaim.app.fdroid.yml` | `versionName`, `versionCode`, `commit` |

Current F-Droid release line: **1.0.5** (`versionCode` **33**). Tag **`v1.0.4`** is obsolete for F-Droid (predates committed native Android tree).

## Tag workflow

After bumping versions and merging to `main`:

```bash
# From repository root — tag must match expo.version (prefix v)
git tag -a v1.0.5 -m "Release version 1.0.5 (F-Droid ready)"
git push origin v1.0.5
```

Rules:

- Tag name **`v{version}`** matches `expo.version` in `app.config.js` (e.g. `1.0.4` → `v1.0.4`).
- Use **annotated** tags (`-a`) so F-Droid / humans see release messages.
- Update fdroiddata **`commit:`** to the tag SHA (or the tag name if your metadata uses `tag:`).

## fdroiddata `commit` field

In `fdroid/metadata/com.oysterclaim.app.fdroid.yml`:

```yaml
commit: v1.0.5
```

Or pin the exact SHA:

```bash
git rev-list -n 1 v1.0.5
```

Never ship fdroiddata with `commit: main` for production releases.

## Checklist

- [ ] `versionName` / `versionCode` bumped in app.config + `build.gradle`
- [ ] `fdroid/metadata/...yml` updated
- [ ] Tag `vX.Y.Z` pushed to GitHub
- [ ] Local F-Droid recipe build succeeds at that tag (see [`BUILD.md`](./BUILD.md))
