# HIBP And CourtListener Max Mapping Execution Spec
Date: March 13, 2026
Status: Execution-ready
Owner: Claimly Product + Engineering

Related:
1. `docs/BREACH_DISCOVERY_AND_SETTLEMENT_LINKING_STRATEGY_2026-03-11.md`
2. `docs/WORKING_NOTES_TRUST_HIBP_GMAIL_AND_UI_2026-03-12.md`
3. `docs/ONBOARDING_V2_DISCOVERY_FIRST_SPEC_2026-03-13.md`
4. `src/lib/hibpDiscovery.ts`
5. `src/screens/ClaimsScreen.tsx`
6. `src/state/QueueContext.tsx`

## 1. Goal

Max out personalized discovery from:
1. HIBP user-specific breach evidence
2. CourtListener settlement and docket intelligence
3. Claimly's verified claim catalog

Desired result:
1. more HIBP incidents map to real claims
2. mapped claims land in `Your claims`
3. they use normalized Claimly claim ids like every other claim
4. removing a mapped claim does not lose it forever
5. removed mapped claims return safely to `Browse claims`

This is not just "show breach names."
This is:
1. normalize evidence
2. map it to active claims
3. create safe user-facing candidates
4. preserve trust when confidence is weak

## 2. Product Outcome

After onboarding profile + email:
1. Claimly runs HIBP
2. Claimly maps HIBP breaches to normalized claim ids
3. Claimly boosts mapping coverage using CourtListener-backed catalog intelligence
4. high-confidence mapped claims are inserted into `Your claims`
5. lower-confidence but still useful items can go to `Tracked claims` or remain browse-only
6. if a user removes a mapped claim from `Your claims`, it is hidden there but remains safely available in `Browse claims`

## 3. Current Reality In Repo

Existing foundations already present:
1. `src/lib/hibpDiscovery.ts` triggers the HIBP edge function.
2. `src/screens/OnboardingFlow.tsx` already runs HIBP after profile + email.
3. `src/screens/ClaimsScreen.tsx` already composes `Your claims` from:
   - queued claims
   - suggested claims from onboarding brand selections
4. `src/state/QueueContext.tsx` already requires normalized claim ids from `TOP20_CLAIMS`.
5. `src/screens/ClaimsScreen.tsx` already has a safe remove pattern:
   - `hideYourClaimId(claim.claim_id)`
   - `queue.remove(claim.claim_id)`

What is missing:
1. a stronger evidence-to-claim mapping layer
2. a normalized source of HIBP-driven claim candidates
3. a distinction between:
   - direct mapped claims
   - inferred claims
   - browse-only fallbacks
4. a CourtListener-assisted coverage loop for unmapped HIBP incidents

## 4. Core Product Rules

1. HIBP hit alone is not enough to present a claim as strong.
2. HIBP + normalized alias match + active verified catalog row is enough to create a candidate claim.
3. CourtListener should improve mapping coverage and ops research, not replace official claim URLs as truth.
4. Only normalized claim ids should ever enter `Your claims`, queue, lifecycle, or notifications.
5. Removing a mapped claim from `Your claims` must not delete it from the catalog.
6. Removed mapped claims should remain discoverable in `Browse claims` unless the user explicitly hides them there too.

## 5. Discovery Tiers

Use explicit discovery tiers.

### 5.1 `confirmed`

Use when:
1. exact alias match or direct known breach-to-settlement link
2. claim row is active or trackable
3. no geography conflict
4. no obvious status conflict

User treatment:
1. insert into `Your claims`
2. show strong reason label

### 5.2 `likely`

Use when:
1. high-confidence brand or domain alias match
2. claim is active or trackable
3. evidence is strong but not perfect

User treatment:
1. insert into `Your claims` or `Tracked claims` depending on fileability
2. label as likely match

### 5.3 `worth_checking`

Use when:
1. broad or partial evidence exists
2. exact incident-to-settlement match is not proven
3. claim is still plausible and useful

User treatment:
1. do not auto-insert into `Your claims`
2. surface in `Browse claims` with reason metadata later if desired

### 5.4 `watchlist`

Use when:
1. CourtListener shows litigation or settlement momentum
2. no active filing path is verified yet

