# Discovery Magic Moment And Max Mapping Strategy
Date: March 13, 2026  
Owner: Claimly Product + Engineering  
Status: execution strategy

## 1. Why This Doc Exists
We now have enough evidence to stop guessing.

We have:
1. a working HIBP onboarding preview path
2. a working normalized candidate path into `Your claims`
3. the first real CourtListener research lane
4. concrete evidence that naive CourtListener brand search creates noisy leads

So the problem is no longer "can we technically connect these systems?"

The real problem is:
1. how do we maximize relevant claim coverage
2. without making onboarding feel sloppy or untrustworthy
3. while preserving the magic moment where users feel Claimly found something meaningful for them

This doc defines the best path to do that.

## 2. Core Product Goal
The goal is not merely to "show claims."

The goal is:
1. take weak, fragmented evidence about a user
2. synthesize it into believable, relevant, normalized claim opportunities
3. surface those opportunities in a moment that feels personal, credible, and useful

That means the magic moment must satisfy all of these:
1. it appears quickly
2. it feels personalized
3. it does not look random
4. it does not overclaim certainty
5. it can still produce value even when HIBP alone is sparse

## 3. The Current State

### 3.1 What is working now
1. Onboarding can run HIBP before a user session exists.
2. HIBP preview-mode matching can produce discovery results immediately.
3. HIBP-mapped candidates can land in `Your claims`.
4. Discovery results can hydrate from backend `claim_catalog`, not only local `TOP20_CLAIMS`.
5. The app now has a real transition:
   - profile + email
   - checking for matches
   - results or fallback

### 3.2 What is not good enough yet
1. HIBP alias quality still determines too much of the experience.
2. CourtListener is now technically wired, but its early lead quality is noisy.
3. The system still lacks a robust canonical entity layer.
4. The results page still needs stronger ranking logic and clearer confidence rules.
5. We do not yet have a clean promotion path from CourtListener research lead -> vetted claim candidate -> normalized claim.

## 4. What We Learned From Primary Sources

### 4.1 HIBP
From the official HIBP v3 docs:
1. `GET /api/v3/breachedaccount/{account}` returns breach names efficiently and can return only names by default, which is useful for lightweight discovery scans.
2. breach names are stable and can be used to retrieve specific breach details later via `GET /api/v3/breach/{name}`.
3. HIBP also exposes the full breach universe and breach metadata, which means we should treat breach names as stable identifiers, not casual strings.

Source:
1. HIBP API docs: https://haveibeenpwned.com/API/V3

Implication for Claimly:
1. HIBP is best used as user-specific evidence
2. not as the claim inventory itself
3. and not as a loose keyword source

### 4.2 CourtListener
From the official CourtListener docs:
1. the search API is powered by their search engine and behaves differently from the structured REST resources
2. the structured REST API supports filtering via `OPTIONS`-discoverable fields
3. `count=on` exists for cheap query validation
4. field selection exists for payload trimming
5. the legal search API supports docket search and returns `docket_id`-linked results

Sources:
1. CourtListener REST API: https://www.courtlistener.com/help/api/rest/
2. CourtListener search API: https://www.courtlistener.com/help/api/rest/search/

Implication for Claimly:
1. CourtListener search is good for lead generation
2. CourtListener dockets/resources are better for structured follow-up
3. raw search relevance is not safe enough by itself to drive onboarding cards

### 4.3 FTC
The FTC refund flow provides an important model:
1. consumers are identified from multiple signals and records
2. refunds are managed carefully with oversight
3. official recovery opportunities can exist outside classic settlement administrator sites

Source:
1. FTC refund overview: https://www.ftc.gov/enforcement/ftc-refund-programs/how-ftc-provides-refunds

Implication for Claimly:
1. official recovery inventory is broader than class-action administrator sites alone
2. our system should eventually support regulator and refund programs as first-class sources
3. but the same trust rule applies: no runnable CTA without verified route

## 5. What We Learned From Our Own Live Tests

### 5.1 HIBP path
The HIBP onboarding path is now working.

For example:
1. `a@gmail.com` now reaches the discovery results screen
2. this is powered by onboarding preview mode in `hibp-breach-scan`
3. not by requiring a signed-in user first

This is a meaningful product win.

