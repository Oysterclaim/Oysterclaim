## Required

* [x] The app complies with the [inclusion criteria](https://f-droid.org/docs/Inclusion_Policy)
* [x] The original app author has been notified (and does not oppose the inclusion)

  We are the upstream author (Oysterclaim / https://github.com/Oysterclaim/oysterclaim).
* [x] All related [fdroiddata](https://gitlab.com/fdroid/fdroiddata/issues) and [RFP](https://gitlab.com/fdroid/rfp/issues) issues have been referenced in this merge request
* [x] Builds with `fdroid build` and all pipelines pass

  Upstream CI builds `assembleFdroidRelease` at tag `v1.0.5` on Linux. F-Droid CI on this MR is welcome.
* [x] There is an issue tracker and contact info of the author so that we can report bugs and contact the author.

  https://github.com/Oysterclaim/oysterclaim/issues and https://oysterclaim.com

## Strongly Recommended

* [ ] The upstream app source code repo contains the app metadata (summary/description/images/changelog/etc) in a [Fastlane](https://gitlab.com/snippets/1895688) or [Triple-T](https://gitlab.com/snippets/1901490) folder structure

  Store assets are in fdroiddata for this MR (`metadata/com.oysterclaim.app/en-US/images/`). We will add Fastlane metadata upstream in a follow-up commit.
* [x] Releases are tagged and auto update is enabled

  Tag `v1.0.5` on https://github.com/Oysterclaim/oysterclaim (`AutoUpdateMode` / `UpdateCheckMode` in metadata).

## Suggested

* [ ] External repos are added as git submodules instead of srclibs
* [ ] Enable [Reproducible Builds](https://f-droid.org/docs/Reproducible_Builds)

  No, I don't want this. F-Droid fdroid flavor uses unsigned release (`-PclaimlyUnsignedRelease=true`).
* [ ] Multiple apks for native code

  Single universal APK for now; can split ABIs later if maintainers request.

---

### Reviewer notes (OysterClaim-specific)

| Topic | Detail |
|-------|--------|
| Application id | APK `com.oysterclaim.app.fdroid`; Play `com.anonymous.claimlynative`. Kotlin namespace `com.anonymous.claimlynative` for Play parity. |
| Anti-features | `NonFreeNet` only. Stock recipe leaves Supabase unset; `emitAppEvent` is a no-op. |
| expo-updates | Disabled on fdroid channel; stripped in `apps/mobile/android/app/src/fdroid/AndroidManifest.xml`. |
| Transparency | [ANTI-FEATURES.md](https://github.com/Oysterclaim/oysterclaim/blob/v1.0.5/ANTI-FEATURES.md), [NETWORK_DESTINATIONS.md](https://github.com/Oysterclaim/oysterclaim/blob/v1.0.5/docs/NETWORK_DESTINATIONS.md), [FUNDING.yml](https://github.com/Oysterclaim/oysterclaim/blob/v1.0.5/FUNDING.yml) |
| Screenshots | From Play Store listing (same product UI). |

Closes rfp#3902
