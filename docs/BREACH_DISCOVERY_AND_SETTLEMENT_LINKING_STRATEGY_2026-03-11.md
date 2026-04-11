# Breach Discovery And Settlement Linking Strategy
Date: March 11, 2026
Owner: Claimly Product + Engineering
Status: Recommended post-Play-Store strategy

Related docs:
1. `docs/BREACH_INTELLIGENCE_HIBP_WEEK2_SPEC_2026-03-01.md`
2. `docs/CLAIM_DISCOVERY_UNIFIED_MASTER_PLAN_2026-03-01.md`
3. `docs/UNIVERSAL_SETTLEMENT_MAPPING_AND_FORM_RUNNER_SPEC_2026-03-03.md`

## 1. Executive Summary

The strategy is directionally right:
1. Use HIBP as the user-specific breach evidence source.
2. Use free breach and settlement sites as discovery feeds, not as truth.
3. Let Claimly's catalog, alias graph, and status verification do the actual breach-to-settlement linking.

The important correction is this:
1. HIBP + DataBreach.com is not a full breach detection pipeline.
2. It is a cheap and strong breach discovery stack.
3. The real moat is the normalization and mapping layer that converts breach events into live, user-actionable settlement candidates.

If implemented correctly, this can become one of Claimly's best onboarding hooks:
1. User signs up.
2. Claimly checks whether their email appears in known breach exposures.
3. Claimly maps those incidents to open settlements or watchlist claims.
4. User immediately sees likely opportunities with evidence language.

## 2. The Real Problem To Solve

The hard problem is not "find breach names."

The hard problem is:
1. Determine whether the breach event has a corresponding consumer settlement or active claim path.
2. Determine whether the settlement is open, closed, pending, or track-only.
3. Determine whether the user-facing evidence is strong enough to show as `watchlist`, `likely`, or `confirmed`.
4. Keep false positives low enough that the product feels trustworthy.

This means Claimly needs four distinct layers:
1. User-specific evidence layer.
2. Breach incident inventory layer.
3. Settlement inventory layer.
4. Linking and verification layer.

Most products blur those layers together and end up overclaiming. Claimly should not.

## 3. Recommended Source Architecture

## 3.1 Layer A: User-Specific Evidence

Primary recommendation:
1. HIBP paid API.

Role:
1. Answer whether this user's email appears in a known breach corpus.
2. Provide incident names, domains, breach dates, and data classes.
3. Trigger breach-related claim discovery during onboarding or email updates.

Why it matters:
1. It gives immediate personalized output.
2. It is cheap enough to be operationally trivial.
3. It creates the "magic" onboarding moment.

Limitations:
1. It does not tell you that a claim exists.
2. It does not tell you whether a settlement is open.
3. It does not prove final eligibility.

Policy:
1. HIBP alone should never make a claim `confirmed`.
2. HIBP should usually produce `watchlist` or `likely` unless corroborated.

## 3.2 Layer B: Breach Incident Inventory

Use these to expand the universe of incidents and to backfill claim catalog coverage.

Recommended official or stronger free sources:
1. HHS OCR Breach Portal for healthcare incidents.
2. State attorney general or state breach-notice repositories.
3. CourtListener or RECAP for litigation and settlement docket tracking.

Recommended lead-generation sources:
1. DataBreach.com.
2. Top Class Actions.
3. Claim Depot.
4. ClassAction.org.

Role:
1. Discover incidents and settlements that your users may match.
2. Expand the claim catalog.
3. Populate ops research queues.

Policy:
1. These are inventory sources, not user-truth sources.
2. They should feed catalog expansion and verification workflows.
3. They should not directly mark a user as eligible.

## 3.3 Layer C: Settlement Truth Layer

This is where trust is actually won.

Primary source of truth should be:
1. Official settlement sites.
2. Official claim forms.
3. Official administrator domains.
4. Court filings or official notices when the site is unclear.

Every breach-linked settlement candidate should resolve to a normalized catalog row with:
1. Official info URL.
2. Official claim URL.
3. Administrator hosts.
4. Filing status.
5. Deadline status.
6. Geography restrictions.
7. Proof or notice requirements.
8. Whether the path is `file_now`, `guided`, `track_only`, or `closed`.

## 4. Source Ranking By Actual Product Value

For Claimly, the sources should be ranked like this:

1. HIBP.
Why: personalized, instant, cheap, strong onboarding hook.