User treatment:
1. do not put in `Your claims`
2. keep for research, ops, or future notification use

## 6. Matching Inputs

### 6.1 HIBP inputs

From HIBP:
1. breach `Name`
2. breach `Domain`
3. breach date if available
4. data classes
5. retired / spam-list flags if relevant

Use:
1. `breachedaccount/{account}` for user email lookups
2. optional `breach/{name}` expansion for richer metadata

Implementation notes from official docs:
1. requests require `hibp-api-key`
2. requests require `user-agent`
3. missing user agent can return `403`
4. account-not-found returns `404`
5. rate limiting returns `429` with `retry-after`

Official source:
1. HIBP API v3: https://haveibeenpwned.com/API/V3

### 6.2 CourtListener inputs

From CourtListener:
1. docket titles
2. parties / defendant names
3. date filed / modified
4. settlement-related docket activity
5. case status and related metadata

Use cases:
1. fill catalog gaps after HIBP unmapped incidents
2. enrich alias coverage
3. monitor active settlement status changes
4. build watchlist records before official claim forms go live

Implementation notes from official docs:
1. use token auth with `Authorization: Token <token>`
2. authenticated users get `5,000` queries per hour
3. `OPTIONS` can be used to inspect endpoint filters
4. `count=on` can be used for cheap query validation
5. use field selection to limit payloads

Primary endpoints to start with:
1. `/api/rest/v4/dockets/`
2. later, supporting search endpoints if needed

Official source:
1. CourtListener REST API: https://www.courtlistener.com/help/api/rest/

## 7. Canonical Entity Model

This is the heart of making "max mapping" real.

Claimly needs a canonical entity layer, not loose string matching.

### 7.1 Canonical entity record

Each canonical brand/entity should support:
1. `entity_key`
2. `display_name`
3. `brand_aliases`
4. `legal_entity_aliases`
5. `domain_aliases`
6. `hibp_name_aliases`
7. `courtlistener_party_aliases`
8. `keyword_aliases`
9. `claim_ids`

### 7.2 Example

For one entity:
1. `display_name = Capital Health`
2. aliases may include:
   - `capital health`
   - `capitalhealth.org`
   - official breach names
   - known defendant name forms from litigation
3. linked claim ids:
   - existing normalized claim id in catalog

## 8. Normalized Signal Model

Every HIBP result should be normalized into one internal signal shape before matching.

### 8.1 `DiscoverySignal`

Fields:
1. `signal_id`
2. `user_id`
3. `source`
   - `hibp`
   - later `gmail`
   - later `courtlistener_inferred`
4. `source_event_id`
5. `raw_name`
6. `raw_domain`
7. `normalized_name`
8. `normalized_domain`
9. `event_date`
10. `data_classes`
11. `entity_candidates`
12. `matched_claim_ids`
13. `confidence`
14. `evidence_summary`
15. `created_at`

### 8.2 Fingerprint

Use a stable fingerprint such as:
1. `normalized_name + normalized_domain + event_year`

Purpose:
1. de-dupe repeated HIBP scans
2. avoid duplicate user claim candidates
3. preserve idempotency

## 9. Normalized User Claim Candidate Model

This is the missing bridge between HIBP and `Your claims`.

Introduce a user-specific candidate record concept.

### 9.1 `UserClaimCandidate`

Fields:
1. `user_id`
2. `claim_id`
3. `source_type`
   - `hibp_mapped`
   - `courtlistener_inferred`
   - `onboarding_brand`
   - `gmail_notice`
4. `confidence_tier`
   - `confirmed`
   - `likely`
   - `worth_checking`
   - `watchlist`
5. `reason_code`
   - `exact_hibp_name_match`
   - `exact_domain_match`
   - `legal_entity_match`
   - `court_case_linked`
   - `region_match`
6. `reason_text`
7. `is_hidden_in_your_claims`
8. `is_hidden_in_browse`
9. `created_at`
10. `updated_at`

### 9.2 Why this matters

This lets Claimly:
1. insert mapped claims into `Your claims`
2. keep provenance
3. support different confidence tiers
4. hide a claim from `Your claims` without losing it from Browse

## 10. Mapping Pipeline

### 10.1 Stage 1: HIBP fetch

Trigger:
1. onboarding profile + email submit
2. profile email change
3. manual refresh later