### 5.2 HIBP alias hygiene
We tightened bad aliases and saw better results.

Before cleanup, noisy candidates included things like:
1. `ZOA`
2. `Google Play`
3. `USC`
4. `First Commonwealth`

After cleanup:
1. those weak likely matches were removed
2. the candidate set became materially smaller and cleaner

This proved a very important principle:
1. discovery quality is not primarily a UI problem
2. it is a data normalization problem

### 5.3 CourtListener lane
We built and deployed the first CourtListener research lane:
1. migration: `20260313235900_courtlistener_research_lane_v1.sql`
2. function: `supabase/functions/ingest-court-events/index.ts`

We then ran a manual audit batch on:
1. Facebook
2. Wattpad
3. Zynga
4. Adobe
5. MyFitnessPal
6. Canva

The function successfully created a run:
1. run id `fda92342-3d24-4b9b-a3a6-2c2a70159247`
2. `fetched_count = 22`
3. `upserted_count = 20`

But the output quality showed the real issue:
1. `Canva` matched `Canvas` cases
2. `Adobe` matched generic litigation and patent/corporate matters
3. `MyFitnessPal` matched litigation that is not automatically a consumer claim path

This is the clearest proof so far that:
1. CourtListener absolutely can expand coverage
2. but direct string search is not the magic
3. normalization, filtering, and promotion policy are the magic

## 6. The Real Problem
The real problem is not missing data sources.

The real problem is that discovery has four separate jobs, and they are easy to mix up:

1. user evidence collection
2. entity resolution
3. claim normalization
4. user-facing presentation

When these jobs get collapsed together, the product gets sloppy.

Example failure:
1. user has HIBP breach `Canva`
2. CourtListener search finds `Custom Canvas` litigation
3. brand string overlap looks high
4. system wrongly thinks this is a great lead
5. onboarding shows it as if Claimly found something brilliant

That is precisely the wrong experience.

So the correct architecture must separate:
1. evidence
2. research
3. normalized claim candidate
4. user-visible result

## 7. The Right Mental Model

### 7.1 HIBP is evidence
HIBP should answer:
1. what breach names touched this user?
2. what domains touched this user?
3. what known incidents are attached to this email?

HIBP should not answer:
1. what claim should we definitely show?

### 7.2 CourtListener is research
CourtListener should answer:
1. are there legal matters around this entity or incident?
2. is there signal that a settlement or class action exists?
3. are there parties, docket terms, or milestones worth attaching to this entity?

CourtListener should not answer:
1. should this case become a card right now?

### 7.3 Claim catalog is the compatibility surface
The claim catalog should answer:
1. what normalized claims do we know how to represent?
2. which are open?
3. which are track-only?
4. which are runnable?
5. which are location-eligible?

### 7.4 User claim candidates are the bridge
The candidate layer should answer:
1. what does Claimly believe might matter to this user?
2. with what confidence?
3. for what reason?
4. with what provenance?

## 8. The Best System Design

### 8.1 Stage A: Signal ingestion
Inputs:
1. HIBP breach names
2. HIBP domains
3. onboarding brand selections
4. later Gmail notices
5. later CourtListener inferred links

Outputs:
1. normalized `DiscoverySignal` rows
2. stable fingerprints
3. source-specific provenance

### 8.2 Stage B: Canonical entity resolution
This is the most important missing layer.

We need canonical entities such as:
1. `facebook`
2. `capital_health`
3. `adobe`
4. `myfitnesspal`
5. `wattpad`

Each entity should carry:
1. display name
2. domains
3. HIBP names
4. legal entity aliases
5. CourtListener party aliases
6. existing claim ids
7. source confidence history

Without this layer, every source keeps doing its own fuzzy matching.

### 8.3 Stage C: Research lead generation
This is where CourtListener belongs.

The right CourtListener job is:
1. take unmapped or weakly mapped HIBP entities
2. search for docket-level evidence
3. score the result conservatively
4. store research leads
5. do not surface them directly in onboarding

CourtListener research leads should become:
1. alias enrichment tasks
2. claim catalog candidate tasks
3. watchlist status updates

### 8.4 Stage D: Claim normalization
A lead should only become user-facing after it is normalized into one of these:
1. existing `claim_catalog` row
2. new vetted `claim_catalog` row
3. watchlist-only candidate with explicit non-runnable status