2. Official settlement sites and admin forms.
Why: final truth for fileability and status.

3. CourtListener or RECAP.
Why: useful for litigation and settlement tracking, especially when status is ambiguous.

4. State breach notice repositories and HHS OCR.
Why: official incident inventory, especially useful for backfill and sector-specific coverage.

5. DataBreach.com, Claim Depot, Top Class Actions, ClassAction.org.
Why: very useful for lead generation, but should stay in the lead layer.

## 5. What You Missed

The broad strategy is good, but these are the critical gaps:

## 5.1 Incident Does Not Equal Claim
Many breach events never become user-fileable settlements.

Implication:
1. HIBP and notice feeds are discovery sources only.
2. You still need live settlement verification.

## 5.2 Company Name Matching Is Not Enough
The same company may have:
1. Multiple breach incidents.
2. Multiple lawsuits.
3. No active consumer settlement.

Implication:
1. Do not map by brand name only.
2. Use incident date, domain, geography, and known legal aliases.

## 5.3 Settlement Status Changes Faster Than Breach History
The breach record is relatively stable.
The settlement status is not.

Implication:
1. Active settlement status must come from a refreshed catalog process.
2. HIBP can remain stable while the linked claim path becomes stale or closed.

## 5.4 One Breach Can Map To Track-Only, Not File-Now
Sometimes there is litigation but no current filing path.

Implication:
1. Claimly needs explicit `track_only` state.
2. This is still valuable to users, but should not be presented as an immediate filing opportunity.

## 5.5 Trust Language Matters
If the app says "you qualify" when the real answer is "you may have a match," trust breaks quickly.

Implication:
1. Evidence copy must stay precise.
2. Use phrasing like "your email appears in exposure records tied to this incident" and "final eligibility depends on settlement rules."

## 5.6 Alias Coverage Is The Real Bottleneck
The real constraint is not API cost.
The real constraint is the quality of `claim_aliases` and catalog normalization.

Implication:
1. Expect more work in mapping and catalog hygiene than in provider integration.
2. Budget engineering time for alias curation, not just API hookup.

## 6. Recommended Data Model For Linking

Claimly already has the right foundation in `claim_aliases`. Expand its role.

For each claim row, maintain:
1. `brand` aliases.
2. `legal_entity` aliases.
3. `domain` aliases.
4. `hibp_name` aliases.
5. `breach_notice_name` aliases.
6. `admin_host` aliases.
7. `keyword` aliases.

For each claim row, also store:
1. `incident_start_date` and `incident_end_date` if known.
2. `filing_deadline`.
3. `claim_status`.
4. `country_code`.
5. `eligible_regions`.
6. `proof_type`.
7. `notice_required`.
8. `source_quality`.

For each observed breach signal, normalize into:
1. `source_provider`
2. `breach_name`
3. `breach_domain`
4. `breach_date`
5. `data_classes`
6. `matched_claim_ids`
7. `match_confidence`
8. `evidence_summary`

## 7. How To Link A Breach To A Settlement

Use a staged matcher, not a single fuzzy match.

## 7.1 Stage 1: Incident Normalization
Normalize:
1. breach name
2. root domain
3. legal entity
4. breach date
5. source provider

Goal:
1. Produce one canonical incident fingerprint.

Suggested fingerprint:
1. `normalized_breach_name + root_domain + breach_year`

## 7.2 Stage 2: Candidate Claim Retrieval
Query `claim_aliases` using:
1. exact domain alias match
2. exact `hibp_name` match
3. exact brand alias match
4. keyword fallback only if higher-confidence methods miss

Rule:
1. Exact domain and exact HIBP-name matches should dominate.
2. Keyword-only matches should be weaker and often `watchlist`.

## 7.3 Stage 3: Guardrails
Before surfacing to the user, apply:
1. claim must be active or trackable
2. deadline must not be known-closed for file-now experiences
3. geography must not conflict
4. incident timing must not strongly conflict
5. proof requirements must not conflict with available evidence

## 7.4 Stage 4: Tier Assignment
Suggested rules:
1. `confirmed`
   - active claim
   - strong incident match
   - additional corroboration beyond breach source
2. `likely`
   - active claim
   - strong incident match
   - no hard contradictions
3. `watchlist`
   - partial or weaker match
   - or settlement exists but eligibility or status is not strong enough
4. `track_only`
   - incident/litigation exists
   - no current filing path

