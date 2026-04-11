# Discovery True North And System Design
Date: March 14, 2026  
Owner: Claimly Product + Engineering  
Status: execution truth

## 1. Goal
Max out personalized discovery from:
1. HIBP user-specific breach evidence
2. CourtListener settlement and docket intelligence
3. Claimly's verified claim catalog

Desired result:
1. more HIBP incidents map to real claims
2. mapped claims land in `Your claims`
3. they use normalized Claimly `claim_id`s like every other claim
4. removing a mapped claim does not lose it forever
5. removed mapped claims return safely to `Browse claims`

This goal is not negotiable.

The system should bend toward this goal, not the other way around.

## 2. What This Means In Practice
We are not trying to build:
1. a legal search engine UI
2. a breach database UI
3. a raw docket feed

We are trying to build:
1. a personalized claim discovery engine
2. with normal Claimly claims as the output surface

That means:
1. inputs can be messy
2. processing can be layered
3. output must be normalized, stable, and safe

## 3. The Key Insight
Yes, there is a way.

The way is not "search CourtListener better" in isolation.

The way is:
1. order the data correctly
2. process each source for the job it is actually good at
3. normalize before presentation
4. only let verified Claimly claim objects reach user-facing surfaces

So the real architecture is:
1. input
2. normalization
3. entity resolution
4. research/enrichment
5. claim promotion
6. user claim candidate generation
7. presentation

If we skip one of these layers, quality collapses.

## 4. Source Roles

### 4.1 HIBP
HIBP is best at:
1. proving user-specific incident relevance
2. giving stable breach names
3. giving domains and breach metadata

HIBP is not best at:
1. telling us the exact claim to show

So HIBP should be treated as:
1. evidence

### 4.2 CourtListener
CourtListener is best at:
1. finding legal activity around entities and incidents
2. surfacing docket and case intelligence
3. giving earlier signal than official form sites in many cases

CourtListener is not best at:
1. directly producing user-facing claims from raw search results

So CourtListener should be treated as:
1. research and enrichment

### 4.3 Claim catalog
Claimly's verified claim catalog is best at:
1. representing normalized opportunities
2. carrying deadlines, routing, official URLs, and eligibility
3. powering `Browse`, `Your claims`, and filing

So the claim catalog should be treated as:
1. the compatibility surface
2. the final normalized output layer

## 5. The Non-Negotiable Rule
The UI should only ever deal in normalized Claimly claims.

That means:
1. onboarding results should show normalized claim cards
2. `Your claims` should contain normalized claim ids
3. `Browse claims` should contain normalized claim ids
4. remove/hide actions should operate on normalized claim ids

Never:
1. raw CourtListener dockets
2. raw HIBP breach strings
3. ad hoc temporary objects with no stable identity

This is how we preserve consistency.

## 6. The Correct Data Order

### 6.1 Input
Raw inbound inputs:
1. email
2. HIBP breach names
3. HIBP domains
4. HIBP breach metadata
5. CourtListener search results
6. existing claim catalog rows

### 6.2 Normalize
Normalize everything first:
1. lowercase names
2. clean domains
3. stable fingerprints
4. known aliases separated by source type
5. canonical entity keys

Without normalization, CourtListener becomes noisy and HIBP becomes brittle.

### 6.3 Resolve to entities
Every signal should map first to an entity, not directly to a claim.

Examples:
1. `Facebook` breach -> `entity:facebook`
2. `Canva` breach -> `entity:canva`
3. `capitalhealth.org` -> `entity:capital_health`

Each entity should carry:
1. HIBP aliases
2. domains
3. legal aliases
4. CourtListener party aliases
5. linked claim ids

### 6.4 Enrich with CourtListener
Once the entity is known, query CourtListener in the way CourtListener wants:
1. as a research source
2. with focused, intent-shaped queries
3. using search for discovery
4. using structured endpoints for follow-up

Do not send broad raw brand strings and assume the top result is meaningful.

The right query shapes are things like:
1. `"canva" "data breach"`
2. `"canva" privacy settlement`
3. `"myfitnesspal" "data breach"`
4. `"facebook" privacy settlement`

And then:
1. evaluate result type
2. evaluate language
3. evaluate whether it is consumer-facing
4. evaluate whether it looks like a real settlement path

### 6.5 Promote only after synthesis
CourtListener results should first become:
1. research leads
2. alias evidence
3. catalog candidate evidence

Only then should they become:
1. new or improved claim catalog rows

That is the compromise we accept in order to protect trust.

## 7. The Necessary Compromise
If we want true coverage expansion, we must accept that:
1. not every legal signal is immediately user-facing
2. not every inferred match should show on the first onboarding page
3. research and UI must remain distinct

This is not weakness.

This is how we achieve the goal undeterred.

Because the actual failure mode is not "we missed a lead."

The actual failure mode is:
1. we surface junk
2. the user stops trusting discovery
3. the magic moment dies

So the compromise is:
1. broad intake
2. strict promotion

That is the correct compromise.

## 8. The Magic Moment
The magic moment is not:
1. "we found many things"

The magic moment is:
1. "we found believable things tied to you"

