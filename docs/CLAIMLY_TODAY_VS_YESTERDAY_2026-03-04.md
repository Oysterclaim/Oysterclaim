# Claimly Today vs Yesterday
Date: March 4, 2026  
Comparison baseline: March 3, 2026 build

## 1. Executive delta
- Today's build is materially more launch-ready for testers than yesterday's build.
- Biggest improvements are onboarding polish, claim list clarity, profile prompt simplification, and offline-safe notification ingestion for payout detection.

## 2. Product/UX changes (today)
- Claims organization simplified:
  - `Your claims`
  - `Tracked claims` (underneath)
  - Removed extra verbose sectioning/copy.
- Onboarding estimate page (`Based on your answers`) improved:
  - 3 swipe cards (one concept per page, less crowded).
  - Realistic equivalents (no unrealistic high-value examples for low dollar amounts).
  - Added `Share with friends` CTA above continue.
- Profile preflight prompt simplified:
  - No field-by-field missing list.
  - Direct `Open profile` flow with skip.
- Profile page cleanup:
  - Removed `Reset onboarding` from Account section.

## 3. Discovery status (today vs yesterday)
- Brand picker is in this build and active in onboarding.
- Brand selections are persisted and used to surface suggested claims without OAuth.
- Current card rendering is still driven by app-side seeded claim data (`TOP20_CLAIMS`) plus form-availability rules.
- Settlement registry seeding plus broader universal ingestion remains an open gap (next milestone), so this build improves shell and flow quality but does not fully close discovery coverage.

## 4. Billing/Stripe status (today)
- Stripe collection path remains implemented for payout-linked fee collection.
- Claim-add growth gate is now Gmail connect after first submitted claim status (soft interstitial, skip allowed).
- Objective operating spec for this direction: `docs/CLAIMLY_REAL_PLAN_OBJECTIVE_2026-03-05.md`.
- Dashboard tracker/views source: `supabase/migrations/20260305090000_claim_filing_tracker_v1.sql`.

## 5. Detection and tracking status (today)
- Android notification listener is active in app runtime.
- Notification ingestion is now offline-safe end-to-end:
  - JS persistent queue with retry/backoff.
  - Native Android pending-event buffer when React context is unavailable.
  - Pending notifications flush when listener restarts.
- Matching path remains claim-alias based to canonical `claim_id` (not direct claim-number matching from notifications).

## 6. What was weaker yesterday (March 3, 2026)
- Notification signal handling could drop events during offline/network-failure windows.
- Onboarding estimate UI was crowded and less credible in value translation.
- Claims sections had noisier labels and explanatory copy.
- Profile preflight interruption included low-signal field bullet lists.
- Account page still exposed restart-onboarding control.

## 7. Tester validation checklist for this Google Play round
- Onboarding:
  - Swipe behavior on estimate cards.
  - Share sheet opens from `Share with friends`.
- Claims:
  - Only `Your claims` plus `Tracked claims` structure appears.
  - Brand-quiz selections surface relevant cards without OAuth.
- Profile:
  - No `Reset onboarding` button in Account.
  - Preflight prompt routes to Profile (no inline field list).
- Notifications:
  - Capture payout-like notification while offline and confirm ingestion after reconnect.
- Billing:
  - First submitted claim free path works.
  - Post-unlock claim add prompts Gmail connect interstitial as expected.

## 8. Launch note
- This build is suitable for another internal tester rollout on Google Play, with the highest-risk gap from yesterday (offline notification loss) now addressed in code.
- Discovery breadth still depends on upcoming settlement registry seeding and connector expansion.