Behavior:
1. call HIBP breach lookup
2. persist raw incident payload
3. normalize each incident into `DiscoverySignal`

### 10.2 Stage 2: Entity resolution

For each normalized HIBP incident:
1. exact domain alias match first
2. exact HIBP-name alias match second
3. legal entity alias match third
4. keyword fallback last

Rule:
1. keyword-only matches should almost never auto-land in `Your claims`

### 10.3 Stage 3: Claim retrieval

For resolved entities:
1. fetch linked `claim_ids`
2. filter to:
   - active or track-only claims
   - valid country
   - valid region/city if known
3. reject:
   - closed claims
   - stale/broken claims
   - claims with strong timing conflict

### 10.4 Stage 4: Confidence scoring

Suggested scoring:
1. exact domain alias match: `+45`
2. exact HIBP-name alias match: `+40`
3. legal entity alias match: `+28`
4. direct brand alias match: `+24`
5. geography match: `+10`
6. active runnable claim: `+10`
7. track-only but active: `+5`
8. keyword-only match: `+5`
9. timing conflict: `-25`
10. closed or stale claim: reject

Suggested tier thresholds:
1. `>= 55` -> `confirmed`
2. `40-54` -> `likely`
3. `22-39` -> `worth_checking`
4. `< 22` -> suppress or watchlist only

### 10.5 Stage 5: Candidate write

For `confirmed` and `likely`:
1. write normalized `UserClaimCandidate`
2. insert into `Your claims` source set

For `worth_checking`:
1. do not auto-insert into `Your claims`
2. optionally feed Browse or notifications later

For `watchlist`:
1. keep in ops and notification layer only

## 11. CourtListener Max-Use Strategy

CourtListener should be used aggressively behind the scenes, but safely.

### 11.1 What it should do

1. identify litigation and settlement rows for HIBP incidents Claimly cannot currently map
2. improve alias seeds for future mappings
3. help ops discover when a known incident has moved closer to settlement
4. help prevent HIBP hits from becoming dead ends

### 11.2 What it should not do

1. directly create user-facing claims without catalog verification
2. bypass official claim URL verification
3. replace the official settlement site as truth

### 11.3 Operational loop

When HIBP finds an unmapped incident:
1. write `unmapped_hibp_incident`
2. run CourtListener research job
3. search likely defendant / incident aliases
4. queue ops review
5. if a valid settlement is confirmed:
   - create normalized catalog row
   - assign stable `claim_id`
   - add aliases
   - verify official site and form
6. future user scans now map automatically

## 12. "Enable Max" Practical Meaning

"Enable max" does not mean lower standards.

It means:
1. expand alias coverage aggressively
2. use a staged matcher instead of one weak string comparison
3. let CourtListener fill coverage gaps
4. maintain a strong verified catalog
5. preserve source provenance and confidence

Concrete levers:
1. add more `hibp_name` aliases
2. add more domain aliases
3. add legal entity aliases from court records
4. add settlement admin host aliases
5. add timing metadata where known
6. add region metadata where known
7. maintain claim health checks so mappings do not point to dead domains

## 13. `Your Claims` Insertion Rules

Mapped claims should land in `Your claims` using the same normalized `claim_id` model as every other claim.

### 13.1 Insertion logic

If candidate tier is `confirmed` or `likely`:
1. candidate points to existing normalized `claim_id`
2. if user has not hidden that candidate from `Your claims`
3. merge it into the `Your claims` source set

Do not create one-off pseudo-claims.

Always:
1. point to a real catalog row
2. use the existing `claim_id`
3. use existing claim card rendering
4. use existing runner and lifecycle behavior

### 13.2 Source attribution

Each `Your claims` row should be able to know why it appeared.

Suggested reason chips:
1. `Matched from breach data`
2. `Matched from a brand you picked`
3. `Available in your state`
4. `Track only`

## 14. Safe Remove Behavior

This is a key product rule.

If the user removes a mapped claim from `Your claims`:
1. do not delete the claim from the catalog
2. do not destroy the normalized claim id
3. do not permanently suppress it everywhere

### 14.1 Desired behavior

Remove should mean:
1. hide from `Your claims`
2. remove from queued state if queued
3. preserve availability in `Browse claims`
4. preserve future eligibility for notifications if appropriate

