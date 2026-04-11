# Claim Discovery Unified Master Plan
Date: March 1, 2026
Owner: Claimly Product + Engineering
Status: Single source of truth (consolidated)

## 1. Purpose
This document consolidates the core plan across discovery strategy, build execution, intelligence architecture, and production readiness so execution can run from one place.

Primary goals:
1. Maximize high-quality claim discovery coverage.
2. Protect trust with strict `Confirmed` precision and explainability.
3. Scale discovery sources without introducing noisy or unsafe recommendations.

## 1.1 Maintenance Policy (Single Maintained Plan)
This is the only maintained planning document for discovery and rollout execution.

Rules:
1. Update this document for all planning changes.
2. Do not update superseded planning docs except to fix broken links.
3. Use archived snapshots for historical reference only.

Superseded pointer docs:
1. `docs/AGGRESSIVE_DISCOVERY_SYSTEM_BUILD_DOC_2026-03-01.md`
2. `docs/MAX_COVERAGE_DATA_SOURCE_STRATEGY_2026-03-01.md`
3. `docs/CLAIM_DISCOVERY_INTELLIGENCE_SPEC_2026-03-01.md`
4. `docs/AGGRESSIVE_DISCOVERY_BUILD_NOW_DECISION_MEMO_2026-03-01.md`
5. `docs/PRODUCTION_READINESS_AND_MARKET_REPORT_2026-02-28.md`

Archived snapshots:
1. `docs/archive/discovery-plan-superseded-2026-03-01/`

## 2. Current Status Snapshot (As of March 1, 2026)
Implemented foundation:
1. Day 1-7 aggressive discovery build is complete across ingestion, matching, scoring, UX, telemetry, and ops views.
2. Tiered discovery UX is live (`Confirmed`, `Likely`, `Watchlist`) with evidence lines.
3. Weekly calibration pipeline and suggestion generation are live.

Recent hardening completed:
1. Mode mismatch smoke failure resolved for Amex claim metadata.
2. CI workflow added with required checks:
   - `npx tsc --noEmit`
   - `npm run smoke`
3. High-severity audit issue mitigated (`npm audit --audit-level=high` now clean).
4. Placeholder typo copy replaced in PDF fallback messaging.
5. Numeric calibration gates tightened and standardized.

## 3. Product Standards (Non-Negotiable)
1. `Confirmed` must stay high-trust (`>= 95%` precision target).
2. External trigger signals can boost confidence, but cannot bypass corroborating proof requirements.
3. Contradictions must downgrade or suppress candidates before user surface.
4. Every surfaced candidate must include a machine-readable reason trail.
5. No hidden auto-submit behavior; user remains in control of filing actions.

## 4. Discovery Architecture (Execution View)
Layer A: Settlement intelligence graph
1. Maintain claim catalog, filing windows, class constraints, and freshness.

Layer B: User evidence graph
1. Use consented sources (Gmail read-only, profile, manual proof, optional financial connector later).
2. Store structured evidence with data minimization.

Layer C: Eligibility scoring engine
1. Hard filters: active claim window, geography fit, contradiction checks.
2. Weighted scoring across notice/receipt/profile/transaction-like signals.
3. Tiering output: `confirmed`, `likely`, `watchlist`.

Layer D: Ranking and action orchestration
1. Rank by confidence, urgency, expected value, and friction.
2. Queue `Confirmed` quickly, prompt fast verification for `Likely`, monitor `Watchlist`.

Layer E: Closed-loop learning
1. Use feedback, outcomes, and support corrections to recalibrate weekly.

## 5. Source Strategy and Priority
Priority table:
1. HIBP: high lift, medium precision risk, start first.
2. NHTSA: high lift for auto users, start after HIBP gates.
3. FDA/CPSC: month-2 expansion after HIBP + NHTSA stability.
4. CourtListener/PACER: month-2 moat lane (watchlist-first, then tighten).
5. SEC: specialized lane after core stability.
6. CFPB: watchlist-only weak signal.
7. BBB: skip due low signal quality/high noise.

## 6. Source Graduation State Machine (Required)
Every external source must progress through:
1. `disabled`
2. `shadow`
3. `evidence_only`
4. `tier_likely`
5. `tier_confirmed`

Promotion discipline:
1. Promote only one source per week.
2. No concurrent source promotions.
3. Promotion allowed only after passing all gate criteria (Sections 8 and 9).

## 7. Sequential Rollout Timeline (Fixed Dates)
Window A: March 2-8, 2026
1. HIBP in `shadow` (first 3-4 days), then `evidence_only`.
2. NHTSA remains unpromoted.

Window B: March 9-15, 2026
1. HIBP to `tier_likely` if Window A passes.
2. HIBP `tier_confirmed` influence stays disabled this window.

Window C: March 16-22, 2026
1. NHTSA starts in `shadow` only.
2. No further HIBP promotion in this week.

Window D: March 23-29, 2026
1. NHTSA to `evidence_only`, then `tier_likely` only if stable.
2. No other source promotion in this week.

Month 2 (April 2026+)
1. FDA and CPSC enter same state machine (`shadow` -> `evidence_only` -> `tier_likely`).
2. CourtListener/PACER starts watchlist-first.
3. SEC remains specialized and strictly corroborated.

## 8. Promotion Gates (Must Pass)
Quality and trust:
1. `Confirmed` precision `>= 95%`.
2. No more than `1.0` percentage point precision drop vs baseline.
3. Source mismatch feedback `< 5%` in promotion window.

Reliability:
1. Source scan success `>= 98%`.
2. Provider error/rate-limit `< 2%`.

Performance:
1. P90 time-to-first-discovery `<= 120s`.
2. P95 time-to-first-discovery `<= 180s`.

Business non-inferiority:
1. Discovery queue-add conversion not worse than `10%` below baseline.

