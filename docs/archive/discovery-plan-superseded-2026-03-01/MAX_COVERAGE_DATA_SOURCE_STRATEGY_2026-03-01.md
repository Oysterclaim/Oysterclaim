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
