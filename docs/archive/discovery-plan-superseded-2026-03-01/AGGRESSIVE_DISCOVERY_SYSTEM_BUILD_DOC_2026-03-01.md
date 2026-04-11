# Aggressive Discovery System Build Doc
Consolidation note (March 1, 2026): use `docs/CLAIM_DISCOVERY_UNIFIED_MASTER_PLAN_2026-03-01.md` as the single source of truth.
Date: March 1, 2026  
Owner: Claimly Product + Engineering  
Status: Implemented (Beta-Ready), calibrated rollout in progress

Related docs:
1. `docs/CLAIM_DISCOVERY_INTELLIGENCE_SPEC_2026-03-01.md`
2. `docs/AGGRESSIVE_DISCOVERY_BUILD_NOW_DECISION_MEMO_2026-03-01.md`
3. `docs/AGGRESSIVE_DISCOVERY_FLOOR_EXECUTION_PLAN_2026-03-01.md`
4. `docs/BREACH_INTELLIGENCE_HIBP_WEEK2_SPEC_2026-03-01.md`
5. `docs/MAX_COVERAGE_DATA_SOURCE_STRATEGY_2026-03-01.md`

## 1. System Goal

Claimly now runs an aggressive, evidence-driven discovery system to find claims users are likely eligible for, including claims they were never directly notified about.

Core goals:
1. Maximize discovery coverage.
2. Keep trust high via strict confidence tiers and contradiction penalties.
3. Convert high-confidence discoveries into guided filing flow fast.

## 2. What Was Built (Day 1 to Day 7)

### Day 1: Receipt Mining Foundation
1. Gmail sync expanded to dual lanes:
   - settlement notice lane
   - receipt/order lane
2. Full payload parsing added for receipts.
3. Structured extraction for merchant, date, amount, order id, product hints.
4. New purchase timeline persistence table:
   - `public.user_purchase_events`

### Day 2: Purchase-to-Settlement Matching
1. Matching function added:
   - `public.ingest_user_purchase_matches(p_user_id uuid)`
2. Hard gates added for claim status, date window, country/region mismatch.
3. Soft penalties for unknown-but-plausible cases.
4. Match writes discovery signals for candidate recomputation.

### Day 3: Scoring and Tiering
1. Tier function added:
   - `public.claim_discovery_score_tier_v3(...)`
2. Confidence band function added:
   - `public.claim_discovery_confidence_band(...)`
3. Candidate recompute upgraded:
   - `public.recompute_user_claim_candidates(p_user_id uuid)`
4. Contradictions now directly penalize/downgrade candidates.
5. Explainability payload includes top signals and contradiction counts.

### Day 4: Unclaimed Property Integration
1. Added source registry, run table, and match table:
   - `public.unclaimed_property_sources`
   - `public.unclaimed_property_search_runs`
   - `public.unclaimed_property_matches`
2. Added edge function:
   - `supabase/functions/unclaimed-property-scan`
3. Confidence-banded match handling with manual-review path.

### Day 5: Catalog and Alias Expansion
1. Claim catalog enriched for long-tail discovery coverage.
2. Alias graph expanded for domains/merchants/keywords.
3. Category + priority metadata added for retrieval/ranking.
4. Added category-priority index for scale.

### Day 6: Discovery UX Layer
1. Claims screen now renders tiered candidate sections:
   - `Confirmed`
   - `Likely`
   - `Watchlist`
2. Per-candidate evidence summary shown.
3. `File all confirmed` bulk action implemented for guided claims.
4. Full active-claims list remains as fallback surface.

### Day 7: Integration and Beta Validation Instrumentation
1. Discovery telemetry pipeline added to `app_events`.
2. Queue source attribution added (`catalog`, `discovery_card`, `file_all_confirmed`).
3. In-card mismatch feedback capture added:
   - `Not a match?`
4. First-pass latency hardening added (10s poll window for first 120s).
5. Ops read models added for daily monitoring and calibration.

## 3. Current Architecture

## 3.1 Ingestion Layer
1. Gmail sync classifies settlement emails and receipt emails.
2. Receipt parser writes normalized purchase events.
3. Discovery signal ledger receives evidence rows.

Primary entities:
1. `gmail_update_events`
2. `user_purchase_events`
3. `claim_discovery_signals`

## 3.2 Matching Layer
1. Alias-driven claim matching against merchant/domain/keyword map.
2. Pre-filtering with geography/date/status constraints.
3. Deduping by user + claim + source reference.

Primary entities:
1. `claim_aliases`
2. `claim_catalog`

## 3.3 Scoring Layer
1. Weighted multi-signal scoring.
2. Tier mapping into `confirmed`, `likely`, `watchlist`.
3. Confidence band generation (`high`, `strong`, `medium`, `low`).
4. Contradiction-aware suppression for unreliable candidates.