Volume minimums:
1. `>= 300` source-derived candidates evaluated.
2. `>= 100` source-derived user actions captured.
3. Two consecutive 7-day windows passing all gates.

## 9. Statistical and Experiment Requirements
1. Do not promote to `tier_confirmed` from point estimate alone.
2. Require lower-bound precision check to remain `>= 95%` at chosen confidence level.
3. Maintain persistent `10%` holdout cohort with source disabled.
4. Compare exposed vs holdout for causal lift and noise before promotion.

## 10. No-Go Triggers and Rollback Matrix
No-go triggers:
1. Source mismatch/false-positive feedback `>= 8%` over rolling 7 days.
2. `Confirmed` precision drops below `95%` or degrades by more than `1.0` percentage point.
3. Source reliability drops below threshold (`< 95%` success for 24h or `>= 5%` provider failures for 24h).

Rollback actions:
1. `SEV-1` precision/trust breach:
   - rollback to previous source state within 60 minutes.
2. `SEV-2` provider reliability breach:
   - force source to `shadow` within 4 hours; pause promotions.
3. `SEV-3` claim-family localized noise spike:
   - claim-level weight clamp and manual review queue within 24 hours.

## 11. Operational Metrics and Telemetry
Track per source and globally:
1. Scan success rate.
2. Provider error and rate-limit rate.
3. Candidate contribution by tier.
4. Mismatch feedback rate.
5. Queue-add conversion and submit conversion.
6. Discovery latency (P50/P90/P95).
7. Source-state exposure rate.
8. Holdout vs exposed deltas.

Existing telemetry assets:
1. `app_events` instrumentation for discovery and queue funnel.
2. Ops read views for daily discovery and feedback.
3. Metrics portal with alerting and drilldowns.

## 12. User Experience and Trust Rules
Card copy must always answer:
1. Why it matched.
2. What is missing.
3. What user should do next.

Tier behavior:
1. `Confirmed`: requires corroborated evidence and no major contradiction.
2. `Likely`: plausible with partial proof.
3. `Watchlist`: monitor, no overclaiming.

## 13. Compliance and Privacy Controls
1. Keep OAuth scope at minimum required (`gmail.readonly`).
2. Keep consent and revocation explicit.
3. Encrypt sensitive tokens and evidence references.
4. Avoid full raw email body retention where structured evidence is sufficient.
5. Maintain full recommendation auditability.

## 14. Launch Readiness Gates
Public launch is allowed only when all hold for at least 7 consecutive days:
1. Crash-free sessions `>= 99.5%`.
2. Runner completion (start -> submit attestation) `>= 65%` on top claims.
3. Queue add failure rate `< 1%`.
4. Provider handoff failure `< 2%`.
5. Support ticket trend for trust/reliability issues is down week-over-week.
6. Discovery precision and source promotion gates remain green.

## 15. Execution Checklist (Operator Runbook)
Weekly operator checklist:
1. Review source-level gate dashboard and holdout deltas.
2. Validate promotion volume minimums are met.
3. Approve or reject source state promotion.
4. Apply threshold/alias adjustments only with two-week evidence.
5. Publish calibration notes with decision and rollback readiness.

Do not:
1. Promote more than one source in the same week.
2. Promote any source on incomplete or low-volume evidence.
3. Override precision/trust gates for growth-only goals.

## 16. Ownership and Cadence
1. Engineering owner: source reliability, state controls, rollback execution.
2. Product owner: promotion decisions, trust copy, user-facing tier policy.
3. Ops owner: monitoring, alert triage, weekly calibration report.
4. Cadence: daily metric triage, weekly promotion review, biweekly threshold review.

## 17. Final Decision Summary
1. Keep aggressive discovery build active.
2. Expand sources sequentially with state-gated governance.
3. Protect `Confirmed` as a trust promise.
4. Use holdouts and statistical confidence before `tier_confirmed` promotion.
5. Scale only after gates remain stable over consecutive windows.

## Appendix A: Full Verbatim Source Text
This appendix intentionally contains full copy-paste source text from superseded docs so all words are in one place.


### BEGIN VERBATIM: docs/archive/discovery-plan-superseded-2026-03-01/AGGRESSIVE_DISCOVERY_SYSTEM_BUILD_DOC_2026-03-01.md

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

### END VERBATIM: docs/archive/discovery-plan-superseded-2026-03-01/AGGRESSIVE_DISCOVERY_SYSTEM_BUILD_DOC_2026-03-01.md


### BEGIN VERBATIM: docs/archive/discovery-plan-superseded-2026-03-01/MAX_COVERAGE_DATA_SOURCE_STRATEGY_2026-03-01.md

# Max Coverage Data Source Strategy
Consolidation note (March 1, 2026): use `docs/CLAIM_DISCOVERY_UNIFIED_MASTER_PLAN_2026-03-01.md` as the single source of truth.
Date: March 1, 2026  
Owner: Claimly Product + Engineering  
Status: Execution-ready (phased rollout)

Related docs:
1. `docs/AGGRESSIVE_DISCOVERY_SYSTEM_BUILD_DOC_2026-03-01.md`
2. `docs/BREACH_INTELLIGENCE_HIBP_WEEK2_SPEC_2026-03-01.md`
3. `docs/CLAIM_DISCOVERY_INTELLIGENCE_SPEC_2026-03-01.md`

## 1. Objective

Define the smartest and most feasible data-source stack for Claimly to maximize real claim discovery without hurting trust.

Primary goal:
1. Increase high-quality claim discovery per user.

Constraint:
1. Keep `Confirmed` precision high enough for user trust and conversion.

## 2. Core Principle

Not all external signals are equal.

