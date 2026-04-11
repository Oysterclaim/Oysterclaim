# Aggressive Discovery Build-Now Decision Memo
Consolidation note (March 1, 2026): use `docs/CLAIM_DISCOVERY_UNIFIED_MASTER_PLAN_2026-03-01.md` as the single source of truth.
Date: March 1, 2026
Owner: Claimly Product + Engineering
Status: Approved Direction (execution with guardrails)

Related execution floor:
1. `docs/AGGRESSIVE_DISCOVERY_FLOOR_EXECUTION_PLAN_2026-03-01.md`

## 1. Decision

Build the aggressive discovery layer now during the OAuth wait period, but do it in a controlled way.

Direction:
1. Yes to aggressive discovery.
2. No to uncontrolled data expansion that hurts trust or creates compliance risk.

## 2. Why This Is The Right Move

The "build now" argument is correct on timing and go-to-market impact:
1. OAuth review creates forced waiting time.
2. First impression quality drives retention and sharing.
3. Discovery depth changes user-perceived value dramatically.
4. Higher-value discovery improves economics per acquired user.

## 3. Where The Original Aggressive Plan Is Strong

Strong points to adopt:
1. Receipt mining, not notice-only detection.
2. Probabilistic matching tiers with explainability.
3. Expansion beyond top few headline settlements.
4. Continuous calibration from outcomes and corrections.

## 4. Where We Must Tighten The Plan

Some ideas are directionally useful but need constraints:
1. Google Play purchase history is not generally available as a broad third-party source.
2. Behavioral/location signals are high privacy risk and weak as primary legal proof.
3. Public database matching is useful, but identity collisions are common without strict verification.
4. PACER/court feeds are strong for early discovery, but not sufficient alone for user-level eligibility.

## 5. Product Standard We Must Keep

Claimly discovery must maximize coverage while preserving trust:
1. `Confirmed` must be high-confidence only.
2. Contradictions must downgrade tier automatically.
3. Every surfaced claim should have a reason trail.
4. Low-confidence noise should stay out of primary user list.

## 6. Build-Now Scope (OAuth Wait Window)

Build in this order:

### Phase A: Receipt Intelligence (highest ROI)
1. Mine Gmail receipts and order confirmations by merchant/date.
2. Extract structured fields: merchant, order date, amount, order id, product hints.
3. Build per-user purchase timeline for matching.

### Phase B: Probabilistic Matching V2
1. Score from multi-signal evidence.
2. Tier output: `Confirmed`, `Likely`, `Watchlist`.
3. Keep strict `Confirmed` gates and contradiction penalties.

### Phase C: Settlement Graph Expansion
1. Expand catalog coverage from major claims to long-tail categories.
2. Add alias and merchant mappings for better recall.
3. Keep source quality checks and freshness controls.

### Phase D: Public Source Enrichment (secondary evidence)
1. Add state unclaimed property and public enforcement datasets as secondary signals.
2. Never elevate to `Confirmed` without stronger user-level evidence.

## 7. 7-Day Execution Plan

Day 1-2:
1. Receipt parser schema and extractor pipeline.
2. Merchant/date-range query library for Gmail.

Day 3-4:
1. Purchase timeline storage and match engine integration.
2. V2 scoring weights with explainable reasons.

Day 5:
1. Long-tail settlement catalog expansion pass.
2. Alias/merchant mapping enrichment.

Day 6:
1. Public-source enrichment adapters (secondary signal only).
2. Contradiction and confidence QA pass.

Day 7:
1. Beta cohort validation.
2. Threshold calibration based on observed precision.
3. Release candidate freeze.

## 8. Beta Validation Targets

For Gmail-connected beta users:
1. `Confirmed` precision target: at least 95%.
2. False-positive complaint rate: below 3 per 100 active users.
3. Discovery lift vs notice-only baseline: at least 2x surfaced eligible candidates.
4. Claim start conversion from discovered list: at least 40%.

## 9. Risk Controls

1. Data minimization: store structured evidence, avoid full body retention where possible.
2. Scope discipline: keep Gmail access at minimal read-only scope.
3. Explainability: every candidate must show machine-readable reasons.
4. Rollback safety: ability to disable new signal types without app release.

## 10. Commercial Framing

The upside thesis is valid:
1. Deeper discovery can materially increase user value and referral behavior.
2. Better discovery can increase per-user revenue potential.

But these are scenario outcomes, not guaranteed results:
1. Use measured cohort data to validate revenue and retention assumptions.
2. Scale only after precision and trust metrics hold.

## 11. Final Position

Build aggressively now, but with trust-preserving constraints.

Execution rule:
1. Maximize discovery depth.
2. Never compromise precision in `Confirmed`.
3. Use beta data weekly to tune and harden before broad rollout.

