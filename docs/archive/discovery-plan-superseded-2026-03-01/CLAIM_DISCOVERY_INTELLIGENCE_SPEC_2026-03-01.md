# Claim Discovery Intelligence Spec
Consolidation note (March 1, 2026): use `docs/CLAIM_DISCOVERY_UNIFIED_MASTER_PLAN_2026-03-01.md` as the single source of truth.
Date: March 1, 2026
Owner: Claimly Product + Engineering
Status: Proposed (implementation-ready)

Related memo:
1. `docs/AGGRESSIVE_DISCOVERY_BUILD_NOW_DECISION_MEMO_2026-03-01.md`
2. `docs/AGGRESSIVE_DISCOVERY_FLOOR_EXECUTION_PLAN_2026-03-01.md`

## 1. Objective

Build the smartest Claimly system for finding claims a user is actually eligible for, while keeping trust high.

Primary objective:
1. Maximize real claim discovery coverage.
2. Keep surfaced results accurate enough that users trust the list.

Practical framing:
1. "Find all claims" is not mathematically guaranteed.
2. We can target near-maximum coverage with strict precision gates.

## 2. Success Targets

North-star quality target:
1. `>= 95% precision` on claims shown in the `Confirmed Eligible` tier.

Coverage target:
1. `>= 85% recall proxy` versus manual audit sample on users with connected data sources.

Experience targets:
1. Time to first useful claim list under 2 minutes after connect.
2. Less than 3 false-positive complaints per 100 active users in beta.
3. At least 40% of discovered claims become started filings.

## 3. Product Behavior (User-Facing)

Claimly should always show discovery results in three tiers:
1. `Confirmed Eligible` (high confidence, 95% precision target).
2. `Likely Eligible` (good signal, user should review quickly).
3. `Watchlist` (possible match, waiting for stronger proof or claim opening).

User value:
1. Users see the highest-confidence claims first.
2. Users can still see possible opportunities without confusion.
3. Users get clear "why this claim matched you" evidence.

## 4. Discovery Architecture (Best System Design)

## 4.1 Layer A: Settlement Intelligence Graph (what exists in the market)

Purpose:
1. Maintain a live, structured map of real settlements and eligibility rules.

Inputs:
1. Existing Claimly `claim_catalog` and curation workflow.
2. Settlement administrator domains (Kroll, Epiq, Angeion, etc.).
3. Court/legal feed ingestion (where available) for newly approved settlements.
4. Verified settlement website scans and metadata checks.

Normalized output per claim:
1. Claim entity (`claim_id`, domain, brand aliases).
2. Class definition constraints:
   - dates
   - geography
   - product/service scope
   - account/transaction criteria
3. Filing metadata:
   - deadline
   - id requirement
   - proof requirement
   - expected payout range
4. Confidence in source quality and freshness.

## 4.2 Layer B: User Evidence Graph (what the user actually did)

Purpose:
1. Collect user-level proof signals from multiple sources, with consent.

Signals:
1. Gmail OAuth (`gmail.readonly`) for:
   - settlement notices
   - receipts/invoices
   - order confirmations
2. In-app profile and historical state/region info.
3. Manual evidence upload (receipt/PDF/screenshot).
4. Optional financial connector (later phase) for merchant-level purchase proof.

Storage rule:
1. Store minimal structured evidence, not full raw email bodies when avoidable.
2. Keep PII encrypted and access-controlled.

## 4.3 Layer C: Eligibility Scoring Engine (core intelligence)

Purpose:
1. Decide if a claim should be shown, and in which tier.

Hard filters (must pass):
1. Claim filing window open.
2. Geography/class constraints not violated.
3. User not already marked paid/rejected for same claim.

Weighted evidence model:
1. Strong legal notice from trusted admin domain.
2. Direct claim identifier match (`claim id`, `class member id`, etc.).
3. Purchase/usage evidence inside class period.
4. Region and timeframe consistency.
5. Contradiction penalties (wrong geography, out-of-window purchase, conflicting IDs).

Tier thresholds:
1. `Confirmed Eligible`: high score and no major contradictions.
2. `Likely Eligible`: medium score or missing one strong proof.
3. `Watchlist`: low score but plausible future candidate.

## 4.4 Layer D: Ranking and Action Orchestrator

Purpose:
1. Surface the most valuable and urgent claims first.