Signal classes:
1. **Eligibility trigger signal**: suggests user may qualify (recall/breach/exposure list).
2. **Eligibility proof signal**: directly supports class definition fit (notice ID, receipt, date-window purchase, jurisdiction fit).
3. **Actionability signal**: active filing window + known filing route now.

Rule:
1. A source that is only a trigger signal should not auto-create `Confirmed` candidates by itself.

## 3. Prioritization Matrix

Scoring model for source priority:
1. Discovery lift potential.
2. Precision contribution.
3. Build complexity.
4. Ongoing maintenance burden.
5. Legal/compliance complexity.
6. Time-to-value for beta users.

Decision table:

| Source | Expected Lift | Precision Risk | Build Effort | Ops Burden | Launch Priority |
|---|---:|---:|---:|---:|---|
| HIBP (breach exposures) | High | Medium | Low | Low-Medium | Week 2 |
| NHTSA recalls (VIN-aware) | High (auto users) | Medium | Low-Medium | Low | Week 3 (after HIBP gates) |
| FDA recalls | Medium | Medium-High | Low | Medium | Month 2 (after HIBP + NHTSA stability) |
| CPSC recalls | Medium | Medium | Low-Medium | Medium | Month 2 (after HIBP + NHTSA stability) |
| CourtListener/PACER | Very High (lead-time moat) | Medium | Medium-High | High | Month 2 |
| SEC litigation/enforcement feeds | Medium (niche high value) | Medium | Medium | Medium | Month 2+ |
| CFPB complaint DB | Low-Medium | High | Low | Low | Later / watchlist-only |
| BBB profiles | Low | High | Low | Low | Skip |

## 3.1 Source Graduation States (Required)

Every new external source must move through explicit rollout states:
1. `disabled`: source is implemented but contributes nothing to scoring or UX.
2. `shadow`: source runs in background for observability only (no user-facing impact).
3. `evidence_only`: source evidence can render in card explanations, but cannot raise tier by itself.
4. `tier_likely`: source can raise users into `Likely` when corroboration passes.
5. `tier_confirmed`: source can influence `Confirmed`, but only with first-party corroboration and strict guardrails.

Hard rollout discipline:
1. One source can be promoted to a new state per week (no parallel promotions).
2. Promotion requires all gates in Sections 7 and 8.
3. Any no-go trigger causes immediate rollback by one state or to `disabled` (depending on severity).

## 4. Source-by-Source Strategy

## 4.1 HIBP (Week 2)
Role:
1. Breach exposure enrichment for data-breach claim candidates.

How it adds value:
1. Surfaces breach-linked opportunities users did not know about.
2. Provides explainable evidence in card copy.

Guardrail:
1. HIBP hit is not sufficient for `Confirmed`.

Implementation notes:
1. Backend-only calls (service key secret).
2. Respect provider rate limits and attribution requirements.
3. Add retry/backoff and run status tracking.

## 4.2 NHTSA Recalls (Week 3, after HIBP gates)
Role:
1. VIN-aware auto claim trigger enrichment.

How it adds value:
1. High relevance for vehicle settlements where VIN aligns with affected cohorts.

Guardrail:
1. Use user-provided VIN only (no bulk VIN exploration).
2. Must still match active settlement and date/class rules before promotion.

Implementation notes:
1. Run as a user-scoped enrichment when VIN exists in vault.
2. Keep result as signal until claim catalog cross-match passes.

## 4.3 FDA Recalls (Month 2)
Role:
1. Product recall trigger enrichment for food/drug/device claims.

How it adds value:
1. Expands long-tail discovery where notice emails are rare.

Guardrail:
1. FDA recall alone usually stays `Likely`/`Watchlist` unless purchase evidence exists.

Implementation notes:
1. Match brand/product/date against Gmail purchase timeline.
2. Penalize broad or ambiguous mappings.

## 4.4 CPSC Recalls (Month 2)
Role:
1. Consumer product recall enrichment.

How it adds value:
1. Adds appliance/toy/electronics long-tail opportunities.

Guardrail:
1. CPSC mention alone is weak unless supported by receipt or strong brand/date overlap.

Implementation notes:
1. Prefer official structured data endpoints over scraping.
2. Cache normalized recall entities for alias matching.

## 4.5 CourtListener/PACER (Month 2)
Role:
1. Early settlement intelligence pipeline (moat layer).

How it adds value:
1. Detects new opportunities before broad notice distribution.
2. Improves catalog freshness and deadline urgency ranking.

Guardrail:
1. Early docket signal should usually create `Watchlist` until filing details are verified.

Implementation notes:
1. Daily ingestion with document status gates:
   - preliminary approval found
   - filing portal verified
   - class definition parsed
2. Add human QA checkpoints on high-impact cases.

## 4.6 SEC (Month 2+)
Role:
1. Securities-claim opportunity enrichment for affected users.

How it adds value:
1. Lower-volume but potentially high payout class.

Guardrail:
1. Do not surface without holdings/date-window corroboration from user evidence.

Implementation notes:
1. Treat as specialized lane after core data sources stabilize.

## 4.7 CFPB and BBB
CFPB:
1. Keep as optional weak signal to watchlist only.

BBB:
1. Skip; low direct settlement signal quality and high noise.

## 5. Scoring Framework for External Sources

Add source-specific signal types into `claim_discovery_signals`:
1. `hibp_breach_match`
2. `nhtsa_recall_match`
3. `fda_recall_match`
4. `cpsc_recall_match`
5. `court_early_signal`
6. `sec_case_match`

Initial scoring policy:
1. External source signal contributes confidence boost.
2. `Confirmed` requires at least one corroborating evidence class from existing user evidence graph.
3. Contradictions still apply first (claim closed, date mismatch, geography mismatch, denial signals).

Suggested initial weight tiers:
1. Strong source + corroboration present: promote toward `Confirmed`.
2. Strong source only: `Likely`.
3. Weak source only: `Watchlist`.

