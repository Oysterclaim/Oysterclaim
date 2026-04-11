# Claimly Master Product + System Spec

Version: 1.0  
Date: 2026-02-21  
Status: Working source of truth (current implementation + next build)

## 1. Product Definition

Claimly helps people file class action claims they are eligible for, without paying upfront.

Core promise:
- You are owed money from class actions.
- Filing should be simple.
- There is no upfront filing cost.
- Claimly fee is 20%, charged only after payout is detected/confirmed with Gmail settlement updates.

Launch sequence:
- Phase 1 market focus: US + Canada.
- Expansion path: global rollout country by country with legal + operations gates.

## 2. Product Principles

1. User-first payout model
- Fee collection is downstream of payout detection, not before filing.

2. User-controlled submission
- User performs final submit on official settlement sites.
- Claimly guides, prefills, tracks, and learns.

3. Trust and safety
- Minimal data access.
- Clear consent.
- No silent high-risk behavior (for example, no hidden final submission).

4. Adaptive reliability
- Adapters and form guidance must improve continuously from live runs.
- Breakages must be detected and corrected quickly.

5. Operational clarity
- Every important transition is observable and auditable.

## 3. Scope

### 3.1 In scope now (implemented in app)
- Auth (email/password + Google via Supabase).
- Onboarding with profile capture and optional Gmail connect.
- Claims catalog (Top 20 static list in-app).
- Country-aware claim visibility (US/CA) based on profile country.
- Queue + Run flow with WebView filing guidance.
- Local claim lifecycle states:
  - `queued`
  - `submitted_user`
  - `paid`
  - `fee_paid`
- My Claims experience:
  - Money total card
  - Active Claims list
  - Active Claim Details
  - Paid History + fee collection action
- Gmail update tracking hooks and updates feed.
- Stripe card verification and fee charge edge-function integration.

### 3.2 In scope next (about to build)
- Adaptive learning system for immediate adapter quality improvement.
- Adapter quality scoring and auto-guardrails.
- WebView telemetry pipeline for hit/miss feedback loops.
- Faster incident detection and rollback for broken claim flows.
- Progression from static claim set to live claim catalog governance.

### 3.3 Out of scope for this phase
- Fully autonomous legal filing agent that final-submits without user action.
- Full global legal automation in one release.
- Direct bank payout rails controlled by Claimly.

## 4. Current App Architecture (Grounded Snapshot)

Runtime:
- React Native (Expo) + TypeScript.
- Navigation via native stack.
- Supabase for auth + data + edge functions.
- Stripe React Native SDK for card capture.

Top-level app flow:
1. `AuthProvider` checks Supabase session.
2. If unauthenticated: `AuthScreen`.
3. If authenticated: onboarding gate (`OnboardingFlow`) until completed.
4. Main stack available:
   - `Claims`
   - `ClaimDetails`
   - `Queue`
   - `Run`
   - `WebViewRunner`
   - `Updates`
   - `MyClaims`
   - `ActiveClaims`
   - `ActiveClaimDetails`
   - `PaidHistory`
   - `Profile`

State boundaries:
- Local device state (AsyncStorage/SecureStore):
  - Queue and statuses (`claimly_queue_v1`)
  - Profile (`claimly_profile_v1`)
  - Payment-method verified flag
  - Vault metadata + encrypted secrets
- Server state (Supabase):
  - Gmail connection and update events
  - Stripe customer mapping + fee charges

## 5. UX + Screen Spec

## 5.1 Claims (`ClaimsScreen`)

Purpose:
- Browse available claims and add to queue.

Key behavior:
- Search claim list.
- Claim cards are filtered by profile country (`US` or `CA`).
- Canadian claim cards appear only when profile country is `CA`.
- Region/city-limited claims are shown only to matching profiles (for example, California-only or Miami-only claims).
- Add to queue.
- If user already has at least 1 queued claim and no verified card, open payment gate modal.
- Optionally prompt Gmail connection after card flow.
- Notification bell badge uses Gmail unread count (or shows 1 when Gmail not connected).

