# F-Droid packaging (upstream)

| File | Purpose |
|------|---------|
| [`BUILD.md`](./BUILD.md) | **Exact** terminal commands to compile the fdroid APK from source |
| [`ENVIRONMENT.md`](./ENVIRONMENT.md) | Pinned Node / JDK / SDK / NDK + offline / lockfile rules |
| [`RELEASE_TAGS.md`](./RELEASE_TAGS.md) | Git tags must match `expo.version` |
| [`metadata/com.oysterclaim.app.fdroid.yml`](./metadata/com.oysterclaim.app.fdroid.yml) | Starting fdroiddata merge-request template |

Transparency for reviewers:

- [`../ANTI-FEATURES.md`](../ANTI-FEATURES.md)
- [`../docs/PROPRIETARY_SDK_AUDIT.md`](../docs/PROPRIETARY_SDK_AUDIT.md)

Legacy copy also lives under `contrib/fdroid/`; prefer this `fdroid/` directory for new MRs.