## 6. Product Behavior Rules

Card explanation must always answer:
1. Why we think this matches.
2. What is still missing (if not confirmed).
3. What user should do next.

Examples:
1. `Confirmed`: "Matched because we found [source signal] and [receipt/notice evidence]."
2. `Likely`: "Matched from [source], pending direct proof."
3. `Watchlist`: "Potential match; we are monitoring for stronger eligibility evidence."

## 7. Rollout Plan (Sequential, Stage-Gated)

This plan replaces parallel Week 2 rollout. Dates below are fixed to avoid ambiguity.

## Window A: March 2-8, 2026
1. HIBP in `shadow` (first 3-4 days), then `evidence_only`.
2. No NHTSA promotion during this window.

Exit criteria:
1. Source reliability:
   - scan success `>= 98%`
   - provider rate-limit/error `< 2%`
2. Trust and quality:
   - HIBP-derived mismatch feedback `< 5%`
   - `Confirmed` precision remains `>= 95%` and no more than `1.0` percentage point below baseline.
3. Minimum sample size:
   - at least `300` HIBP-derived candidates evaluated.

## Window B: March 9-15, 2026
1. Promote HIBP to `tier_likely` if Window A exits clean.
2. Keep `tier_confirmed` influence disabled for HIBP in this window.

Exit criteria:
1. Non-inferiority:
   - discovered-list queue-add conversion is not worse than `10%` below baseline.
2. Performance:
   - P90 time-to-first-discovery `<= 120s`
   - P95 time-to-first-discovery `<= 180s`
3. Statistical confidence:
   - observed precision and mismatch rates remain in bounds for two consecutive 7-day reads.

## Window C: March 16-22, 2026
1. Start NHTSA in `shadow` only (no tier influence yet).
2. HIBP remains at its last passed state (no new promotion this week).

Exit criteria:
1. NHTSA source reliability and trust gates match Window A thresholds.
2. At least `300` NHTSA-derived candidates evaluated.

## Window D: March 23-29, 2026
1. Promote NHTSA to `evidence_only`, then `tier_likely` if first half of the window is stable.
2. No concurrent promotion of HIBP or other sources in this window.

Exit criteria:
1. NHTSA mismatch `< 5%`.
2. `Confirmed` precision stays `>= 95%` globally and by source-exposed cohort.
3. Queue-add and submit conversion remain within non-inferiority bounds.

## Month 2 (April 2026+)
1. FDA and CPSC begin with the same state machine (`shadow -> evidence_only -> tier_likely`).
2. CourtListener/PACER starts as `watchlist-first` (`shadow` + catalog lead-time only).
3. SEC remains specialized and gated behind holdings/date corroboration.

## 8. Operational Guardrails

Required metrics per source:
1. Scan success rate.
2. Rate-limit and error rates.
3. Candidate contribution by tier.
4. User mismatch feedback rate.
5. Queue add and submit conversion from source-derived cards.
6. Source-state exposure rate (what percent of users are exposed by state).
7. Holdout cohort delta versus source-exposed cohort.

Minimum decision volume before promotion:
1. At least `300` source-derived candidates evaluated in the current state.
2. At least `100` source-derived user actions (queue-add or dismiss/reject) recorded.
3. At least `2` consecutive 7-day windows passing all gates.

Statistical confidence requirement:
1. Do not promote to `tier_confirmed` on point estimate alone.
2. Require lower-bound confidence check on precision:
   - lower bound must still be `>= 95%` at chosen confidence level.
3. Keep a persistent `10%` holdout cohort with source disabled for causal lift/noise checks.

No-go triggers:
1. Source-derived mismatch/false-positive feedback reaches `>= 8%` over a rolling 7-day window.
2. `Confirmed` precision falls below `95%` or drops by more than `1.0` percentage point vs baseline.
3. Provider reliability degrades:
   - scan success rate `< 95%` for 24h, or
   - provider failures `>= 5%` for 24h.

Rollback matrix:
1. `SEV-1`: precision breach (`Confirmed < 95%` or major trust regression)
   - action: immediate rollback to previous source state within `60` minutes
   - owner: on-call engineering + product
2. `SEV-2`: provider degradation (`>= 5%` failures for 24h)
   - action: pause promotions and force source to `shadow` within `4` hours
   - owner: engineering
3. `SEV-3`: localized mismatch spike on specific claim family
   - action: claim-level weight clamp + manual review queue within `24` hours
   - owner: product ops + engineering

## 9. Expected Business Impact (Scenario-Based)

Conservative:
1. +10% to +20% discovery lift.

Base case:
1. +20% to +40% discovery lift with stable precision.

Aggressive upside:
1. Significant lift if early-intel layer (CourtListener/PACER) is tuned and trusted.

Note:
1. Revenue outcomes are downstream of precision and conversion quality, not raw candidate count alone.

## 10. What to Build Now vs Later

Build now:
1. HIBP
2. Source-level metrics and strict tier guardrails
3. Source state machine (`disabled/shadow/evidence_only/tier_likely/tier_confirmed`)
4. Holdout cohort and promotion-governance dashboards

Build next:
1. NHTSA
2. FDA
3. CPSC

Build after launch hardening:
1. CourtListener/PACER
2. SEC lane

Skip:
1. BBB

## 11. Final Recommendation

1. Execute HIBP first using stage gates (`shadow -> evidence_only -> tier_likely`) across March 2-15, 2026.
2. Start NHTSA only after HIBP passes two consecutive weekly gates; then apply the same stage progression.
3. Add FDA + CPSC only after HIBP and NHTSA are stable under holdout comparisons.
4. Keep CourtListener/PACER as strategic moat in Month 2, watchlist-first, not a launch blocker.
5. Preserve scoring discipline: external trigger signals boost confidence but never bypass proof requirements.