Data sources:
- `TOP20_CLAIMS` static data.
- `QueueContext`.
- `useGmailConnected`, `useGmailUnreadCount`.

## 5.2 Claim Details (`ClaimDetailsScreen`)

Purpose:
- Show one claim detail, mode, and add-to-queue action.

Key behavior:
- "Open official page (in app)" goes to `WebViewRunner`.
- Add-to-queue uses same card gating logic as Claims.

## 5.3 Queue (`QueueScreen`)

Purpose:
- Show only currently queued claims.

Key behavior:
- Claims with status other than `queued` are filtered out.
- Run CTA navigates to `Run`.
- Secondary path to `MyClaims`.
- Remove claim from queue.

## 5.4 Run (`RunScreen`)

Purpose:
- Filing execution lane for queued claims.

Key behavior:
- Shows only `queued` claims, split by mode:
  - `guided_webview`
  - `track_only`
- "Open form" / "Open in app" launches `WebViewRunner`.
- "I submitted" marks claim `submitted_user` and stamps submission time.

## 5.5 WebView Runner (`WebViewRunnerScreen`)

Purpose:
- In-app settlement site execution environment.

Key behavior:
- Loads adapter by `claimId`.
- Detects current step from URL patterns.
- Injects prefill script + secret capture script.
- Applies allowlist enforcement for top-frame navigation.
- Detects captcha/challenge loops and offers browser fallback.
- Overlay provides concise step instructions and submit attestation.

Safety:
- User remains responsible for final submit on official site.
- Block unsupported domains unless allowlisted/captcha common domains.

## 5.6 Updates (`UpdatesScreen`)

Purpose:
- Settlement and payout update feed from Gmail event tracking.

Key behavior:
- Lists normalized events.
- Mark read / mark all read.
- If payout events exist:
  - ensure claim exists in queue context
  - mark status `paid` unless already `fee_paid`.

## 5.7 My Claims Hub (`MyClaimsScreen`)

Purpose:
- Claim lifecycle entrypoint and money summary.

Key behavior:
- Money card shows total recovered amount (actual or estimate fallback).
- Links to:
  - `ActiveClaims`
  - `PaidHistory`
- Gmail connect prompt when not connected.

## 5.8 Active Claims (`ActiveClaimsScreen`)

Purpose:
- Scrollable list of in-progress submitted claims.

Inclusion criteria:
- Status is `submitted_user` or `paid` and not fee-closed.
- Excludes claims with payout confirmed + fee complete.

## 5.9 Active Claim Details (`ActiveClaimDetailsScreen`)

Purpose:
- Per-claim tracking details.

Key behavior:
- Shows submitted date and deadline.
- Shows payout expectation window (heuristic from deadline/submitted/approval events).
- Summarizes settlement-admin Gmail events in short human language.

## 5.10 Paid History (`PaidHistoryScreen`)

Purpose:
- Historical paid claims + 20% fee collection.

Key behavior:
- Paid list generated from payout signals + fee status.
- If payout detected and not `fee_paid`, show "Collect 20% fee".
- Fee modal charges via edge function and marks local status `fee_paid` on success.

## 5.11 Profile (`ProfileScreen`)

Purpose:
- User profile editor + encrypted secrets management.

Key behavior:
- Profile fields used for prefill.
- Address validation by country/region/postal.
- Vault list shows masked secret hints and delete actions.
- Legal link + dev tools.

## 6. Claim Lifecycle and Fee Policy

## 6.1 Local lifecycle states

Source enum: `QueueStatus`
- `queued`
- `submitted_user`
- `paid`
- `fee_paid`

Transitions:
1. Claim added -> `queued`
2. User attests submit in Run/WebView overlay -> `submitted_user`
3. Gmail payout event detected -> `paid`
4. 20% fee charged successfully -> `fee_paid`

