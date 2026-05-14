# Bundled assets (provenance)

Phase **3.4** of [`FDROID_FOSS_ROADMAP.md`](./FDROID_FOSS_ROADMAP.md): where shipped images and icons live and how they relate to licensing.

## Application icons and splash

Shipped PNGs live under **repo root** [`assets/`](../assets/) (e.g. `oyster-app-icon.png`, `oyster-adaptive-icon.png`, `oyster-favicon.png`). **`apps/mobile/app.config.js`** references them via **`../../assets/...`** so EAS / Gradle (project root `apps/mobile`) resolve the real files. Same artwork is **GPL-3.0-only** (see root [`LICENSE`](../LICENSE)). Replace or extend these files if you add third-party stock art with its own license file.

## Legacy / marketing images

Older PNGs/JPEGs under repo roots such as **`logos/`**, **`pictures/`**, **`problem-art/`**, or **`.expo-web-test/`** may include historical marketing captures. Before an F-Droid submission, confirm each file you **ship in the APK** is either original, correctly licensed stock, or removed. Non-shipped paths can remain for local tooling only.

## Fonts

No custom font binaries are vendored in the mobile workspace `package.json` dependency list at Phase 3; the app uses system fonts unless you add `@expo-google-fonts/*` or similar later (update this doc if you do).