## 12. Definition Of Done (End-To-End)

This is what "done" means for aggressive discovery v1.5.

Primary user journey:
1. User connects Gmail.
2. Claimly scans historical receipts and settlement signals.
3. Within first pass, Claimly shows meaningful discovery totals and tiers.
4. User sees evidence lines explaining why claims were surfaced.
5. User taps `File all confirmed`.
6. Claimly routes into WebView filing flows with adaptive prefill and progress tracking.

Target experience copy example:
1. `Found 18 claims worth $740`
2. `5 confirmed ($340), 8 likely ($280), 5 possible ($120)`
3. Evidence example: `Found Amazon order from 2019`
4. Primary CTA: `File all confirmed`

## 13. Performance And Timing Criteria

To satisfy the "60-second" expectation and still handle 5-year data:
1. Stage 1 scan (fast pass) returns first tiered results in 60 seconds target.
2. Stage 2 scan (deep pass) continues in background to complete full 5-year mining.
3. UI updates progressively as deeper evidence is discovered.

Completion targets:
1. P50 time-to-first-discovery: at most 60 seconds.
2. P90 time-to-first-discovery: at most 120 seconds.
3. Deep 5-year completion target: at most 10 minutes for large inboxes.
4. App remains responsive during all scan phases.

## 14. Discovery Output Criteria

A discovery run is "complete" for a user session when:
1. Candidates are tiered into `Confirmed`, `Likely`, and `Possible/Watchlist`.
2. Each surfaced claim has at least one evidence reason.
3. Claims with contradictions are downgraded automatically.
4. Duplicate candidates are merged under one claim id.
5. Closed or expired claims are excluded from actionable surfaces.

Confidence and trust requirements:
1. `Confirmed` precision target: at least 95%.
2. `Likely` tier may include ambiguity, but must show explanation.
3. Claims below minimum confidence threshold are not shown in main list.

## 15. "File All Confirmed" Criteria

The `File all confirmed` action is done only when:
1. It queues all `Confirmed` claims with `guided_webview` mode.
2. It opens claim filing in WebView sequence with per-claim progress state.
3. Adaptive prefill runs for profile fields and known claim secrets.
4. User can skip, retry, or resume from interruption without losing progress.
5. Submission tracking is written per claim after attestation/confirmation.

Mode handling:
1. `guided_webview`: included in bulk file flow.
2. `track_only`: excluded from WebView bulk filing and shown as tracking-only items.

## 16. Evidence Explainability Criteria

For each surfaced candidate, Claimly must store and render explainable reasons:
1. Signal source type (receipt email, notice email, lifecycle, etc.).
2. Merchant/domain evidence.
3. Date-window overlap signal.
4. Confidence score inputs or summary.
5. Contradiction indicators when present.

Explainability standard:
1. A user can understand in plain language why a claim was suggested.
2. Support/admin can audit the same reasons from backend records.

## 17. Quality Gates Before Public Ramp

Functional gates:
1. Receipt mining captures at least 80% of known purchases in beta test inboxes.
2. Settlement matching correctly identifies obvious merchant/date matches.
3. Bulk `File all confirmed` completes without critical flow breakage.

Reliability gates:
1. False positive rate in surfaced primary list below 10%.
2. Confirmed-tier precision at or above 95%.
3. Scan and scoring jobs retry safely on transient failures.

User trust gates:
1. No unexplained recommendations.
2. No hidden auto-submit behavior.
3. Clear user control for filing actions and review.

## 18. Operational Readiness Criteria

Data and calibration readiness:
1. Weekly calibration run executes and writes suggestions successfully.
2. Feedback loop captures false positives, missed claims, and tier errors.
3. Alias/threshold tuning suggestions are reviewable by admin.

Observability readiness:
1. Instrumented metrics for scan duration, candidate counts, tier distribution, and filing conversion.
2. Alerting for precision degradation and contradiction spikes.
3. Dashboard visibility for discovery lift versus notice-only baseline.

## 19. Launch-Ready Exit Criteria

Aggressive discovery is launch-ready when all are true:
1. End-to-end journey works for beta users from Gmail connect to filed claims.
2. Performance targets and precision targets are met.
3. `File all confirmed` reliably hands off to WebView adaptive prefills.
4. Calibration and feedback loops are running in production.
5. Support playbook exists for false-positive/missed-claim correction.

## 19.1 External Source Governance (Post-Day-7, Required)

To keep aggressive discovery high-coverage and high-trust as new sources are added:
1. Every external source must use source states:
   - `disabled`
   - `shadow`
   - `evidence_only`
   - `tier_likely`
   - `tier_confirmed`