This normalization step must assign:
1. `claim_id`
2. title
3. brand
4. status
5. deadline or deadline display
6. official source URL
7. mode
8. location eligibility
9. confidence provenance

### 8.5 Stage E: Candidate scoring
User-facing candidate scoring should combine:
1. source strength
2. entity resolution strength
3. route quality
4. user relevance
5. timeliness

Suggested hierarchy:
1. `confirmed`
   - direct notice
   - direct Gmail proof
   - direct official admin match
2. `likely`
   - exact HIBP name or domain match to vetted open claim
3. `worth_checking`
   - strong entity match with imperfect route certainty
4. `watchlist`
   - meaningful legal relevance, but not ready to file

### 8.6 Stage F: Presentation
The user experience should not expose all four tiers in the same way.

#### Onboarding results page
Only show:
1. `confirmed`
2. `likely`
3. optionally top `worth_checking` if there are too few stronger results

Do not show:
1. raw CourtListener research leads
2. weak keyword links
3. weird legal noise

#### Your Claims
Can include:
1. `confirmed`
2. `likely`
3. good `worth_checking`

With explicit provenance and removable visibility.

#### Browse / watchlist / notifications
This is where weaker or newer inferred opportunities can live safely.

## 9. The Magic Moment, Properly Defined

The magic moment is not:
1. "we found anything"

The magic moment is:
1. "we found something that feels like you"
2. and "it looks trustworthy enough that you believe us"

So the results page must optimize for:
1. relevance over volume
2. explanation over surprise noise
3. clarity over breadth

### 9.1 The right content shape
The first results page should ideally show:
1. 1 to 3 strong cards
2. each with a reason chip
3. each with clean, human wording

Examples:
1. `Matched from breach data`
2. `Matched to a service tied to this email`
3. `Worth checking based on known incident data`

It should not show:
1. a long list
2. weird legal titles
3. cases that look unrelated

### 9.2 The right emotional contract
The page should communicate:
1. Claimly checked
2. Claimly found something understandable
3. Claimly is not bluffing

That is where trust comes from.

## 10. The Best Way To Solve This

### 10.1 Principle 1: make entity quality the center of the system
The canonical entity layer is the real unlock.

Without it:
1. HIBP stays brittle
2. CourtListener stays noisy
3. Gmail matching stays ad hoc
4. claim expansion stays manual-heavy

With it:
1. every source strengthens the same graph
2. every new vetted settlement benefits future users
3. the magic moment gets better over time

### 10.2 Principle 2: separate research from presentation
CourtListener should be allowed to be noisy in the research layer.
It should not be allowed to be noisy in the onboarding layer.

That means:
1. research leads can be broad
2. promotion rules must be strict

### 10.3 Principle 3: prefer fewer stronger cards
Discovery should win on:
1. relevance
2. trust
3. explainability

Not on:
1. count of cards

### 10.4 Principle 4: promote claims, not raw legal artifacts
What matters to Claimly is a normalized user opportunity.

Not:
1. a docket
2. a court opinion
3. an arbitrary legal hit

So every source must flow through:
1. normalization
2. routing assignment
3. confidence tiering

### 10.5 Principle 5: use CourtListener to find what HIBP alone cannot
This is the actual opportunity.

CourtListener should help when:
1. HIBP gives a breach name that does not map to a known claim
2. the claim is emerging
3. the claim is not yet in catalog
4. legal activity exists before official form publication

This is how we increase coverage without corrupting the UI.

## 11. The Execution Plan

### Phase 1: make discovery trustworthy
1. finish HIBP alias hygiene
2. add canonical entity records
3. move onboarding ranking to entity-first matching
4. suppress all weak-only results from the first page

Definition of done:
1. `a@gmail.com`-style tests no longer surface obviously weird cards
2. first results page feels coherent

### Phase 2: make CourtListener actually useful
1. keep `ingest-court-events` as research-only
2. add better query recipes:
   - `"brand" "data breach"`
   - `"brand" privacy settlement`
   - `"domain-root" breach`
3. add result exclusion logic for:
   - patent
   - securities
   - derivative
   - tax
   - employment
   - generic contract/business disputes