### 14.2 Storage model

Do not rely only on `hideYourClaimId`.

Add source-aware hide semantics:
1. `hidden_in_your_claims = true`
2. `hidden_in_browse = false`

This ensures:
1. accidental remove does not erase discovery
2. the claim can still appear in the correct Browse rail
3. the user can re-add it later

### 14.3 Browse reinsertion rule

When a mapped claim is hidden in `Your claims`:
1. it should continue to appear in Browse if still active and eligible
2. it should show in its normal category section
3. re-adding it should restore it to `Your claims`

## 15. UI Behavior

### 15.1 Onboarding discovery transition page

Copy:
1. `Checking for matches`

Behavior:
1. run HIBP scan
2. run candidate mapping
3. if `confirmed` or `likely` candidates exist:
   - show inserted results moment
4. if not:
   - continue to brand picker

### 15.2 Inserted results page

Only show if mapped claims exist.

Show:
1. recognizable brands
2. normalized claim cards
3. short reason labels
4. CTA to `Your claims`

Do not show:
1. raw breach list
2. legalese
3. fake certainty

## 16. Implementation Plan

### Phase 1: Mapping foundation

1. Create canonical entity and alias structures.
2. Normalize HIBP incidents into stable discovery signals.
3. Add user-specific claim candidate records.
4. Implement tiered scoring.

### Phase 2: Product insertion

1. Build post-profile discovery transition page.
2. Build inserted mapped-results page.
3. Merge `hibp_mapped` candidates into `Your claims`.
4. Add source-aware remove semantics.

### Phase 3: CourtListener coverage engine

1. Build unmapped-incident research queue.
2. Query CourtListener for alias and settlement leads.
3. Create ops review workflow.
4. Promote validated results into catalog rows and aliases.

### Phase 4: Trust and resilience

1. Add health checks for official claim URLs.
2. Prevent dead-host claims from surfacing as open.
3. Add reason chips and provenance labels.
4. Add feedback loop for false-positive removal.

## 17. First Tickets To Execute

### Ticket 1

Define `UserClaimCandidate` storage and read path.

Deliverable:
1. normalized candidate model
2. read/write helpers
3. merge into `ClaimsScreen` source computation

### Ticket 2

Implement HIBP incident normalization and alias matcher.

Deliverable:
1. normalized HIBP signal shape
2. exact domain/name/entity matching
3. tier assignment

### Ticket 3

Insert mapped claims into `Your claims`.

Deliverable:
1. `confirmed` and `likely` candidates appear in `Your claims`
2. dedupe against queue ids
3. source reason available for UI

### Ticket 4

Make remove safe.

Deliverable:
1. remove from `Your claims` hides only there
2. claim remains in Browse section
3. user can re-add

### Ticket 5

Build CourtListener unmapped-incident research lane.

Deliverable:
1. unresolved HIBP incidents recorded
2. CourtListener query strategy documented in code
3. review output ready for catalog ops

## 18. Research Notes

### HIBP official notes

From official docs:
1. HIBP API v3 requires `hibp-api-key`.
2. Requests also require a valid `user-agent`.
3. Missing user agent may return `403`.
4. A non-pwned account returns `404`.
5. Rate-limited requests return `429` and include `retry-after`.
6. The docs explicitly warn to avoid abusive or unnecessary repeated querying.

Source:
1. https://haveibeenpwned.com/API/V3

### CourtListener official notes

From official docs:
1. Token auth format is `Authorization: Token <token>`.
2. Authenticated users get `5,000` queries per hour.
3. `OPTIONS` is useful to inspect available filters.
4. `count=on` is useful to validate query scope cheaply.
5. Field selection is recommended to reduce payload size.

Source:
1. https://www.courtlistener.com/help/api/rest/

## 19. Bottom Line

The system Claimly wants is:
1. HIBP for personalized evidence
2. CourtListener for coverage expansion and litigation intelligence
3. official settlement sites as truth
4. normalized claim ids everywhere
5. user-specific mapped claims flowing into `Your claims`
6. safe remove that returns the claim to Browse instead of losing it

That is the highest-trust version of "max mapping."

It increases coverage without making the product sloppy.
