# Claimly Reviewed Signal Plan + Closed Test Readiness
**Date:** March 5, 2026  
**Status:** Hold for implementation window. Use as pre-closed-test gate.

Companion docs:
- `docs/CLAIMLY_REAL_PLAN_OBJECTIVE_2026-03-05.md`
- `docs/CLAIMLY_OPERATOR_DASHBOARD_SQL_CHECKLIST_2026-03-05.md`
- `docs/CLAIMLY_TODAY_VS_YESTERDAY_2026-03-04.md`

---

## 1) Reviewed Checkpoint Plan (No Fake States)
Goal:
- Make the `Reviewed` checkpoint defensible and automation-friendly.

Principle:
- `Reviewed` is only set from settlement/admin communication signals.
- Do not infer `Reviewed` from user actions alone.

Current signal inventory already available:
- Gmail event types: `claim_received`, `claim_approved`, `claim_denied`
- Existing ingestion path: `gmail_update_events`
- Existing lifecycle UI consumption path: `useClaimLifecycle`

### 1.1 State Mapping v1
- `Submitted` = claim status `submitted_user` (or later).
- `Reviewed` = at least one trusted `claim_received` signal.
- `Approved` = at least one trusted `claim_approved` signal.
- `Denied` (if shown later) = at least one trusted `claim_denied` signal.
- `Paid` = payout signal detected (`payout_detected`) or queue status `paid/fee_paid`.

### 1.2 Trust Rules v1
- Require `event_type` in: `claim_received`, `claim_approved`, `claim_denied`.
- Require claim linkage (`claim_id`) present.
- Require confidence floor (recommended start: `>= 0.70`).
- Require sender-domain validation against:
1. Known admin domain allowlist (Epiq/Kroll/JND/Angeion/Verita domains).
2. Optional per-claim sender hints from catalog when available.

If domain is not trusted:
- Keep event in history but do not advance checkpoint.
- Mark as soft signal for analyst review (future queue).

### 1.3 Rollout Order
1. Lock mapping + thresholds.
2. Add trusted-domain allowlist config.
3. Update lifecycle reducer to use trust rules.
4. Add telemetry for checkpoint transitions.
5. Add manual override path for misclassification corrections.

### 1.4 Ops Metrics for Reviewed Quality
Track weekly:
- `reviewed_claims / submitted_claims`
- `approved_claims / reviewed_claims`
- false-positive reviewed corrections count
- median days `Submitted -> Reviewed`

---

## 2) Closed Testing Go/No-Go Checklist
Use this before opening/expanding closed testing.

## 2.1 Product Flow Checks
1. Claim 1 is free and not blocked by payment gate.
2. Gmail gate appears after first submitted claim (soft gate with skip).
3. Submitted claims leave `Your claims` and appear in `My claims`.
4. My Claims renders lifecycle checkpoints without crashes for empty-event users.
5. Session-expired auth path returns user safely to sign-in and preserves intent.

## 2.2 Data Integrity Checks
1. `recordClaimSubmittedAttestation` writes to `user_claim_submissions`.
2. `evidence_tier` always populated (default `T0_attested` acceptable).
3. Ops views exist and query successfully:
   - `ops_claim_filing_tracker_v1`
   - `ops_claim_filing_summary_v1`
   - `ops_claim_filing_phase_exit_v1`
4. Weekly SQL checklist queries run without error.

## 2.3 Gmail/Signal Checks
1. Gmail OAuth connect succeeds and token upsert works.
2. Post-connect Gmail sync trigger runs and logs success/failure.
3. Gmail events with `claim_received/approved/denied` are visible in event table.
4. Payout detection still maps to `paid` reliably.

## 2.4 Stripe/Revenue Checks (Background Reliability)
1. Verify-card endpoint reachable and handles expired sessions cleanly.
2. Payout-linked fee charge path still operational.
3. No user-facing hard Stripe gate before proof of value.

## 2.5 QA + Ops Checks
1. Test accounts: at least 5 internal beta accounts with varied states.
2. Crash check: no critical runtime errors on Claims/MyClaims/WebViewRunner.
3. Logging: key events emitted for add, submit, gmail_connect, gmail_sync, payout_detected.
4. Rollback plan: can disable new checkpoint logic with a feature flag if needed.

---

## 3) Exit Rule for Starting/Expanding Closed Testing
Proceed only when:
1. All sections in `2.1` and `2.2` pass.
2. At least one end-to-end run proves:
   - add claim -> submit -> moved to My Claims -> lifecycle card visible.
3. At least one Gmail-connected test account produces parsed update events.

If any fail:
- Fix before onboarding additional testers.