### END VERBATIM: docs/archive/discovery-plan-superseded-2026-03-01/MAX_COVERAGE_DATA_SOURCE_STRATEGY_2026-03-01.md


### BEGIN VERBATIM: docs/archive/discovery-plan-superseded-2026-03-01/CLAIM_DISCOVERY_INTELLIGENCE_SPEC_2026-03-01.md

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

### END VERBATIM: docs/archive/discovery-plan-superseded-2026-03-01/CLAIM_DISCOVERY_INTELLIGENCE_SPEC_2026-03-01.md


### BEGIN VERBATIM: docs/archive/discovery-plan-superseded-2026-03-01/AGGRESSIVE_DISCOVERY_BUILD_NOW_DECISION_MEMO_2026-03-01.md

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

### END VERBATIM: docs/archive/discovery-plan-superseded-2026-03-01/AGGRESSIVE_DISCOVERY_BUILD_NOW_DECISION_MEMO_2026-03-01.md


### BEGIN VERBATIM: docs/archive/discovery-plan-superseded-2026-03-01/PRODUCTION_READINESS_AND_MARKET_REPORT_2026-02-28.md

# Claimly Native Production Readiness And Market Report
Consolidation note (March 1, 2026): consolidated discovery and rollout planning now lives in `docs/CLAIM_DISCOVERY_UNIFIED_MASTER_PLAN_2026-03-01.md`.
Date: February 28, 2026  
Repo snapshot: local workspace at `c:\Users\Ulofe\Downloads\claimly-native`

## Executive Verdict
Claimly is **ready for controlled beta/internal testing**, but **not ready for full public production launch** yet.

Reason:
1. Core flows are working and compile.
2. Key UX and runner reliability issues were addressed.
3. There are still release blockers in QA, ops, and consistency that can create user trust issues at scale.

## Scope Of This Audit
This report combines:
1. Current codebase inspection.
2. Local validation commands (`tsc`, smoke, audit).
3. Existing project handoff/readiness docs.
4. External market/compliance signals (linked in Sources).

## What Has Been Implemented (Confirmed)
## Product And UX
1. Claim cards show both `ID/No ID` and `Proof/No Proof`.
2. Profile page legal/account links use:
   - `https://tryclaimly.app/privacy`
   - `https://tryclaimly.app/terms`
   - `https://tryclaimly.app/delete-account`
3. Missing-ID flow in `SecretsGateModal` includes:
   - `I have my ID`
   - `I don't have/can't find ID`
   - `Send to admin`
   - `Download claim form`

## Claim Runner Reliability
1. External payout/provider handoff is implemented for known providers (`paypal.com`, `venmo.com`, `cash.app`, etc.) and related URI schemes.
2. Submission auto-detection has been hardened to reduce false positives:
   - URL + title confirmation signal required.
   - Additional navigation/time/stability gating.
3. WebView resilience includes retry/fallback paths and external browser fallback actions.

## Monetization / Launch Mode
1. Stripe is currently disabled by feature flag:
   - `ENABLE_STRIPE = false` in `src/lib/featureFlags.ts`.
2. Gmail OAuth remains enabled.

## Build / Release Plumbing
1. EAS config includes:
   - `preview` internal APK build.
   - `production` AAB build with auto increment.
2. `expo-updates` is configured in `app.config.js`.

## Validation Evidence (Today)
## Passing
1. TypeScript compile:
   - `npx tsc --noEmit` passed.

## Failing
1. Smoke suite:
   - `npm run smoke` failed with one real failure:
   - Mode mismatch for `visa-mastercard-discover-amex-antitrust-illinois-4b7d2f19`
     - claim catalog mode: `track_only`
     - adapter mode: `guided_webview`
2. Dependency audit:
   - `npm audit --omit=dev` reports 1 high severity vulnerability (`minimatch` ReDoS chain).

## Release Ops Gaps
1. No CI workflows found (`.github/workflows` missing).
2. No unit/integration/E2E framework detected (Jest/Vitest/Detox/Playwright absent).

## Readiness Scorecard (0-5)
1. Product UX clarity: **4/5**
2. Core filing flow capability: **4/5**
3. Reliability under real-world variance: **3/5**
4. Data quality and claim consistency: **3/5**
5. Security/privacy/compliance posture: **3/5**
6. Release engineering and QA automation: **2/5**
7. Market readiness and positioning: **3/5**

Overall: **3.1/5** (beta-ready, not broad-production ready).

## Production Blockers (Must Fix Before Public Launch)
## P0
1. Fix smoke failure mode mismatch for Visa/MC/Discover claim.
2. Add a CI gate with at minimum:
   - `npx tsc --noEmit`
   - `npm run smoke`
   - failure on non-zero exit.
3. Resolve/mitigate the high-severity audit finding or document accepted risk and compensating controls.

## P1
1. `ClaimsScreen` currently swallows add-to-queue errors in one path (`catch` is ignored), which can feel like "button did nothing".
2. WebView runner still relies on host allowlists for external payment handoff; unknown domains may still fail.
3. Remove/replace placeholder copy still visible to users:
   - `"PDF filing and miling coming soon."` typo and ambiguous state messaging.

## P2
1. Add crash/error observability (Sentry or equivalent).
2. Add explicit release runbook with go/no-go checklist and rollback steps.

## Tracked Hardening Tasks (Next Sprint)
1. Fix claim/adapters consistency mismatch:
   - Align `visa-mastercard-discover-amex-antitrust-illinois-4b7d2f19` mode in catalog and adapter.
2. Remove silent failures:
   - Show user-facing error when `queue.add()` fails in `ClaimsScreen`.
3. Clean user copy issues:
   - Replace `"PDF filing and miling coming soon."` with final approved copy.
