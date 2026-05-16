# F-Droid metadata template (upstream)

These files are **not** consumed by GitHub Actions directly. They are a **convenience copy** for opening a merge request to **`https://gitlab.com/fdroid/fdroiddata`**.

| File | Purpose |
|------|--------|
| [`com.oysterclaim.app.fdroid.yml`](./com.oysterclaim.app.fdroid.yml) | Starting **Build Metadata** for package id **`com.oysterclaim.app.fdroid`**. |

Process:

1. Read [`fdroid/BUILD.md`](../../fdroid/BUILD.md) (canonical) or [`docs/FDROID_BUILD_RECIPE.md`](../../docs/FDROID_BUILD_RECIPE.md) and confirm a **local** `assembleFdroidRelease` matches what you will encode in **`prebuild:`**.
2. Fork / branch **fdroiddata**, copy this YAML into `metadata/com.oysterclaim.app.fdroid.yml`.
3. Set **`commit`** to a **pinned tag or SHA** (not floating `main` for production releases).
4. Align **`versionName`** / **`versionCode`** with `apps/mobile/app.config.js` (`expo.version` / `android.versionCode`).
5. Open an MR and respond to [Inclusion Policy](https://f-droid.org/en/docs/Inclusion_Policy/) / scanner feedback.

Anti-features and network disclosure: [`ANTI-FEATURES.md`](../../ANTI-FEATURES.md), [`docs/NETWORK_DESTINATIONS.md`](../../docs/NETWORK_DESTINATIONS.md), [`docs/PROPRIETARY_SDK_AUDIT.md`](../../docs/PROPRIETARY_SDK_AUDIT.md).