4. add promotion criteria:
   - settlement/breach/privacy consumer context
   - corroboration from another source
   - or manual approval

Definition of done:
1. CourtListener leads stop producing obviously silly top hits
2. leads become useful research material

### Phase 3: create claim-candidate promotion
1. build review path from `courtlistener_research_leads` -> new catalog candidate
2. allow manual or semi-automatic seeding into `claim_catalog`
3. attach provenance back to the CourtListener source rows

Definition of done:
1. new claims can appear because CourtListener found something we did not already have
2. but they still appear as normal Claimly claims with `claim_id`

### Phase 4: upgrade the magic moment
1. use entity-level ranking across:
   - HIBP
   - catalog
   - CourtListener-backed enrichments
   - later Gmail
2. show stronger reasons on cards
3. push weaker candidates into browse/watchlist, not first results

Definition of done:
1. the user feels "Claimly understood me"
2. not "Claimly dumped legal search results at me"

## 12. Data Model Recommendations

### 12.1 Add canonical entity tables
Recommended additions:
1. `claim_entities`
2. `claim_entity_aliases`
3. `claim_entity_claim_links`
4. `claim_entity_source_evidence`

These should support:
1. source-specific aliases
2. alias quality tiers
3. canonical display names
4. linkage to multiple claims if needed

### 12.2 Add promotion workflow fields
For research leads:
1. `review_status`
2. `review_notes`
3. `promoted_claim_id`
4. `promoted_at`
5. `reviewed_by`

This keeps research, review, and production claim inventory cleanly separated.

## 13. Ranking Recommendations

### 13.1 Onboarding score
Suggested ordering factors:
1. direct HIBP domain match to vetted open claim
2. direct HIBP breach-name match to vetted open claim
3. location eligibility pass
4. open/runnable route
5. recognizable brand
6. active deadline runway
7. user readability

### 13.2 CourtListener lead score
A lead should need at least one strong anchor:
1. exact breach/entity identity
2. consumer/breach/privacy phrase
3. or corroborating source

And should be penalized heavily for:
1. corporate IP disputes
2. securities matters
3. derivative shareholder cases
4. tax matters
5. employer disputes
6. generic contract litigation

## 14. What "Full Power" Should Mean
CourtListener at full power does not mean:
1. every CourtListener hit becomes a card

CourtListener at full power means:
1. more HIBP incidents can eventually map to real claims
2. earlier watchlist identification
3. stronger alias coverage
4. better catalog expansion
5. better future notifications

That is the correct definition of success.

## 15. Immediate Recommended Next Tickets

### Ticket A
Add a canonical entity layer.

Why:
1. this is the highest-leverage missing piece

### Ticket B
Refine `ingest-court-events` scoring using persisted audit examples.

Why:
1. we now have real noisy leads to tune against

### Ticket C
Add review UI/read-model for `courtlistener_research_leads`.

Why:
1. research is only useful if humans can triage it quickly

### Ticket D
Define promotion rules from research lead -> `claim_catalog` row.

Why:
1. this is how CourtListener actually creates new claims we did not have before

### Ticket E
Tighten the onboarding results page to prefer:
1. fewer stronger cards
2. better explanations
3. no weak spillover

Why:
1. this is how we protect the magic moment while the backend keeps expanding

## 16. Final Synthesis
The genius move is not to let every new source talk directly to the UI.

The genius move is:
1. treat HIBP as evidence
2. treat CourtListener as research
3. treat the claim catalog as normalized opportunity inventory
4. treat user claim candidates as the explainable bridge
5. treat the first results page as a trust surface, not a dump surface

If we do that:
1. coverage expands
2. trust stays high
3. new claims can be discovered before we had them before
4. and the user still gets a magical, believable moment instead of legal-search chaos

## Sources
1. CourtListener REST API: https://www.courtlistener.com/help/api/rest/
2. CourtListener Search API: https://www.courtlistener.com/help/api/rest/search/
3. HIBP API v3: https://haveibeenpwned.com/API/V3
4. HIBP breach directory: https://haveibeenpwned.com/PwnedWebsites
5. FTC refund overview: https://www.ftc.gov/enforcement/ftc-refund-programs/how-ftc-provides-refunds