4. Improve payout/provider resilience:
   - Expand external browser handoff host list from real beta telemetry.
5. Add release gates in CI:
   - Require `npx tsc --noEmit` and `npm run smoke` on every merge.
6. Address dependency risk:
   - Resolve or document mitigation for the `npm audit` high vulnerability.
7. Add production observability:
   - Crash reporting + key flow metrics (runner start, submit attestation, provider handoff failures).
8. Add launch runbook:
   - One-page go/no-go and rollback procedure for Play releases.

## Private Metrics Portal Implementation Plan (One By One)
Goal: private metrics at `tryclaimly.app` with strong access control and fast time-to-value.

Step 1. Define v1 metrics contract (no code changes yet)
1. Lock the first KPI set:
   - runner sessions started
   - submit attestations
   - allowlist blocks
   - browser handoff count and rate
   - run errors
   - queue add failures
2. Define date windows and dimensions:
   - last 24h, 7d, 30d
   - by claim, platform, app version.
3. Exit criteria:
   - one agreed KPI dictionary in doc.

### KPI Dictionary V1 (Locked 2026-02-28)
Use windows: `24h`, `7d`, `30d`.  
Dimensions: `claim_id`, `platform`, `app_version`.

| KPI | Source | Formula (windowed) | Alert Threshold | Owner | Breach Action |
| --- | --- | --- | --- | --- | --- |
| runner_sessions_started | `adapter_runtime_events` | `count(distinct session_id where event_name='session_started')` | `< 70%` of prior 7d daily baseline | Eng | Check recent releases, app uptime, and routing regressions. |
| submit_attestation_rate | `adapter_runtime_events` | `distinct sessions with event_name='submit_attested' / runner_sessions_started` | `< 0.65` (7d) | Product + Eng | Inspect top failing claims, review runner errors and allowlist blocks. |
| allowlist_block_rate | `adapter_runtime_events` | `distinct sessions with event_name='allowlist_blocked' / runner_sessions_started` | `> 0.08` (24h) | Eng | Identify top blocked hosts, patch allowlist or provider handoff rules. |
| browser_handoff_rate | `adapter_runtime_events` | `distinct sessions with event_name='opened_in_external_browser' / runner_sessions_started` | `> 0.25` (24h) or sudden spike `> 2x` 7d avg | Eng | Verify host list quality and broken in-webview routes. |
| run_error_rate | `adapter_runtime_events` | `distinct sessions with event_name='run_error' / runner_sessions_started` | `> 0.10` (24h) | Eng | Segment by host/status code/app version and triage top claim breakpoints. |
| user_submitted_claims | `user_claim_submissions` | `count(distinct (user_id, claim_id) where last_submitted_at in window)` | `> 20%` drop vs prior 7d avg | Product Ops | Check top claim friction, support tickets, and UI messaging regressions. |
| queue_add_failure_rate | `app_events` | `count(event_name='queue_add_failed') / count(event_name='queue_add_attempted')` | `> 0.01` (7d) | Eng | Fix add-to-queue error path and release hotfix if needed. |

Notes:
1. `queue_add_failure_rate` requires instrumentation events:
   - `queue_add_attempted`
   - `queue_add_failed`
2. Use the same KPI thresholds in dashboard cards and alert rules.

Step 2. Create read model in Supabase
1. Use existing telemetry tables:
   - `app_events`
   - `adapter_runtime_events`
   - `user_claim_submissions`
   - `adapter_health_snapshots`
2. Add SQL views/materialized views for dashboard reads.
3. Exit criteria:
   - one SQL query returns each KPI under 1s for 30d window.

Step 3. Secure access before UI
1. Add admin-only access checks:
   - authenticated user must exist in `user_roles` with `admin`.
2. Keep an unguessable path only as a convenience layer, not as security.
3. Optional but recommended:
   - Cloudflare Access or equivalent edge auth gate.
4. Exit criteria:
   - non-admin users cannot fetch metrics endpoints.

### Step 3 Implementation Status (Completed 2026-02-28)
1. Added Edge Function endpoint: `supabase/functions/ops-metrics-snapshot/index.ts`.
2. Endpoint requires a valid authenticated user token and calls `public.ops_kpi_snapshot_v1(...)` using that user context.
3. Admin authorization is enforced by SQL (`current_user_is_admin()` inside `ops_kpi_snapshot_v1`), so non-admin users receive `403`.
4. Supported filters:
   - `window`: `24h` | `7d` | `30d`
   - `claim_id`
   - `platform`
   - `app_version`
5. Endpoint can be called from the private web route (unguessable URL optional), but security is role-based, not path-based.
6. Function gateway config added in `supabase/config.toml`:
   - `[functions.ops-metrics-snapshot] verify_jwt = false`
   - Function still validates JWT and admin role in code and SQL before returning data.

Step 4. Build minimal dashboard page
1. Add one private route on `tryclaimly.app` for v1 dashboard.
2. Show only core KPI cards + trend lines + top failing claims table.
3. Add filters:
   - date range
   - platform
   - claim.
4. Exit criteria:
   - page loads reliably and supports daily triage decisions.

### Step 4 Implementation Status (Completed 2026-02-28)
1. Added private static dashboard page:
   - `site/ops-metrics-2f8c9d4a.html`
2. Dashboard includes:
   - KPI snapshot cards
   - daily trend lines (submit attestation rate, run error rate, queue add failure rate)
   - top failing claims table
   - filters for window, claim, platform, app version
3. Dashboard auth/data flow:
   - admin signs in via Supabase auth on the page
   - page calls `ops-metrics-snapshot` Edge Function
   - function enforces admin-only role checks before returning data
4. Supporting updates:
   - `ops-metrics-snapshot` now returns snapshot + daily trends + top failing claims + filter lookup lists
   - `site/README.md` updated with hosting and usage notes