Primary entities:
1. `user_claim_candidates`

## 3.4 UX Action Layer
1. Tiered discovery appears on Claims screen.
2. High-confidence bulk CTA:
   - `File all confirmed`
3. Bulk action queues guided claims and hands off to Run/WebView flow.

## 3.5 Telemetry + Ops Layer
1. New reusable emitter:
   - `src/lib/appEvents.ts`
2. Discovery + queue funnel events written to `public.app_events`.
3. Ops daily views power beta quality tracking:
   - `public.ops_discovery_daily_v1`
   - `public.ops_discovery_feedback_daily_v1`

## 4. Discovery Event Taxonomy (Live)

Discovery readiness and latency:
1. `discovery_candidates_loaded`
2. `discovery_first_match_ready`
3. `discovery_candidates_load_failed`

Bulk filing funnel:
1. `discovery_file_all_confirmed_tapped`
2. `discovery_file_all_confirmed_started`
3. `discovery_file_all_confirmed_blocked_payment`

Queue reliability by source:
1. `queue_add_attempted`
2. `queue_add_succeeded`
3. `queue_add_failed`
4. `queue_add_payment_gated`
5. `queue_add_skipped_already_queued`

Feedback loop:
1. `discovery_feedback_reported`

OAuth/connect signal:
1. `discovery_connect_gmail_cta_tapped`
2. `discovery_connect_gmail_success`

## 5. User Journey (Implemented)

1. User opens Claims screen.
2. If Gmail disconnected, system prompts Gmail connect.
3. Discovery scan runs and candidates are tiered.
4. User sees evidence-backed cards by confidence.
5. User can:
   - add single claim from card
   - bulk start with `File all confirmed`
   - report mismatch (`Not a match?`)
6. Guided claims route to Run/WebView for adaptive prefill filing.

## 6. Guardrails and Trust Controls

1. `Confirmed` tier requires stronger multi-signal quality.
2. Contradictions (domain/date/region/country/denial) reduce confidence and block confirmed promotion.
3. Closed or expired claims filtered out of action surfaces.
4. Telemetry payload sanitizer blocks sensitive keys.
5. Evidence explanations are included for surfaced candidates.

## 7. Migration and Deployment Notes

Applied migrations include discovery steps 1 to 10 and Day 7 ops views.

During remote push, two issues were fixed and then successfully applied:
1. `20260301161000_claim_discovery_step8_scoring_v3.sql`
   - fixed syntax issue in recompute function CTE/insert block.
2. `20260301180000_claim_discovery_step10_catalog_expansion.sql`
   - made manual alias seed FK-safe by inserting only for claim ids present in `claim_catalog`.

Final remote state:
1. Migrations are synced through `20260301193000`.

## 8. Operational Monitoring (Now Available)

Daily system health:
1. `ops_discovery_daily_v1`
   - discovery load volume
   - first-match readiness
   - failure counts
   - file-all funnel conversion
   - queue-add success rate from discovery cards
   - average elapsed discovery time

Daily calibration input:
1. `ops_discovery_feedback_daily_v1`
   - mismatch reports by claim and tier

## 9. Current Evaluation

Readiness assessment:
1. Beta readiness: strong.
2. Public scale readiness: good but still calibration-dependent.

Quality summary:
1. Discovery architecture is complete across ingestion, matching, scoring, UX, telemetry, and ops reporting.
2. Main remaining risk is precision drift on long-tail claims without enough beta correction volume.
3. System is now measurable enough to tune weekly with real user data.

Current practical rating:
1. Beta: around 8/10.
2. Public wide rollout: around 7 to 7.5/10 until two-week calibration targets are met.

## 10. Immediate Next Actions

1. Run a 14-day beta calibration cycle with weekly calibration output review.
2. Use fixed go/no-go gates during calibration:
   - `Confirmed` precision `>= 95%`
   - false-positive feedback rate `< 3` per 100 active users
   - P90 time-to-first-discovery `<= 120s`
   - claim-start conversion from discovered list `>= 40%`
3. Run external-source expansion under explicit source states:
   - `disabled` -> `shadow` -> `evidence_only` -> `tier_likely` -> `tier_confirmed`
4. Enforce promotion volume + stability requirements before each state move:
   - at least `300` source-derived candidates
   - at least `100` source-derived user actions
   - two consecutive 7-day windows passing all gates
5. Keep a persistent `10%` holdout cohort with source disabled for causal lift/noise checks.
6. Apply alias/threshold changes only when supported by two consecutive weekly calibration runs.
7. Freeze schema changes during active beta unless blocker-level issues appear.