Ranking formula:
1. Eligibility confidence.
2. Deadline urgency.
3. Expected value range.
4. User effort required (ID/proof friction).

Actions:
1. Queue immediately for `Confirmed Eligible`.
2. Prompt quick verification for `Likely Eligible`.
3. Subscribe user to monitoring for `Watchlist`.

## 4.5 Layer E: Closed-Loop Learning

Purpose:
1. Improve discovery quality weekly from real outcomes.

Feedback signals:
1. User filed/not filed.
2. Submission confirmed/denied.
3. Reason codes (missing proof, wrong user, expired, etc.).
4. Support ticket corrections.

Use:
1. Recalibrate scoring thresholds.
2. Expand aliases and match rules.
3. Suppress repeating false patterns.

## 5. Data Model Additions (Incremental, Fits Current Stack)

Use existing tables first:
1. `claim_catalog`
2. `gmail_tokens`
3. `gmail_update_events`
4. `user_claim_submissions`

Add these tables:
1. `claim_discovery_signals`
   - `user_id`
   - `claim_id`
   - `signal_type` (`notice_email`, `receipt_email`, `transaction`, `manual_upload`, `profile_match`)
   - `signal_strength` (0-1)
   - `source_ref` (message id or document hash)
   - `created_at`
2. `user_claim_candidates`
   - `user_id`
   - `claim_id`
   - `eligibility_score`
   - `tier` (`confirmed`, `likely`, `watchlist`)
   - `reasons` (jsonb)
   - `last_evaluated_at`
3. `claim_aliases`
   - `claim_id`
   - `alias_type` (`domain`, `merchant`, `brand`, `keyword`)
   - `alias_value`
   - `quality_score`

## 6. 95% Precision Strategy (Critical)

To hit 95% precision on surfaced claims:
1. Never mix tiers in one flat list.
2. `Confirmed Eligible` requires either:
   - explicit claim identifier evidence, or
   - two independent high-trust signals (for example notice + receipt).
3. Unknown or weak matches must stay in `Likely`/`Watchlist`.
4. Add contradiction checks before display:
   - outside claim dates
   - wrong region
   - already filed/paid
5. Weekly precision audits on random samples.

## 7. Current Gap vs Target (As Of March 1, 2026)

Current strengths:
1. Claim catalog exists.
2. Gmail token + sync tables exist.
3. Event classification and claim linking exist.
4. Submission tracking exists.

Current gaps to close:
1. Gmail matching is too term-based; needs stronger multi-signal scoring.
2. Candidate tiers (`confirmed/likely/watchlist`) are not first-class yet.
3. Receipt and transaction proof signals are not unified in one score.
4. Feedback loop is not fully automated into rule updates.

## 8. One-By-One Rollout Plan (No Big-Bang)

Step 1. Dynamic claim matcher source (replace hardcoded-only matching)
1. Move claim/domain/term matcher config from code constants to database-backed aliases.
2. Keep code fallback for safety.
Exit criteria:
1. New claim alias can be added without app release.

### Step 1 Implementation Status (Completed 2026-03-01)
1. Added `public.claim_aliases` with RLS/admin controls and seed data from `claim_catalog`.
2. Updated `supabase/functions/_shared/gmail-sync.ts` to load dynamic aliases with cache and static fallback.
3. Gmail event metadata now records matcher source (`fallback` or `dynamic+fallback`) for observability.

Step 2. Signal ledger + candidate scoring
1. Write `claim_discovery_signals`.
2. Compute `user_claim_candidates` with tiered scores.
Exit criteria:
1. Every surfaced claim has a machine-readable reason trail.

### Step 2 Implementation Status (Completed 2026-03-01)
1. Added `public.claim_discovery_signals` (signal ledger) and `public.user_claim_candidates` (tiered results).
2. Added SQL function `public.recompute_user_claim_candidates(p_user_id uuid)` with score-to-tier thresholds:
   - `confirmed` (high confidence),
   - `likely`,
   - `watchlist`.
3. Gmail sync now writes discovery signals from classified claim-linked emails and calls recompute automatically.
4. Candidate rows include JSON reason payloads with top signals for explainability.

Step 3. Tiered UI in Claims discovery
1. Show `Confirmed`, `Likely`, `Watchlist` sections.
2. Add "Why this matched" panel per claim.
Exit criteria:
1. User can distinguish certainty level instantly.

