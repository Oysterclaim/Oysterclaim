# Aggressive Discovery Floor Execution Plan
Date: March 1, 2026
Owner: Claimly Product + Engineering
Status: Floor Plan (approved for execution)

## 1. Decision

This 7-day aggressive plan is the minimum floor for OAuth wait-window execution.

Non-negotiables:
1. Build receipt-first discovery, not notice-only discovery.
2. Ship probabilistic scoring with confidence tiers.
3. Expand settlement coverage to long-tail categories.
4. Validate aggressively with beta users before public push.

## 2. Discussion

The floor plan is strong because it aligns with growth mechanics:
1. Bigger discovered value improves first-session retention and sharing.
2. Receipt mining finds claims users were never explicitly notified about.
3. Tiered confidence lets us show more while protecting trust.

Where we keep guardrails:
1. `Confirmed` stays strict with contradiction filters.
2. Public database results are supporting evidence unless independently verified.
3. Privacy-sensitive signals (location/device inference) remain optional and constrained.

## 3. 7-Day Build Floor

### Day 1: Receipt Mining Foundation
Build:
1. Gmail merchant search engine for top merchants.
2. Receipt/order parser for date, merchant, amount, order id, product hints.
3. Purchase timeline persistence.

Expected output:
1. User-level purchase timeline from Gmail receipt corpus.

### Day 2: Purchase-to-Settlement Matching
Build:
1. Matching engine across merchant + date range + geography.
2. Evidence object per matched settlement candidate.
3. Deduping and contradiction pre-checks.

Expected output:
1. Candidate list with structured evidence per claim.

### Day 3: Confidence Scoring
Build:
1. Multi-signal scoring function.
2. Tier mapping:
   - `Confirmed` (high confidence)
   - `Likely`
   - `Possible/Watchlist`
3. Reason payload for explainability.

Expected output:
1. Ranked and tiered candidate set with score and rationale.

### Day 4: State Unclaimed Property Integration
Build:
1. Public source connector(s) for state unclaimed property discovery.
2. Name/address matching with confidence constraints.
3. Manual confirmation path for ambiguous matches.

Expected output:
1. Secondary-value opportunities surfaced safely.

### Day 5: Niche Settlement Expansion
Build:
1. Expand claim catalog coverage to 80-100 active, quality-checked settlements.
2. Add merchant/domain aliases and category tags.
3. Verify date windows, payout range, official links.

Expected output:
1. Broad coverage beyond headline settlements.

### Day 6: Discovery UX Layer
Build:
1. Tier-based discovery presentation with confidence and evidence.
2. Bulk actions for high-confidence claims.
3. Clear "why this matched" summaries.

Note:
1. UI can be feature-flagged if release sequencing requires backend-first rollout.

### Day 7: Integration and Beta Validation
Build:
1. End-to-end run: OAuth -> scan -> match -> score -> present.
2. Performance hardening for full scan latency.
3. Beta instrumentation and feedback capture.

Expected output:
1. Production-candidate aggressive discovery flow.

## 4. Acceptance Criteria (Floor)

Must hit before public ramp:
1. Receipt mining captures at least 80% of known test purchases.
2. `Confirmed` precision at or above 95% in beta sample.
3. False positives below 10% overall.
4. End-to-end first scan under 2 minutes for typical inbox size.
5. Every surfaced claim includes at least one explainable evidence line.

## 5. Claimly Implementation Mapping

Use existing foundation already built:
1. `claim_aliases`
2. `claim_discovery_signals`
3. `user_claim_candidates`
4. `recompute_user_claim_candidates(...)`
5. `run_claim_discovery_calibration(...)`

Immediate implementation focus:
1. Add receipt extraction pipeline into Gmail sync job path.
2. Persist receipt-derived signals into `claim_discovery_signals`.
3. Extend scoring weights using receipt-specific signal types.
4. Use calibration suggestions to tune aliases/thresholds weekly.

## 6. Launch Narrative Readiness

Product story target:
1. "Connect Gmail and discover high-confidence claims with evidence-backed matching."
2. Value communicated by tier and aggregate potential.
3. Trust preserved by strict confirmed gating and transparent reasons.
