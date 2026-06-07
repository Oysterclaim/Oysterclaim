## Required

* [x] The app complies with the [inclusion criteria](https://f-droid.org/docs/Inclusion_Policy)
* [x] The original app author has been notified (and does not oppose the inclusion)

  We are the upstream author: https://github.com/Oysterclaim/oysterclaim
* [x] All related [fdroiddata](https://gitlab.com/fdroid/fdroiddata/issues) and [RFP](https://gitlab.com/fdroid/rfp/issues) issues have been referenced in this merge request
* [x] Builds with `fdroid build` and all pipelines pass

  Upstream CI builds `assembleFdroidRelease` at tag `v1.0.7` on Linux. F-Droid CI on this MR is welcome.
* [x] There is an issue tracker and contact info of the author so that we can report bugs and contact the author.

  https://github.com/Oysterclaim/oysterclaim/issues and https://oysterclaim.com

## Strongly Recommended

* [x] The upstream app source code repo contains the app metadata (summary/description/images/changelog/etc) in a [Fastlane](https://gitlab.com/snippets/1895688) or [Triple-T](https://gitlab.com/snippets/1901490) folder structure

  `fastlane/metadata/android/en-US/` on tag `v1.0.7` (`short_description.txt`, `full_description.txt`, `title.txt`, phone screenshots). No Summary/Description in this yml; pulled from upstream Fastlane per reviewer request.
* [x] Releases are tagged and auto update is enabled

  Tag `v1.0.7` on https://github.com/Oysterclaim/oysterclaim (`AutoUpdateMode: Version`, `UpdateCheckMode: Tags` in metadata).

## Suggested

* [ ] External repos are added as git submodules instead of srclibs

  No - single upstream git repo; no srclibs or submodules needed.
* [x] Enable [Reproducible Builds](https://f-droid.org/docs/Reproducible_Builds)

  Yes - `scripts/fdroid-reproducible-prebuild.sh` at tag `v1.0.7` (npm ci, SOURCE_DATE_EPOCH, JDK 21, pinned ABIs, applicationId rewrite), dependenciesInfo disabled, ArtProfile off, org.gradle.caching=false. Unsigned fdroid release via `-PclaimlyUnsignedRelease=true`; F-Droid signs the published APK. Upstream: `fdroid/REPRODUCIBLE_BUILDS.md`.
* [ ] Multiple apks for native code

  Single universal APK (`armeabi-v7a` + `arm64-v8a`) for now; can split ABIs later if maintainers request.

---

### Reviewer notes (OysterClaim-specific)

| Topic | Detail |
|-------|--------|
| Application id | APK `com.oysterclaim.app` (prebuild rewrites fdroid flavor from `.fdroid`); Play `com.anonymous.claimlynative`. Kotlin namespace `com.anonymous.claimlynative` for Play parity. |
| Anti-features | `NonFreeNet` only. Stock recipe leaves Supabase unset; no analytics SDKs. |
| expo-updates | Disabled on fdroid channel; stripped in `apps/mobile/android/app/src/fdroid/AndroidManifest.xml`. |
| Transparency | [ANTI-FEATURES.md](https://github.com/Oysterclaim/oysterclaim/blob/v1.0.7/ANTI-FEATURES.md), [NETWORK_DESTINATIONS.md](https://github.com/Oysterclaim/oysterclaim/blob/v1.0.7/docs/NETWORK_DESTINATIONS.md), [FUNDING.yml](https://github.com/Oysterclaim/oysterclaim/blob/v1.0.7/FUNDING.yml) |
| Screenshots | From Play Store listing (same product UI). |

Closes rfp#3902