Step 5. Add drilldowns for actionability
1. Click-through from KPI to claim-level detail:
   - claim id
   - error type
   - host/domain
   - app version.
2. Add export CSV for weekly ops review.
3. Exit criteria:
   - you can identify top 3 breakpoints in under 5 minutes.

### Step 5 Implementation Status (Completed 2026-02-28)
1. Added admin-only SQL drilldown RPC:
   - `public.ops_kpi_drilldown_v1(...)`
   - migration: `supabase/migrations/20260228043000_ops_metrics_drilldown_v1.sql`
2. Drilldown rows include:
   - `claim_id`
   - `event_group` (`run_error`, `allowlist_blocked`, `browser_handoff`)
   - `error_type` (reason/source classification)
   - `host`/domain
   - `app_version`
   - `sessions_affected`, `events_count`, `last_seen_at`
3. `ops-metrics-snapshot` now returns drilldown data and lookup lists for the dashboard.
4. Dashboard upgrades in `site/ops-metrics-2f8c9d4a.html`:
   - clickable KPI cards that jump to drilldown with event-group focus
   - drilldown table with claim/error/host/version breakdown
   - CSV export button for weekly ops review

Step 6. Alerting (high ROI, low complexity)
1. Add threshold alerts for:
   - runner error spike
   - handoff failure spike
   - submission attestation drop.
2. Route alerts to email/Slack.
3. Exit criteria:
   - alerts fire in staging test and contain direct dashboard links.

### Step 6 Implementation Status (Completed 2026-02-28)
1. Added Edge Function endpoint: `supabase/functions/ops-metrics-alerts/index.ts`.
2. Added alert dispatch + cooldown history table:
   - migration: `supabase/migrations/20260228070000_ops_metrics_alerting_v1.sql`
   - table: `public.ops_alert_dispatch_log`
3. Added cron schedule:
   - job name: `ops-metrics-alerts-15m`
   - triggers every 15 minutes and calls `ops-metrics-alerts` with service-role auth.
4. Alert rules now implemented in function code:
   - runner error spike (`run_error_rate` 24h > 10%)
   - browser handoff spike (24h > 25% or >2x 7d baseline)
   - submit attestation drop (7d below floor or 24h sharp drop vs 7d baseline)
5. Alerts include direct dashboard URL:
   - default: `https://tryclaimly.app/ops-metrics-2f8c9d4a`
   - configurable by `OPS_METRICS_DASHBOARD_URL`.

Step 7. Hardening and retention
1. Add retention policy and table/index review.
2. Add basic audit logging for dashboard access.
3. Add fallback status page if metrics query path is degraded.
4. Exit criteria:
   - stable weekly operation with no manual SQL dependence.

### Step 7 Implementation Status (Completed 2026-02-28)
1. Added hardening/retention migration:
   - `supabase/migrations/20260228082000_ops_metrics_hardening_retention_v1.sql`
2. Added dashboard access audit table:
   - `public.ops_dashboard_access_log`
   - stores access outcome (`ok`/`unauthorized`/`forbidden`/`error`) and request context
3. Added retention cleanup function + schedule:
   - function: `public.ops_metrics_cleanup_retention_v1(keep_days)`
   - cron job: `ops-metrics-retention-daily` (runs daily at 03:25 UTC)
   - currently cleans old rows in:
     - `ops_alert_dispatch_log`
     - `ops_dashboard_access_log`
4. Added index hardening for main ops query sources:
   - `adapter_runtime_events`
   - `app_events`
   - `user_claim_submissions`
5. Added access-audit writes in:
   - `supabase/functions/ops-metrics-snapshot/index.ts`
6. Added fallback status page:
   - `site/ops-metrics-status-2f8c9d4a.html`
7. Added worker route mapping:
   - `workers/ops-metrics-route.ts`
   - supports:
     - `/ops-metrics-status-2f8c9d4a`
     - `/ops-metrics-status-2f8c9d4a.html`
8. Fallback checks validate expected liveness behavior without admin login:
   - Supabase auth health endpoint (`200`)
   - `ops-metrics-snapshot` unauth response (`401` expected, confirms function reachability)
   - `ops-metrics-alerts` unauth response (`401` expected, confirms function reachability)

### Step 7 Live Deployment Status (2026-02-28)
1. Cloudflare worker `claimly-ops-metrics-route` deployed with route triggers:
   - `tryclaimly.app/ops-metrics-2f8c9d4a*`
   - `tryclaimly.app/ops-metrics-status-2f8c9d4a*`
2. Verified live responses:
   - `https://tryclaimly.app/ops-metrics-2f8c9d4a` serves dashboard page
   - `https://tryclaimly.app/ops-metrics-status-2f8c9d4a` serves fallback status page

Stop rules to avoid diminishing returns:
1. Ship after Step 4 for immediate value.
2. Do not build advanced forecasting before alerting and drilldowns are stable.
3. Add new charts only if they change weekly product decisions.

## User Problems Most Likely In Production (If Launched Today)
1. Some users may be unable to complete payout provider steps if provider host is not yet on handoff list.
2. Some users may think "Add to queue" failed silently.
3. Some legitimate submissions may not auto-mark if user does not tap `I submitted` and page signals are weak.
4. Inconsistent claim-mode metadata can cause confusing UX for specific claims.

## Market Assessment
## Market Signal
1. Class action activity remains high.  
   - Duane Morris 2025 review reports 1,441 decisions analyzed and notes top settlement totals of about $42B for 2024.
   - Duane Morris 2026 review reports 1,761 decisions analyzed and notes top settlement totals of about $79B for 2025.
   Inference: persistent litigation/settlement volume supports ongoing consumer demand for claim discovery/filing assistance.