Submission timestamp:
- `submittedAtById[claimId]` set when first moved to `submitted_user`.

## 6.2 Fee collection policy (product rule)

Required policy:
- Claimly can collect fee only after payout is likely/confirmed from Gmail settlement signals.

Current implementation behavior:
- Fee action appears only in Paid History when payout is detected.
- Actual charge uses `charge-fee` edge function.
- Local status set `fee_paid` after successful charge.

No upfront fee:
- No filing fee charged before payout.
- Card verification may happen earlier for payment readiness, but charge is deferred.

## 6.3 Recovered amount math

Per claim:
- Use detected payout amount if available from Gmail metadata.
- Else fallback to claim `payout_up_to` as estimate.

Total:
- My Claims money card sums all paid-history recovered amounts.

## 7. WebView + Adapter System

## 7.1 Adapter model (current)

Adapter defines:
- claim identity
- start/landing URLs
- allowlist hosts/prefixes
- required secrets
- step matches + instructions
- per-step prefill actions

Current adapter inventory snapshot:
- 20 adapters loaded from `src/data/adapters`.
- Modes:
  - 15 `guided_webview`
  - 5 `track_only`
- Adapter status in JSON currently all `draft` (not used as hard runtime gate in app).

## 7.2 Prefill system

Inputs:
- Profile fields
- Vault secrets
- Constants from adapter actions

Execution:
- Detect step from URL.
- Inject JS to resolve targets and set values.
- Dispatch input/change style events.
- Retry injection for slow forms.
- Specialized handling for many dropdown/custom-control patterns.

## 7.3 Secret capture system

Sources:
- Explicit secret prefill action mappings.
- Heuristic detection by field names/labels/patterns in injected script.

Storage:
- Plaintext stored encrypted in SecureStore.
- AsyncStorage keeps metadata only (type, hint, timestamps).

## 7.4 Navigation safety

Allowed:
- adapter allowlist hosts/prefixes
- common captcha/support domains

Blocked:
- top-frame off-allowlist navigations (with modal fallback to browser).

## 8. Gmail Tracking System

## 8.1 Data contract

Connection:
- `gmail_tokens` stores refresh token per user.

Sync state:
- `gmail_sync_state` tracks scan status/error/cursor metadata.

Normalized events:
- `gmail_update_events` stores event type, claim link, confidence, read status, metadata.

Event types:
- `payout_detected`
- `claim_received`
- `claim_approved`
- `claim_denied`
- `deadline_reminder`
- `settlement_update`
- `unknown`

## 8.2 Sync execution

Functions:
- `gmail-sync-user`: sync one mailbox.
- `gmail-sync-batch`: sync many users in chunks.

Schedule:
- Cron set to run `gmail-sync-batch` every 15 minutes.

Classification:
- Rule-based confidence score from sender/domain and keyword patterns.
- Claim linking by domain/term matchers mapped to claim IDs.

## 8.3 App consumption

Hooks:
- `useGmailConnected`
- `useGmailUpdates`
- `useGmailUnreadCount`
- `usePayoutSignals`

Derived lifecycle:
- `useClaimLifecycle` merges queue state + gmail events + payout signals.

## 9. Payments System

## 9.1 Tables
- `stripe_customers` maps user to Stripe customer id.
- `claim_fee_charges` enforces idempotent fee charges (`claim_id`, `user_id` unique).

## 9.2 Edge functions

`verify-card`:
- Auth user.
- Attach payment method to customer.
- Perform small manual-capture verification intent and cancel.

`charge-fee`:
- Auth user.
- Check payment customer.
- Prevent duplicate charge by existing claim fee row.
- Create and confirm payment intent.
- Insert fee charge row on success.

## 9.3 UX policy
- Card verification can happen early for readiness.
- Fee charge action is only offered after payout detection.

## 10. Data Model Summary (Current + Relevant Existing Backend)