So the onboarding results page should be optimized for:
1. a few strong cards
2. clear reasons
3. stable normalized claims
4. no obvious nonsense

The first results page should only show:
1. vetted open claims
2. or strong track-safe claims
3. with real `claim_id`s

It should not show:
1. raw legal research leads
2. provisional docket guesses
3. weak keyword collisions

## 9. The Exact System We Want

### Layer 1: Discovery signals
Store:
1. HIBP breach name
2. HIBP domain
3. source timestamp
4. breach metadata
5. later Gmail events

### Layer 2: Canonical entities
Create:
1. `claim_entities`
2. `claim_entity_aliases`
3. `claim_entity_claim_links`

This is the real missing unlock.

### Layer 3: Research leads
Store:
1. `courtlistener_research_leads`
2. score
3. reasons
4. docket ids
5. URLs
6. review status

This is where CourtListener lives first.

### Layer 4: Claim catalog promotion
When a lead is good enough:
1. attach it to an existing claim id
2. or create a new normalized claim row

### Layer 5: User claim candidates
Generate:
1. `hibp_mapped`
2. later `courtlistener_inferred`
3. later `gmail_notice`

These must always reference normalized `claim_id`s.

### Layer 6: User-facing surfaces
1. `Your claims`
2. `Browse claims`
3. onboarding results
4. notifications

All of these consume the normalized candidate/claim layers.

## 10. How Remove Must Work
This part matters a lot.

If a mapped claim is removed from `Your claims`, that should mean:
1. hide from this personal surface
2. do not destroy the underlying normalized claim
3. do not destroy the candidate provenance
4. allow it to live safely in `Browse claims`

So "remove" should mean:
1. visibility state change
2. not deletion of truth

This is exactly the right behavior for inferred discovery.

## 11. How CourtListener Should Actually Be Used

### 11.1 Search phase
Use CourtListener search to find:
1. likely dockets
2. likely opinions
3. likely case clusters

But score them carefully.

### 11.2 Follow-up phase
Then use structured REST resources to inspect:
1. dockets
2. parties
3. dates
4. related records

This is where CourtListener gets more precise.

### 11.3 Promotion phase
Only after follow-up should a lead become:
1. alias enrichment
2. catalog expansion
3. user-facing candidate

This is the "way" we were looking for.

Not:
1. one query
2. one top search result
3. immediate UI card

## 12. The Biggest Missing Piece
The canonical entity layer.

This is the true bottleneck now.

Without it:
1. HIBP aliases stay brittle
2. CourtListener collisions stay noisy
3. claim expansion remains manually defensive

With it:
1. source evidence can accumulate around one entity
2. multiple claims can be linked intentionally
3. user discovery gets smarter over time
4. CourtListener can genuinely help us show claims we did not already have

## 13. The Best Plan

### Step 1
Finish alias hygiene and stop weak matches from reaching onboarding.

### Step 2
Build canonical entity tables and backfill the strongest known entities.

### Step 3
Refactor HIBP matching to:
1. resolve to entities first
2. not straight to claims

### Step 4
Keep CourtListener as a research lane until entity-backed promotion exists.

### Step 5
Create promotion rules:
1. lead -> existing claim
2. lead -> new claim catalog row
3. lead -> watchlist only

### Step 6
Generate user claim candidates only from normalized claims.

### Step 7
Protect `Your claims` / `Browse claims` semantics:
1. add
2. remove
3. hide
4. browse fallback

### Step 8
Tune the onboarding magic moment:
1. fewer stronger cards
2. explicit reasons
3. no noisy spillover

## 14. Final Truth
If we want this goal undeterred, then yes:
1. we must learn more where needed
2. we must respect the shape each source wants
3. we must order the data correctly
4. we must keep research distinct from presentation

The answer is not less ambition.

The answer is a more disciplined pipeline.

That is how we get:
1. more real claims
2. better personalization
3. normalized claim ids everywhere
4. safe remove behavior
5. and the actual magic moment

## 15. Staleness Model
Signals cannot live forever at full strength.

This system needs explicit time decay, because a signal can remain historically true while becoming operationally weak.

Example:
1. a HIBP breach from 2019 is still true
2. but its usefulness for matching an open 2026 claim may be weak or zero
3. especially if the claim tied to that breach already closed years ago

### 15.1 Required signal fields
Every discovery signal should carry:
1. `created_at`
2. `observed_at`
3. `event_date`
4. `last_revalidated_at`
5. `staleness_status`
   - `fresh`
   - `aging`
   - `stale`
   - `archived`
6. `decay_multiplier`

### 15.2 Suggested decay behavior
For HIBP-style incident signals:
1. `0 to 12 months`
   - full weight when the claim timing is still plausible
2. `12 to 36 months`
   - partial weight
3. `36+ months`
   - low weight unless the linked claim is still open and timing-compatible

For candidate generation:
1. stale signals should not disappear from audit history
2. but they should stop driving high-confidence candidate creation
3. and they should stop out-ranking fresher corroborated evidence