2. Fraud/scam risk around settlements is real and visible to consumers.  
Inference: trust, verification, and transparent official-source routing are product-critical, not optional.

## Competitive Landscape (Practical)
1. DIY/manual route:
   - Users find notices themselves and file directly.
   - Weakness: low follow-through and missed deadlines.
2. Aggregator/content sites:
   - Good for discovery, weak on end-to-end completion.
3. Law-firm-led mass claims:
   - Strong legal backing, slower/high-friction consumer UX.
4. Claimly's best wedge:
   - "Discovery + guided completion + status tracking" in one mobile flow.

## Strategic Positioning Recommendation
1. Position as **"trusted filing copilot"** rather than automation magic.
2. Lead trust messages with:
   - official URL transparency,
   - clear user-submits-finally wording,
   - secure handling language,
   - anti-scam education.
3. Keep beta pricing simple while Stripe is off:
   - free beta access,
   - capture conversion intent events for later monetization tuning.

## Login Friction Strategy (Decision)
Decision: use **progressive auth**, not hard login at app entry.

Why this is better for Claimly:
1. Lower top-of-funnel dropoff:
   - users can browse claims first, then decide to commit.
2. Keeps required trust/compliance controls:
   - account needed only when data must persist or sensitive actions happen.
3. Better perceived value before signup:
   - users see claim relevance before entering credentials.

Recommended auth gates:
1. No login required:
   - browse claims
   - search/filter claims
   - view claim details
2. Login required:
   - add claim to queue
   - start/run guided filing
   - connect Gmail
   - submission tracking history
   - payout tracking or future payment actions

Implementation notes:
1. Keep Google OAuth as primary CTA and email/password as secondary.
2. On gated action, show a lightweight auth interstitial:
   - "Create account to save progress and track filing."
3. After successful auth, return user to original action context.

Success metrics to track:
1. Claim detail -> add-to-queue conversion rate.
2. Auth start -> auth success rate.
3. Time-to-first-queued-claim.
4. Week-1 retention for users who completed first queue action.

## Google Play / Compliance Reality
1. Internal testing tracks do not replace full policy readiness.
2. Production release must have accurate declarations (including Data safety forms) aligned with real app behavior.
3. OAuth and financial/identity adjacent flows raise the bar for trust/compliance review quality.

## 30-Day Launch Plan (Recommended)
## Week 1: Stabilize Launch Gates
1. Fix smoke mismatch.
2. Fix silent queue-add error path.
3. Replace remaining placeholder/typo copy.
4. Expand external provider host coverage from observed beta logs.

## Week 2: QA + Automation
1. Add CI workflow with required checks.
2. Add deterministic regression tests for:
   - auth signup/signin messaging,
   - queue add/remove,
   - runner URL handoff logic,
   - submission tracking transitions.

## Week 3: Trust + Compliance
1. Finalize Play Console Data safety submission.
2. Verify privacy/terms/delete-account pages are live and aligned with app behavior.
3. Add in-app trust cues and anti-scam guidance.

## Week 4: Controlled Scale
1. Expand from internal to wider closed test cohort.
2. Gate full production launch on metric thresholds below.

## Go/No-Go Metrics
Ship public only if all are true for at least 7 consecutive days:
1. Crash-free sessions >= 99.5%.
2. Runner completion (start -> user submit attestation) >= 65% on top claims.
3. Queue add failure rate < 1%.
4. Payment/provider handoff failure < 2% of provider attempts.
5. Support tickets about "wrong status / could not submit / stuck page" trending downward week-over-week.

## What Adds The Extra +0.5 (From ~7.5 To ~8.0)
After core hardening tasks are done, these are the specific improvements that raise confidence further:

1. CI reliability gates (+0.15)
   - Every merge must pass:
     - `npx tsc --noEmit`
     - `npm run smoke`
   - No manual bypass for release branches.

2. Production observability (+0.20)
   - Add crash reporting and flow metrics for:
     - runner starts
     - submit attestations
     - payout/browser handoff failures
     - queue-add failures
   - Add alerting thresholds so regressions are caught quickly.

3. Verified beta stability window (+0.15)
   - 2-4 weeks of clean tester data meeting launch gates:
     - crash-free sessions >= 99.5%
     - queue add failure < 1%
     - handoff failure < 2%
     - support ticket trend improving

Why this matters:
1. 7.5 means "functionally solid and mostly stable."
2. 8.0 means "operationally dependable under real user volume."

## Final Recommendation
Do **not** do broad public production launch today.  
Proceed with:
1. Internal/closed beta expansion.
2. Fast blocker fixes.
3. CI + compliance hardening.
4. Public launch only after launch-gate metrics are green.

## Sources
1. Duane Morris Class Action Review 2025 press release (filing/settlement signal):  
   `https://www.duanemorris.com/pressreleases/duane_morris_class_action_review_2025_a_comprehensive_analysis_of_class_action_litigation_0125.html`
2. Duane Morris Class Action Review 2026 press release (updated filing/settlement signal):  
   `https://www.duanemorris.com/pressreleases/duane_morris_class_action_review_2026_comprehensive_analysis_class_action_litigation_0126.html`
3. FTC consumer advisory on fake settlement websites (trust/scam risk signal):  
   `https://consumer.ftc.gov/equifax-data-breach-beware-fake-settlement-websites`
4. Google Play testing tracks (internal/closed/open behavior and caveats):  
   `https://support.google.com/googleplay/android-developer/answer/9845334`
5. Google Play Data safety requirements:  
   `https://support.google.com/googleplay/android-developer/answer/10787469`
6. Android guidance for declaring data use:  
   `https://developer.android.com/privacy-and-security/declare-data-use`

### END VERBATIM: docs/archive/discovery-plan-superseded-2026-03-01/PRODUCTION_READINESS_AND_MARKET_REPORT_2026-02-28.md

