## Summary

Add **OysterClaim** (`com.oysterclaim.app`) — GPL-3.0-only class action settlement browser and claim tracker.

- **Upstream:** https://github.com/Oysterclaim/oysterclaim  
- **Release pin:** tag `v1.0.5` (`versionCode` 33)  
- **Build:** `fdroid` flavor, unsigned release (`-PclaimlyUnsignedRelease=true`)  
- **Anti-features:** `NonFreeNet` only (stock recipe leaves Supabase unset → no `app_events` telemetry)

## Transparency

- [ANTI-FEATURES.md](https://github.com/Oysterclaim/oysterclaim/blob/v1.0.5/ANTI-FEATURES.md)
- [NETWORK_DESTINATIONS.md](https://github.com/Oysterclaim/oysterclaim/blob/v1.0.5/docs/NETWORK_DESTINATIONS.md)
- [Inclusion policy checklist](https://github.com/Oysterclaim/oysterclaim/blob/v1.0.5/docs/FDROID_INCLUSION_POLICY_CHECKLIST.md)
- [FUNDING.yml](https://github.com/Oysterclaim/oysterclaim/blob/v1.0.5/FUNDING.yml) — donation URL matches in-app link

## Notes for reviewers

| Topic | Detail |
|-------|--------|
| **Application id** | F-Droid APK: `com.oysterclaim.app.fdroid`. Play Store uses `com.anonymous.claimlynative` (existing installs). Kotlin `namespace` remains `com.anonymous.claimlynative` for Play parity. |
| **expo-updates** | Disabled on fdroid channel; stripped from fdroid manifest. |
| **Screenshots** | From Play Store listing (same UI); fdroid build is materially the same product surface. |
| **Donations** | Optional link to https://oysterclaim.com/support — verifiable via `FUNDING.yml`. |

## Test plan

- [ ] `fdroid build com.oysterclaim.app` succeeds at pinned commit  
- [ ] APK installs; no Expo OTA metadata in fdroid flavor manifest  
- [ ] App runs without `EXPO_PUBLIC_SUPABASE_*` (offline catalog mode)