## 10.1 Local storage keys
- `claimly_queue_v1`
- `claimly_profile_v1`
- `claimly_has_payment_method`
- `claimly_payment_method_id`
- `claimly_vault_index_v1` + SecureStore secrets

## 10.2 Core Supabase tables actively used in mobile app flow
- `gmail_tokens`
- `gmail_sync_state`
- `gmail_update_events`
- `stripe_customers`
- `claim_fee_charges`

## 10.3 Existing broader operations schema (already in repo migrations)
- `filing_requests`
- `claim_items`
- `claim_submit_adapters`
- `submission_attempts`
- `claim_catalog`
- `country_configs`
- `payout_evidence`
- `auth_code_challenges`
- `device_sessions`
- `app_events`
- `claim_readiness_profiles`
- `raw_claim_sources`
- `claim_ingest_runs`
- `claim_catalog_audit`

Note:
- Several of these are operational/admin oriented and not fully wired into the current native app runtime yet, but they define the intended platform direction.

## 11. Adaptive Learning System Spec (Next Build)

Goal:
- Keep claim filing quality high and improve continuously, with immediate reaction to breakages.

Detailed full specification:
- `docs/adaptive-learning-system-spec.md`

## 11.1 Objectives

1. Improve adapter reliability in near real time.
2. Reduce manual per-claim firefighting.
3. Prevent long windows of broken experiences.
4. Preserve user trust with safe fallback behavior.

## 11.2 Non-goals

1. No autonomous final submit without explicit user action.
2. No self-editing adapter promotion directly to production without gates.

## 11.3 Learning loops

Loop A - Immediate (same session / near real time):
- Capture WebView run telemetry for each step:
  - step detected or not
  - field target found/missed
  - value set success/failure
  - allowlist block events
  - captcha/challenge loop events
  - user fallback to browser
- Apply local fallback heuristics immediately:
  - alternate selectors
  - generic field matching
  - retry strategies

Loop B - Short-cycle (minutes to hours):
- Aggregate telemetry by `claim_id`, `adapter_version`, `field_key`, `domain`.
- Recompute adapter quality scores.
- Auto-flag claims crossing failure thresholds.
- If severe regression detected, auto-demote claim mode:
  - `guided` -> `track` until fixed.

Loop C - Daily ops:
- Suggest adapter patches ranked by expected impact.
- Human review queue approves/rejects candidate updates.
- Staged rollout to small traffic first, then full rollout.

## 11.4 Proposed telemetry events (new)

Recommended table: `adapter_runtime_events`

Columns:
- `id uuid`
- `created_at timestamptz`
- `user_id uuid nullable`
- `session_id text`
- `claim_id text`
- `adapter_version text`
- `event_name text`
- `step_id text nullable`
- `url text nullable`
- `payload jsonb`

Event examples:
- `step_detected`
- `step_not_detected`
- `prefill_target_found`
- `prefill_target_missing`
- `prefill_value_applied`
- `prefill_value_rejected`
- `allowlist_blocked`
- `cloudflare_loop_detected`
- `submit_attested`
- `opened_in_external_browser`

## 11.5 Proposed quality score model

Per adapter score (0-100), rolling window:
- 30% step-detection success rate
- 30% prefill target hit rate for required fields
- 20% successful submission attestation rate (after WebView open)
- 10% low allowlist-block rate
- 10% low forced-browser-fallback rate

Hard guardrail thresholds:
- Critical: score < 45 or submit-attestation drop > 30% week over week
- Warning: score 45-65
- Healthy: > 65

Automated actions:
- Critical: auto set `visibility_mode` to `discover_only` or mode to `track`, create incident.
- Warning: create adapter review task.
- Healthy: continue normal.

## 11.6 Immediate adapter recovery logic

When a claim run is failing:
1. If step detection fails:
- fallback to generic instructions
- log `step_not_detected`
- try alternate URL patterns learned from recent successful runs

2. If required field targets are missing:
- run heuristic selector pass
- run alternate target variants from learned dictionary