### Step 3 Implementation Status (Completed 2026-03-01)
1. Claims screen now renders sectioned discovery tiers:
   - `Confirmed eligible`
   - `Likely eligible`
   - `Watchlist`
   - fallback `Browse all claims`
2. Added per-claim `Why this matched` panel with machine-readable signal explanations (count + top evidence lines).
3. Added `useClaimCandidates` hook to read `user_claim_candidates` and keep discovery sections updated.

Step 4. Precision guardrails and contradiction filters
1. Add geography/date contradiction checks pre-surface.
2. Enforce strict `Confirmed` threshold.
Exit criteria:
1. False positives in `Confirmed` drop below 5% in beta sample.

### Step 4 Implementation Status (Completed 2026-03-01)
1. Added contradiction-aware scoring guardrails in candidate recompute:
   - denial-signal contradictions
   - sender-domain mismatch contradictions versus active claim aliases
2. Added strict `Confirmed` gate via `claim_discovery_score_tier_v2(...)`:
   - high score (`>= 0.90`)
   - multiple strong signals
   - at least one high-trust signal
   - zero contradictions
3. Updated candidate reason payloads to include contradiction counts and top signal evidence.
4. Discovery UI now surfaces contradiction context in `Why this matched`.

Step 5. Learning loop and weekly calibration
1. Pull submission outcomes and support corrections.
2. Auto-generate matcher and threshold tuning suggestions.
Exit criteria:
1. Precision trend stable at or above 95% for 3 consecutive weeks.

### Step 5 Implementation Status (Completed 2026-03-01)
1. Added correction intake table `claim_discovery_feedback` for false positives, missed claims, and tier issues.
2. Added weekly calibration pipeline:
   - `claim_discovery_calibration_runs`
   - `claim_discovery_calibration_suggestions`
   - `run_claim_discovery_calibration(lookback_days, run_mode)` SQL function
3. Calibration suggestions now auto-generate from outcomes + feedback:
   - `alias_add_domain`
   - `threshold_raise_claim`
   - `threshold_lower_claim`
   - `review_claim_matcher`
4. Added weekly cron schedule (`claim-discovery-calibration-weekly`) to run calibration automatically.

## 8.1 External Source Expansion Runbook (Required)

When adding new external discovery sources (HIBP, NHTSA, FDA, CPSC, court feeds), use this runbook:
1. Source state progression:
   - `disabled` -> `shadow` -> `evidence_only` -> `tier_likely` -> `tier_confirmed`
2. Promotion constraints:
   - promote only one source per week
   - keep all other sources at their current state during that promotion window
3. Minimum decision volume per promotion:
   - `>= 300` source-derived candidates
   - `>= 100` source-derived user actions (queue, dismiss, mismatch, submit-related outcome)
4. Stability requirement:
   - two consecutive 7-day windows passing all quality/performance gates
5. Precision trust requirement:
   - global and source-exposed `Confirmed` precision must stay `>= 95%`
   - no more than `1.0` percentage point drop vs baseline
6. Performance requirement:
   - P90 time-to-first-discovery `<= 120s`
   - P95 time-to-first-discovery `<= 180s`
7. Holdout requirement:
   - keep a persistent `10%` holdout cohort with source disabled for causal comparison
8. Rollback requirement:
   - precision breach or trust regression triggers rollback to previous state within `60` minutes
   - provider reliability breach (`>= 5%` failures for 24h) forces source to `shadow`

## 9. Compliance and Trust Requirements

1. OAuth scopes must stay minimum needed (`gmail.readonly`).
2. Clear in-product consent and revocation.
3. Encrypt sensitive tokens and evidence references.
4. No hidden scraping of private accounts without explicit user action.
5. Full audit trail for why a claim was recommended.

## 10. Practical Recommendation

Best implementation path for Claimly:
1. Keep Gmail as a major signal, but not the only source.
2. Use a multi-signal eligibility engine and strict tiering.
3. Treat `Confirmed` as a high-trust product promise.
4. Expand sources gradually with explicit source states and promotion gates.
5. Require holdout comparisons and rollback discipline before any `tier_confirmed` promotion.

If executed this way, Claimly can be both:
1. High coverage (find more claims than manual search),
2. High trust (avoid noisy, incorrect recommendations).