2. Only one source may be promoted per week.
3. Promotion gate requirements:
   - `>= 300` source-derived candidates evaluated in current state
   - `>= 100` source-derived user actions captured
   - two consecutive 7-day windows passing quality/performance gates
4. `tier_confirmed` promotion requires statistical confidence, not point estimate only:
   - lower-bound precision check remains `>= 95%`
5. Maintain a persistent `10%` holdout cohort with source disabled for causal checks.
6. Immediate rollback rules:
   - if `Confirmed` precision falls below `95%` or drops by more than `1.0` percentage point vs baseline: rollback within `60` minutes
   - if provider failure/rate-limit reaches `>= 5%` for 24h: force source to `shadow`

## 20. Day 1 Implementation (Completed)

Day 1 scope delivered in backend (no new user-facing UI yet):
1. Gmail sync now runs dual query lanes:
   - Settlement lane (`settlement/claim/payout` patterns).
   - Receipt lane (`order confirmation/receipt/invoice`) plus top merchant sender filters.
2. Gmail message fetch upgraded from metadata-only to full payload parsing for receipt extraction.
3. Receipt parser implemented for:
   - Merchant/domain detection.
   - Order id extraction.
   - Amount extraction (stored as cents).
   - Purchase date extraction (fallback to message date).
   - Product hint extraction.
4. New purchase timeline persistence table:
   - `public.user_purchase_events` (RLS, indexes, dedupe on `user_id + gmail_message_id`).
5. Receipt-derived discovery signals are now written as `receipt_email` when claim linkage exists.
6. Candidate recompute is triggered after receipt signals are upserted.

Operational note:
1. This step is backend-only and safe to ship behind existing flows while Day 2 matching logic is hardened.

## 21. Day 2 Implementation (Completed)

Day 2 scope delivered in backend (still no forced new UI surfaces):
1. Added SQL purchase matcher function:
   - `public.ingest_user_purchase_matches(p_user_id uuid)`
   - Matches `user_purchase_events` to `claim_aliases` with dedupe on `(user_id, claim_id, source_ref)`.
2. Added hard prechecks before writing `receipt_email` signals:
   - Claim must be active/open and not expired.
   - Country must match (`claim_catalog.country_code` vs inferred purchase country).
   - Purchase window mismatch is rejected when claim windows are known.
   - Region mismatches are rejected when claim has explicit `eligible_regions` and receipt region is known.
3. Added soft handling for ambiguity:
   - Region required but unknown stays allowed with a score penalty (`unverified` status).
   - Date windows with unknown purchase date remain allowed with a penalty.
4. Added claim purchase window fields:
   - `claim_catalog.purchase_start_date`
   - `claim_catalog.purchase_end_date`
5. Added receipt geography fields in purchase timeline:
   - `user_purchase_events.inferred_country_code`
   - `user_purchase_events.inferred_region_code`
6. Wired Gmail sync to execute purchase matching RPC after purchase upsert, then recompute candidates once.

Reliability note:
1. Gmail sync includes compatibility fallback if the new RPC/columns are not migrated yet, to avoid hard failure during staged rollout.

## 22. Day 3 Implementation (Completed)

Day 3 scope delivered in backend scoring and tiering:
1. Added scoring tier function `claim_discovery_score_tier_v3(...)`:
   - Preserves existing tiers (`confirmed`, `likely`, `watchlist`).
   - Tightens `confirmed` with stronger multi-signal and evidence-diversity requirements.
2. Added confidence-band function `claim_discovery_confidence_band(score, tier)`:
   - `high`, `strong`, `medium`, `low`, `none`.
3. Upgraded `recompute_user_claim_candidates(...)` to v3 scoring:
   - Multi-signal weighting by signal type + event context.
   - Recency weighting.
   - Contradiction penalties including:
     - domain mismatch
     - denial events
     - date mismatch
     - region mismatch
     - country mismatch
4. Added richer explainability payloads:
   - `reason_version: 3`
   - confidence band
   - signal/evidence counts
   - contradiction counts
   - weighted top signal evidence list.
5. Minimum surfaced score floor adjusted to `0.42` to reduce low-quality noise.

Outcome:
1. Candidate set is now ranked and tiered with clearer rationale and stronger precision guardrails.

## 23. Day 4 Implementation (Completed)

Day 4 scope delivered as backend-safe unclaimed property integration:
1. Added state source registry table:
   - `public.unclaimed_property_sources`
   - Seeded all US states + DC with active search portal links.
2. Added run/audit table for each search request:
   - `public.unclaimed_property_search_runs`
   - Tracks status, summary, errors, and manual search URL.