3. If domain navigation is blocked repeatedly:
- verify against trusted sender/site map
- if high confidence safe subdomain, queue allowlist candidate for review
- never auto-open unknown domain without policy checks

## 11.7 Proposed learning artifacts

1. `adapter_field_stats`
- keyed by `claim_id`, `adapter_version`, `field_key`, `selector`
- stores hit/miss counters, last success timestamp.

2. `adapter_candidate_patches`
- machine-suggested updates (selectors/url patterns/rules)
- includes confidence and impacted metrics.

3. `adapter_release_history`
- promoted versions, rollout percentages, rollback metadata.

## 11.8 Human-in-the-loop requirements

Required for production promotion:
- Candidate patch preview.
- Diff against current adapter.
- Estimated impact from telemetry.
- One-click approve/reject.
- Fast rollback to prior version.

## 12. Security, Privacy, and Compliance

1. OAuth scopes
- Gmail read-only scope only for tracking.

2. Data minimization
- Store message metadata/snippet and normalized event type.
- Do not store full mailbox body by default.

3. Secret handling
- Sensitive claim inputs encrypted on device (SecureStore).
- UI shows masked hints only.

4. Access controls
- RLS on user-scoped tables.
- Service role only for sync/automation jobs.

5. Fee fairness
- Charge only after payout detection path.
- Keep explicit paid-history trail for user support/audit.

6. Auditing
- Preserve lifecycle events for disputes and support.

## 13. Observability and KPIs

Product KPIs:
- Claims added to queue per active user.
- Queue -> submitted conversion.
- Submitted -> payout detected conversion.
- Payout detected -> fee paid conversion.
- Total recovered dollars.

Reliability KPIs:
- Adapter quality score by claim.
- Prefill required-field hit rate.
- WebView fallback-to-browser rate.
- Gmail event classification precision (audited sample).
- Time to detect adapter regression.
- Time to restore claim to healthy state.

Ops dashboards:
- Market view (US, CA, future countries).
- Claim-level health board.
- Incident queue for broken adapters.

## 14. QA and Release Requirements

Pre-release checks:
1. TypeScript clean build.
2. Smoke test critical claims (guided and track).
3. Gmail connect + update ingestion check.
4. Fee flow simulation:
- no payout => no collect action
- payout_detected => collect action appears
5. Regression check for allowlist, captcha loops, and submit attestation.

Release gates for adaptive system:
1. Telemetry ingestion healthy.
2. Scoring pipeline producing stable outputs.
3. Rollback path tested.
4. No auto-promotion without review.

## 15. Roadmap (Execution Order)

Phase 1 - Instrumentation
- Add adapter runtime telemetry events.
- Add baseline dashboards and alerting.

Phase 2 - Scoring + Guardrails
- Implement adapter quality score.
- Implement auto demotion rules on severe regressions.

Phase 3 - Candidate Patch Engine
- Generate and rank selector/url patch candidates.
- Add review queue UI + versioning metadata.

Phase 4 - Controlled Rollouts
- Canary release for adapter updates.
- Automatic rollback on metric regressions.

Phase 5 - Global Expansion Readiness
- Wire country launch controls into app discovery and filing visibility.
- Ensure legal/ops signoff gates are enforced per country.

## 16. Open Product Decisions

1. Card readiness timing
- Keep current "card check after first queued claim" behavior, or move to post-submit to better align with zero-friction onboarding?

2. Payout confidence threshold
- What confidence must Gmail classifier hit before enabling fee collection action?

3. Dispute flow
- Should user be able to dispute detected payout amount before fee charge?

4. Catalog source of truth
- When to switch mobile app from static Top 20 list to server-backed `claim_catalog` with mode/visibility governance?

5. Global compliance model
- Country-specific consent and disclosures in onboarding vs first filing flow.

---

This spec is grounded in current repository implementation and defines the next build focus: adaptive learning that keeps filing quality high immediately while preserving user trust and the no-upfront-fee promise.
