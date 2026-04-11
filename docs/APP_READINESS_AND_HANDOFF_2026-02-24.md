# Claimly Native: Readiness And Handoff
Date: February 24, 2026
Repo: `claimly-native`

## Executive Verdict
The app is ready for a controlled beta (internal users / small invited cohort), not a wide public production launch yet.

Reason:
- Core user flows are implemented and compile cleanly.
- Catalog, adapter coverage, ID gating, Gmail connect, and Stripe gate are all wired.
- There is still no automated test suite/CI gate and settlement data quality is mostly manual.

## Current Product State
### What is implemented
- Onboarding + auth gate with Supabase session handling.
- Google sign-in through Supabase OAuth callback flow.
- Gmail connect flow (Google OAuth with `gmail.readonly`) and token persistence.
- Claims catalog browse with search, brand logos, deadline and `Up to $` display.
- Location gating (state/city filtering) for eligible claims.
- Queue management (`add`, `remove`, status updates) persisted in AsyncStorage.
- Run Queue flow with in-app WebView runner.
- Guided filing execution with adapter system + allowlist enforcement.
- Notice/ID gate for ID-required claims.
- “I have ID”, “Help me find it”, and “I never received notice” branches.
- PDF fallback detection and prefill attempt path for no-notice flows.
- Stripe card gate (first claim free, gate for subsequent claims) with backend verification calls.
- Notifications/Updates screen reminders (Gmail connect + profile completion).
- Claim ordering priority across pages (Amazon, Visa group, Tinder, NYT, Capital One first).

### UX/data changes now in code
- Label switched from `Proof/No proof` to `ID/No ID` across pages.
- Queue/Run cards no longer show duplicate uppercase brand heading.
- Tinder logo fixed to a dedicated Tinder asset.
- Added “Visa / Mastercard / Discover” branded entry for the Amex Antitrust claim (Illinois-gated).

## Catalog/Adapter Snapshot
Based on current source:
- Claims in catalog: `22`
- Open claims: `22`
- Guided claims: `22`
- Track-only claims: `0`
- ID-required claims: `8`
- Claims with numeric `payout_up_to`: `15`
- Missing adapters for catalog claims: `0`
- Total adapter files present: `31`

Primary catalog source:
- `src/data/top20Claims.ts` (currently 22 entries despite file name)

Adapter registry source:
- `src/lib/adapters/index.ts`

## Infrastructure And Config Requirements
### App env vars (`.env`)
Required:
- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`
- `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY`
- `EXPO_PUBLIC_CLAIMLY_API_URL`

Optional/compat:
- `EXPO_PUBLIC_GMAIL_REDIRECT_URI` (defaults to `claimly://auth/callback`)
- `EXPO_PUBLIC_GOOGLE_GMAIL_CLIENT_ID` (kept for compatibility)

Reference:
- `.env.example`
- `app.config.js`

### Supabase auth configuration
Required redirect URL allow-list includes:
- `claimly://auth/callback`

App scheme configured:
- `claimly` (in `app.config.js`)

### Backend/data dependencies
Runtime relies on:
- `gmail_tokens` table
- `gmail_update_events` table
- `app_events` table (OAuth telemetry)
- Edge functions:
  - `verify-card`
  - `charge-fee`

## Verification Performed In This Audit
- TypeScript compile check passed:
  - `npx tsc --noEmit`
- Catalog/adapters consistency checked:
  - all catalog claims resolve to adapters

## Known Risks / Gaps Before Full Public Launch
- No automated unit/E2E test suite currently enforced.
- No CI workflow gate in repo (`.github` workflows absent).
- README is stale and still says WebView Runner is not implemented.
- Settlement data (deadline/status/payout) is mostly manually curated and can drift.
- One brand currently has no dedicated logo mapping:
  - `Visa / Mastercard / Discover` (functional, but logo fallback not set).
- Several claims intentionally have `payout_up_to: null` (`TBD`) because no reliable per-user cap is published.

## Go/No-Go Guidance
### Beta Go (recommended now)
Go for:
- Internal QA
- Limited user beta
- Real-device smoke tests with monitoring

### Public launch hold
Hold public-scale rollout until:
- Automated smoke tests exist for auth, queue, run, payment, Gmail.
- README and operations docs are updated and accurate.
- Settlement data refresh process is formalized (owner + cadence).
- Final compliance/legal review of claim copy and payout wording.

## Practical Launch Checklist
1. Confirm `.env` values on the build machine.
2. Confirm Supabase redirect URLs include `claimly://auth/callback`.
3. Confirm Stripe publishable key and edge function URL are correct.
4. Run `npx tsc --noEmit`.
5. Smoke test on Android Expo Go / dev client:
   - Sign in with Google.
   - Complete onboarding.
   - Add first claim to queue (no card required).
   - Add second claim to trigger Stripe gate.
   - Connect Gmail and verify token row saved.
   - Run at least one ID-required claim and one non-ID claim.
6. Validate top-priority ordering on Claims/Queue/Run pages.
7. Validate region gating by changing profile location (e.g., non-IL should not see IL-only claims).

## Immediate Next Steps (High Impact)
1. Add automated smoke tests (at minimum a deterministic integration harness for catalog/adapters and critical hooks).
2. Add CI pipeline with `tsc` + smoke validation scripts.
3. Update README to match current architecture and setup.
4. Add dedicated Visa/Mastercard/Discover logo asset mapping.
5. Add scheduled claim metadata refresh + audit log.