3. Added confidence-scored matches table:
   - `public.unclaimed_property_matches`
   - Stores owner/holder/property hints, amount, confidence, confidence band, review status.
4. Added RLS and policies:
   - Users can read their own runs/matches.
   - Users can update review status on their own matches.
   - Service role can ingest/update all rows.
5. Added edge function endpoint:
   - `supabase/functions/unclaimed-property-scan`
   - Inputs: first/last/state/city.
   - Supports provider proxy mode (`UNCLAIMED_PROPERTY_PROXY_URL`) and manual-only fallback.
6. Added confidence constraints and manual-confirm path:
   - Name/city scoring with confidence bands (`high`, `medium`, `low`).
   - Ambiguous low-confidence rows marked `manual_review`.
   - If provider is unavailable, run is marked `manual_review_required` with direct portal URL.

Operational note:
1. This step is backend-first; it does not force new visual app surfaces until Day 6 UX integration.

## 24. Day 5 Implementation (Completed)

Day 5 scope delivered as catalog + alias expansion for long-tail coverage:
1. Expanded `claim_catalog` with adapter-backed claims that were missing from catalog surfaces.
2. Added long-tail metadata fields to catalog:
   - `claim_category` (taxonomy for discovery grouping)
   - `discovery_priority` (priority tuning input)
3. Normalized category and priority assignments across known claim IDs (antitrust, data breach, telemarketing, pricing, education, etc.).
4. Enriched alias graph significantly:
   - Refreshed domain aliases from official claim URLs.
   - Added merchant aliases from brand normalization.
   - Added manual high-value merchant/keyword synonyms for hard matches.
   - Added filtered title-derived keyword aliases (with stopword controls) for broader recall.
5. Added category-priority index to support higher-volume discovery retrieval.

Outcome:
1. Discovery now has broader long-tail claim coverage and better merchant/keyword recall for Day 6+ ranking and UX.

## 25. Day 6 Implementation (Completed)

Day 6 scope delivered in app UX on `ClaimsScreen`:
1. Added tiered discovery presentation backed by `user_claim_candidates`:
   - `Confirmed`
   - `Likely`
   - `Watchlist`
2. Added clear evidence text per surfaced candidate:
   - Top-signal parsing (merchant/domain/date when available).
   - Confidence display from score + confidence band.
3. Added bulk high-confidence action:
   - `File all confirmed` queues all confirmed `guided_webview` claims.
   - Routes user directly to `Run` so filing starts immediately in WebView sequence.
4. Preserved trust and fallback behavior:
   - Discovery cards coexist with full active-claims catalog.
   - Unknown candidate IDs are surfaced as count-only metadata (not broken cards).
   - Existing queue add/payment-gate behavior remains intact.
5. Added Gmail-aware states:
   - Prompt to connect Gmail when disconnected.
   - Loading/error/empty discovery states with concise copy.

Operational note:
1. Day 6 is user-facing and shipped without changing filing adapters or WebView prefill behavior; Day 7 focuses on end-to-end validation and calibration.

## 26. Day 7 Implementation (Completed)

Day 7 scope delivered for integration + beta validation:
1. Added end-to-end discovery telemetry emitter:
   - New shared utility: `src/lib/appEvents.ts`.
   - Writes sanitized events to `public.app_events` with platform + app version metadata.
2. Instrumented discovery flow milestones in `ClaimsScreen`:
   - `discovery_candidates_loaded`
   - `discovery_first_match_ready`
   - `discovery_candidates_load_failed`
   - `discovery_file_all_confirmed_tapped`
   - `discovery_file_all_confirmed_started`
   - `discovery_file_all_confirmed_blocked_payment`
3. Added queue reliability instrumentation at source level:
   - `queue_add_attempted`
   - `queue_add_succeeded`
   - `queue_add_failed`
   - `queue_add_payment_gated`
   - `queue_add_skipped_already_queued`
   - Includes source tags (`catalog`, `discovery_card`, `file_all_confirmed`) for funnel attribution.
4. Added beta feedback capture loop:
   - New in-card action: `Not a match?`
   - Emits `discovery_feedback_reported` with claim id, tier, and score.
5. Added first-pass latency hardening:
   - Fast polling window (10s) during first 120s while waiting for first candidate set.
   - Preserves 60s baseline polling outside first-pass window.
6. Added discovery read models for ops:
   - Migration: `supabase/migrations/20260301193000_ops_discovery_metrics_read_model_v1.sql`
   - Views:
     - `public.ops_discovery_daily_v1`
     - `public.ops_discovery_feedback_daily_v1`

Outcome:
1. Aggressive discovery now has measurable end-to-end funnel telemetry, first-pass latency tracking, and explicit false-positive feedback capture for weekly calibration.
