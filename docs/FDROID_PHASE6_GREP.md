# Phase 6 — `claimly` / `tryclaimly` string audit (fdroid)

After a **`fdroid`** JS bundle (`EXPO_PUBLIC_BUILD_CHANNEL=fdroid`), expect **no user-visible** “Claimly” branding. Run from repo root:

```bash
rg -n "Claimly|claimly\\.com|claimly://" src --glob "*.tsx" --glob "*.ts"
```

## Intentional non-UI matches (do not “fix” blindly)

| Location | Why it stays |
|----------|----------------|
| **`src/lib/adminContact.ts`** — `INTERNAL_BLOCKLIST` includes `claimly.com` | Blocklist logic, not displayed copy. |
| **`src/lib/oauthAppBranding.ts`** — `claimly://` on **Play** only | Legacy OAuth return URL for existing Supabase/Google redirect registrations. **F-Droid** uses `oysterclaim://auth/callback`. |
| **Storage keys** (`claimly_*` in `src/storage/`, etc.) | On-disk keys; changing them would orphan user data (do only with a migration plan). |
| **`src/hooks/useAndroidNotificationSignals.ts`** — `ClaimlyNotificationListener`, `ClaimlyNotificationEvent` | Must match **Kotlin/Java** native module name until the Android side is renamed in a coordinated change. |

## OAuth / Supabase / Google console

For **fdroid** builds, configure allowed redirect URIs to accept **`oysterclaim://auth/callback`** (and your hosted `https://oysterclaim.com/...` URLs). **Play** can keep **`claimly://`** until you migrate consoles.
