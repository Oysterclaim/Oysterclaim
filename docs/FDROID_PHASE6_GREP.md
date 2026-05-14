# Phase 6 — `claimly` / `tryclaimly` string audit (fdroid)

After a **`fdroid`** JS bundle (`EXPO_PUBLIC_BUILD_CHANNEL=fdroid`), expect **no user-visible** “Claimly” branding. Run from repo root:

```bash
rg -n "Claimly|claimly\\.com|claimly://" src --glob "*.tsx" --glob "*.ts"
```

## Intentional non-UI matches (do not “fix” blindly)

| Location | Why it stays |
|----------|----------------|
| **`src/lib/adminContact.ts`** — `INTERNAL_BLOCKLIST` includes `claimly.com` | Blocklist logic, not displayed copy. |
| **`src/lib/trustedAuthRedirect.ts`** — `claimly:` / `oysterclaim:` / `https://oysterclaim.com/...` | Allowlist for **optional** Supabase auth deep links (e.g. recovery). No separate OAuth branding module in-app. |
| **Storage keys** (`claimly_*` in `src/storage/`, etc.) | On-disk keys; changing them would orphan user data (do only with a migration plan). |
| **`src/hooks/useAndroidNotificationSignals.ts`** — `ClaimlyNotificationListener`, `ClaimlyNotificationEvent` | Must match **Kotlin/Java** native module name until the Android side is renamed in a coordinated change. |

## Supabase console (optional deep links)

If you point Supabase auth redirects at the app, allow **`claimly://`**, **`oysterclaim://`**, and hosted **`https://oysterclaim.com/...`** URLs as needed. The app no longer ships in-browser Google account or Gmail OAuth from `src/`.