### 15.3 Candidate invalidation rule
If a candidate depends primarily on stale signals, then:
1. its confidence should decay
2. it may downgrade from `likely` to `worth_checking`
3. or from `worth_checking` to `watchlist`
4. or be suppressed entirely from `Your claims` if no fresh corroboration exists

This prevents old breach evidence from continuing to pollute active discovery.

## 16. User Feedback Loop
Remove/hide behavior must not be a dead end.

User actions are themselves discovery signals.

### 16.1 Actions that should be captured
1. `removed_from_your_claims`
2. `opened_but_not_added`
3. `opened_and_added`
4. `marked_already_filed`
5. `marked_not_relevant`
6. `dismissed_notification`

### 16.2 Why this matters
These actions mean different things.

For example:
1. user removed a claim because it was wrong
2. user removed a claim because they already filed elsewhere
3. user removed a claim because they are not interested right now

Those should not all train the system the same way.

### 16.3 Required feedback fields
Recommended feedback record fields:
1. `user_id`
2. `claim_id`
3. `candidate_source_type`
4. `candidate_reason_code`
5. `action_type`
6. `action_context`
7. `created_at`

### 16.4 Feedback effects
1. `marked_not_relevant`
   - reduce confidence of similar candidate shapes for that user
2. `marked_already_filed`
   - suppress repeat surfacing, but do not treat as false positive
3. `opened_and_added`
   - strengthen similar candidate patterns
4. `removed_from_your_claims` with no extra reason
   - soft negative signal only

This is how the system gets smarter from real user behavior instead of only from source data.

## 17. Multi-Email Support
The system cannot assume one email forever.

Many users have:
1. a primary Gmail
2. a work email
3. an older Yahoo or Outlook email
4. a forgotten signup email tied to older consumer accounts

Some of the strongest breach signals may live on those older emails.

### 17.1 Product requirement
Claimly should support additional emails after onboarding.

This should not block the initial magic moment, but it should become a clear next-step expansion path.

### 17.2 Recommended UX
Onboarding:
1. collect one email
2. run first discovery pass

Post-onboarding:
1. surface `Add another email`
2. explain the value simply:
   - `Find more claims tied to other emails you've used`

### 17.3 Pipeline rule
Additional emails should feed the exact same system:
1. HIBP fetch
2. signal normalization
3. entity resolution
4. candidate generation

They should not create a second discovery system.

### 17.4 Data rule
Signals must remain attributable to their source email, but candidates should merge at the user level.

That means:
1. one user can have many source emails
2. one claim candidate can be supported by multiple emails
3. confidence may increase when multiple emails corroborate the same entity/claim

## 18. Failure-State Handling
The happy path is not enough.

The system needs explicit behavior for source failure.

### 18.1 HIBP failure during onboarding
Possible failures:
1. timeout
2. rate limit
3. temporary upstream outage
4. malformed response

Required behavior:
1. do not show a fake empty state as if no matches were found
2. continue onboarding to brand picker
3. preserve a retry path
4. log failure type distinctly from true `no matches`

### 18.2 CourtListener failure
Possible failures:
1. search outage
2. auth issue
3. malformed result set

Required behavior:
1. do not block user-facing discovery
2. log failure at source-run level
3. retry asynchronously
4. leave prior promoted claims intact

### 18.3 Failure taxonomy
The system should distinguish:
1. `no_results`
2. `source_timeout`
3. `source_rate_limited`
4. `source_auth_failed`
5. `source_malformed`
6. `internal_processing_failed`

This distinction matters because:
1. no results means nothing useful was found
2. failure means we do not know yet

Those are not the same experience and should not be treated the same.

## 19. Discovery And Evidence Tiers Are One System
Discovery confidence and evidence tiers cannot drift apart.

They are the same truth viewed from different angles.

### 19.1 Discovery confidence answers
1. how likely is this claim relevant to the user?

### 19.2 Evidence tier answers
1. how strong is the supporting evidence for acting on this claim?

These should be connected explicitly.

### 19.3 Recommended mapping
Illustrative relationship:
1. `watchlist`
   - usually `T0` or `T1`
2. `worth_checking`
   - usually `T1`
3. `likely`
   - usually `T2`
4. `confirmed`
   - `T2+` and eligible for upgrade with stronger corroboration

### 19.4 Upgrade path
Example:
1. HIBP exact domain match creates `likely`
2. that implies initial evidence tier `T2`
3. later Gmail notice arrives
4. candidate upgrades to `confirmed`
5. evidence tier upgrades beyond `T2`

This is important because the system should not separately decide:
1. "show the claim"
2. and later "how real is the evidence"

Those are coupled decisions.

### 19.5 Implementation rule
Every candidate should carry:
1. `confidence_tier`
2. `evidence_tier`
3. `evidence_reasons`

This ensures:
1. filing logic
2. admin review
3. user-facing explanation
4. payout/proof strategy

all operate on the same underlying truth.

## 20. Updated Definition Of Execution-Ready
This system is execution-ready only when all of the following are explicitly accounted for:
1. source roles
2. canonical entity layer
3. normalized claim output
4. safe remove semantics
5. signal staleness
6. user feedback loop
7. multi-email support
8. failure-state handling
9. evidence-tier integration

That is the full shape of the system we are actually building.