## 7.5 Stage 5: User Explanation
Show:
1. why Claimly thinks there is a match
2. what evidence source produced it
3. what is still uncertain

Example:
1. "Your email appears in the PowerSchool breach record."
2. "Claimly found a related active settlement."
3. "Final eligibility depends on the settlement rules and your affected period."

## 8. Recommended Use Of DataBreach.com

Use it for:
1. discovering new breach-linked settlements
2. finding candidate brand and incident names
3. backfilling claim catalog gaps
4. triaging ops research queues

Do not use it for:
1. final status truth
2. direct eligibility claims
3. auto-confirmation

Recommended ingestion pattern:
1. scrape or import candidate incident and settlement names
2. normalize to catalog research queue
3. verify against official settlement site or filing destination
4. seed aliases only after verification

## 9. Other Free Sources Worth Using

If the question is "what free sources should we use instead," the answer is mostly "not instead, but in addition, and with specific roles."

Recommended additions:

1. HHS OCR Breach Portal
Role: official healthcare breach inventory.
Value: strong for healthcare class-action opportunity backfill.

2. State AG breach-notice portals
Role: official breach notice inventory.
Value: strong for emerging incidents and legal-entity normalization.

3. CourtListener or RECAP
Role: litigation and settlement status support.
Value: useful for validating whether a breach has active class action or settlement movement.

4. Claim Depot and Top Class Actions
Role: settlement lead inventory.
Value: useful for discovering active filing paths faster than raw court monitoring alone.

5. ClassAction.org
Role: litigation and settlement lead source.
Value: useful for broader plaintiff-side signal gathering.

Suggested source policy:
1. official portals for incident truth
2. settlement sites for filing truth
3. media or aggregator sites for discovery only

## 10. Recommended Product Experience

The best onboarding experience is not:
1. "We scanned the web and found generic articles."

The best onboarding experience is:
1. "Your email appears in 3 breach exposure records."
2. "2 map to active or trackable settlements."
3. "1 may be fileable now."

This makes Claimly feel specific, not generic.

Recommended UX states:
1. `No breach matches found`
2. `Breach matches found, no active settlements yet`
3. `Likely settlement match`
4. `File-now match`
5. `Track-only case`

## 11. One-Week Post-Launch Scope

This is a realistic v1 if scope stays disciplined.

Day 1:
1. Confirm HIBP production secret wiring.
2. Add source-specific telemetry and run states.

Day 2:
1. Expand alias taxonomy for `hibp_name`, `brand`, `domain`, `admin_host`.
2. Add stronger exact-match preference order.

Day 3:
1. Create breach settlement research queue seeded from HIBP misses and DataBreach.com leads.
2. Add `track_only` and `watchlist` handling where needed.

Day 4:
1. Add onboarding breach results screen.
2. Add evidence copy and confidence language.

Day 5:
1. Add ops dashboard for mapped vs unmapped incidents.
2. Review top 20 unmapped HIBP incidents manually.

What should stay out of scope:
1. automatic user confirmation from breach-only evidence
2. broad fuzzy matching without guardrails
3. trying to solve every breach source at once

## 12. Recommended Metrics

Track:
1. HIBP scan success rate
2. breach incidents per scanned user
3. mapped incidents per scanned user
4. active settlements found per scanned user
5. `watchlist -> likely` conversion rate
6. mismatch or user-dismissal rate
7. % of surfaced breach candidates that are still open
8. top unmapped breach names

The most important metrics are:
1. user-perceived relevance
2. active settlement precision
3. time-to-first-meaningful-result

## 13. Final Recommendation

Proceed with this strategy after Play Store launch.

Do it with this exact framing:
1. HIBP is the personalization engine.
2. Free breach and settlement sites are discovery feeders.
3. Claimly's catalog and alias graph are the intelligence layer.
4. Official settlement endpoints remain the truth layer.

This is worth building because:
1. it is cheap
2. it is differentiated
3. it creates immediate product magic
4. it expands breach claim coverage without requiring Gmail-only discovery

This only works well if Claimly is disciplined about:
1. exact mapping over fuzzy hype
2. status verification over lead scraping
3. evidence language over certainty theater

## 14. External Reference Notes

Reference these for current-source validation and implementation planning:
1. HIBP API docs and pricing.
2. HHS OCR Breach Portal.
3. DataBreach.com for breach and settlement lead discovery.
4. FTC settlement pages for official consumer relief notices where applicable.
5. CourtListener or RECAP for litigation tracking.
