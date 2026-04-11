# Claimly MVP Launch Gate Report

Date: 2026-02-21  
Status: CONDITIONAL GO (email/password MVP scope)

## 1. Decision

1. Public full-feature launch (Google/Gmail/Stripe enabled): **NO-GO**.
2. Current scoped MVP launch (email/password + claim queue/run + profile/vault): **GO**, with post-launch P0 ops follow-up.

## 2. Gate Summary

1. Build/Type Safety: **PASS**
- `npx tsc --noEmit` passed.

2. Dependency/Expo Compatibility: **PASS**
- `npx expo install --check` passed (dependencies up to date).
- `npx expo-doctor` passed (17/17 checks).
- Resolved by:
  - pinning Expo-compatible versions in `package.json`
  - consolidating config into `app.config.js` and removing `app.json`

3. Authentication Readiness: **PASS (scoped)**
- Email/password auth available and functional.
- OAuth hardening added (state/nonce/flow validation + secure callback handling).

4. Monetization/Gmail Readiness: **INTENTIONALLY DISABLED**
- `ENABLE_GMAIL_OAUTH = false`
- `ENABLE_STRIPE = false`
- `GOOGLE_SIGN_IN_ENABLED = false`

5. Security P0 Completion: **PARTIAL PASS**
- Implemented now:
  - SEC-001 OAuth PKCE/state/nonce app-level validation path
  - SEC-002 OAuth URL blocking in claim WebView
  - SEC-004 stronger telemetry payload key blocking + server-side payload trigger
  - SEC-006 payment auth hardening + Stripe idempotency keys
- Remaining operational/security work before full public launch:
  - SEC-003 complete RLS audit across all user-facing tables
  - SEC-007 production alert routing and on-call verification

6. Release Hygiene: **PARTIAL**
- Large active working tree still exists; release branch cut is required before distribution.

## 3. What Was Fixed In This Pass

1. Expo compatibility blockers
- `@stripe/stripe-react-native` pinned to `0.50.3`
- `react-native-get-random-values` pinned to `~1.11.0`
- Dynamic config consolidated in `app.config.js`; static `app.json` removed.

2. P0 security hardening in runtime/backend
- Claim WebView rejects OAuth authorization URLs.
- Payment edge functions no longer allow DEV auth bypass fallback.
- Stripe payment calls now use idempotency keys.
- Added server-side telemetry payload validator trigger migration.

## 4. Required Next Steps (Before Full Public Launch)

1. Apply migration `supabase/migrations/20260221013000_security_p0_hardening.sql` in all environments.
2. Complete SEC-003 RLS audit evidence and sign-off.
3. Complete SEC-007 alert pipeline (auth/oauth/payment/security anomaly alerts).
4. Cut a clean release branch from intended files only.

## 5. Evidence Pointers

1. Compatibility fixes:
- `package.json`
- `app.config.js`

2. Security P0 fixes:
- `src/lib/secureOAuth.ts`
- `src/screens/WebViewRunnerScreen.tsx`
- `src/lib/adaptive/adapterTelemetry.ts`
- `supabase/functions/verify-card/index.ts`
- `supabase/functions/charge-fee/index.ts`
- `supabase/migrations/20260221013000_security_p0_hardening.sql`

