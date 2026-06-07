## Required

* [x] The app complies with the [inclusion criteria](https://f-droid.org/docs/Inclusion_Policy)
* [x] The original app author has been notified (and does not oppose the inclusion)

  Upstream author: https://github.com/Oysterclaim/oysterclaim
* [x] All related [fdroiddata](https://gitlab.com/fdroid/fdroiddata/issues) and [RFP](https://gitlab.com/fdroid/rfp/issues) issues have been referenced in this merge request
* [x] Builds with `fdroid build` and all pipelines pass
* [x] There is an issue tracker and contact info of the author so that we can report bugs and contact the author.

## Strongly Recommended

* [x] The upstream app source code repo contains the app metadata in a [Fastlane](https://gitlab.com/snippets/1895688) folder structure

  `fastlane/metadata/android/en-US/` on tag `v1.0.7`.
* [x] Releases are tagged and auto update is enabled

## Suggested

* [ ] External repos are added as git submodules instead of srclibs
* [x] Enable [Reproducible Builds](https://f-droid.org/docs/Reproducible_Builds)

  Yes — `scripts/fdroid-reproducible-prebuild.sh` at the release tag (npm ci, SOURCE_DATE_EPOCH, JDK 21, pinned ABIs, applicationId rewrite), `dependenciesInfo` disabled, ArtProfile off, `org.gradle.caching=false`. Upstream: `fdroid/REPRODUCIBLE_BUILDS.md`.
* [ ] Multiple apks for native code

---

Closes rfp#3902
