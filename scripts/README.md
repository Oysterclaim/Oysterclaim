# scripts

## `android/`

Postinstall and release-hardening patches for the Expo / React Native Android build. Invoked automatically from `apps/mobile` via `scripts/postinstall.cjs`.

Do not move these into `tools/` — they must stay on the path expected by the mobile workspace.
