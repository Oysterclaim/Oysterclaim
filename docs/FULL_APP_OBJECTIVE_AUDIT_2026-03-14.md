# Full App Objective Audit

Date: 2026-03-15
Repo: `C:\Users\Ulofe\Downloads\claimly-native`

## 1. Executive summary

Claimly is no longer a loose prototype. It now has a real product shape:

- a personalized onboarding flow
- a real claim catalog with live/open vs closed logic
- an in-app claim runner with notice-ID gating, adaptive learning, and PDF fallback
- a personalized discovery system with HIBP-backed matching
- a middle state for `watching` when evidence exists but no verified live claim is open
- Gmail, notifications, and payment/fee collection scaffolding that goes beyond a mock app
- a simpler main navigation that is easier to understand:
  - `Claims`
  - `Your claims`
  - `Profile`

The app is materially stronger than a normal MVP because there are real systems behind it.

The app is not yet fully coherent end to end.

The main pattern across the codebase is:

- the product direction is stronger than the operational and normalization layer beneath it
- the evidence layer is stronger than the promotion layer
- the runner is stronger than the catalog quality loop
- the discovery architecture is stronger than the current entity coverage

In plain terms: Claimly now knows how it should work. The remaining work is getting the data, state, and ops layers to behave consistently enough to deserve the product promise.

The app is also now close enough to the truth of its product that controlled marketing can start.

Not broad paid launch.
Not vague hype.

But real, small-distribution learning can now begin because:

- the landing page can say one specific true thing
- the product actually demonstrates that thing
- the app navigation is cleaner than it was
- there is now enough trust infrastructure to learn from real users without faking maturity

## 2. Surface map

Core user surfaces in `src/screens`:

- `OnboardingFlow.tsx`
- `ClaimsScreen.tsx`
- `BrowseClaimsScreen.tsx`
- `ClaimDetailsScreen.tsx`
- `WebViewRunnerScreen.tsx`
- `QueueScreen.tsx`
- `MyClaimsScreen.tsx`
- `ActiveClaimsScreen.tsx`
- `PaidHistoryScreen.tsx`
- `UpdatesScreen.tsx`
- `ProfileScreen.tsx`

Key shared systems:

- local claim catalog: `src/data/top20Claims.ts`
- local adapter set: `src/data/adapters` with `41` adapter files
- claim state: `src/state/QueueContext.tsx`
- discovery state:
  - `src/lib/hibpDiscovery.ts`
  - `src/lib/emailDiscovery.ts`
  - `src/lib/discoveryClaims.ts`
  - `src/lib/watchItems.ts`
  - `src/storage/userClaimCandidates.ts`
- runner internals:
  - `src/screens/WebViewRunnerScreen.tsx`
  - `src/components/SecretsGateModal.tsx`
  - `src/lib/adaptive/*`
  - `src/lib/webview/*`
- auth:
  - `src/contexts/AuthContext.tsx`
- notifications:
  - `src/lib/newSettlementNotifications.ts`
  - `src/hooks/useNewSettlementNotificationSetup.ts`

Backend and edge lane:

- HIBP discovery: `supabase/functions/hibp-breach-scan/index.ts`
- CourtListener research lane: `supabase/functions/ingest-court-events/index.ts`
- notification pipeline: `supabase/functions/new-settlement-notifications/index.ts`
- Gmail sync functions
- discovery, candidate, and watch-item migrations from March 2026

## 3. Objective repo facts

Current repo counts from the live code:

- local claim rows in `top20Claims.ts`: `74`
- open claims: `63`
- closed claims: `11`
- claims with explicit `id_requirements`: `10`
- `track_only` claims: `5`
- local adapter files: `41`

These numbers matter because they show the app is already operating on a fairly large product surface. This is no longer a tiny manually curated MVP.

## 4. What is solid

### 4.1 Onboarding now has a real shape

`OnboardingFlow.tsx` is no longer just a form wizard. It has:

- intro
- no-paywall trust moment
- combined profile + email step
- discovery transition/loading step
- personalized results step
- brand picker fallback

Important strengths:

- HIBP discovery is actually invoked from onboarding
- onboarding can now show:
  - live mapped claims
  - watch items
  - or cleanly fall through to brand picker
- the user does not always hit a dead-end if discovery is weak

This is one of the strongest parts of the current app because the UX now reflects the actual architecture: not everything becomes a claim immediately, but discovery still has value.

### 4.2 The claim runner is substantial

`WebViewRunnerScreen.tsx` is not a thin WebView wrapper. It includes:

- adapter selection and fallback
- step detection
- allowlist enforcement
- completion heuristics
- adaptive snapshot capture
- smart prefill learning
- profile learning
- required secret handling
- PDF fallback and prefilled PDF generation
- Cloudflare and browser handoff handling
- Gmail sync trigger support

This is meaningfully beyond a prototype browser shell.

The runner's biggest strength is that it is trying to learn from live sessions, not just hardcode forms forever.

### 4.3 Discovery architecture now has the right layers

The discovery system now has distinct layers:

- raw evidence
- normalized candidates
- watch items
- live claims

And the repo now reflects that in actual code and schema:

- `user_claim_candidates`
- `user_watch_items`
- `user_discovery_emails`
- canonical entity tables and scoring migrations

That separation is the right architecture. It prevents "everything the system sees" from being shown as "a claim you can file now."

### 4.4 The watch state is a real product feature

This is one of the best product decisions in the repo.

Instead of forcing discovery into a binary:

- found a claim
- found nothing

the app now supports:

- actionable claim
- relevant thing we are watching

That is the correct bridge between breach evidence and actual settlement availability.

### 4.5 There is real backend ambition, not just frontend ambition

This repo contains serious backend work:

- discovery signal ledger
- scoring versions
- research queue
- candidate view model
- ops metrics
- notification tables
- Gmail tracking
- filing evidence and lifecycle schema

That matters because Claimly's promise cannot be delivered by screens alone.

## 5. What is partial

### 5.1 Discovery is real, but `databreach.com` is still only a slot

`src/lib/emailDiscovery.ts` has the right provider structure:

- `hibp`
- `databreach`

But `databreach` still returns:

- `provider_not_enabled`

So the architecture is ready, but the provider is not live.

This means Claimly currently behaves like:

- HIBP-first discovery
- with future-proofing for a second breach evidence lane

not:

- true multi-provider breach discovery

### 5.2 Canonical entity scaffolding exists, but coverage does not yet match ambition

The discovery foundation migrations are in place, and HIBP now resolves through cleaner evidence and entity-aware matchers.

But coverage is still thin relative to the evidence volume.

The clearest proof from live debugging:

- `elonmusk@gmail.com`
  - `38` raw HIBP breaches
  - `29` usable after junk filtering
  - `1` mapped breach

That is not an intake problem. It is an entity coverage and promotion problem.

### 5.3 CourtListener exists as a research lane, not yet as a high-quality promotion engine

The CourtListener lane is real:

- queue exists
- ingest function exists
- research lead tables exist

But it is still best described as:

- structured research intake

not:

- clean same-session discovery expansion
- high-confidence automatic promotion

This is the correct current posture. It would be risky to pretend CourtListener is already producing user-safe claims at scale.

### 5.4 Notifications are partially real, partially scaffolding

The repo includes:

- onboarding brand preference sync
- Expo push registration
- new settlement notification subscription hooks
- Android signal hooks

But the fully differentiated experience:

- `we found a claim form for something we were watching for you`

is still not complete end to end in practice.

The shape is there. The final loop is not yet mature.

### 5.5 Claim lifecycle is coherent, but relies on mixed truth sources

`useClaimLifecycle.ts` merges:

- queue state
- Gmail updates
- payout signals

That is useful, but it also means lifecycle truth is still assembled client-side from multiple sources rather than coming from a single authoritative claim-state engine.

This works for now, but it creates long-term drift risk.

## 6. What is weak or risky

### 6.1 The app is still split between local catalog truth and wider discovery truth

This is the biggest architectural seam in the product right now.

Discovery can hydrate claims from Supabase `claim_catalog` using `src/lib/discoveryClaims.ts`.

But many core app systems still hard-depend on local `TOP20_CLAIMS`:

- `QueueContext.tsx`
- `ClaimsScreen.tsx`
- `BrowseClaimsScreen.tsx`
- `QueueScreen.tsx`
- `useClaimLifecycle.ts`
- `ClaimDetailsScreen.tsx`
- `WebViewRunnerScreen.tsx` fallback lookup
- `claimBrandLogos.ts`

Concrete consequence:

- a discovery claim can exist outside local `TOP20_CLAIMS`
- the app can hydrate and display it in some places
- but queueing and several local flows still only trust local IDs

This means the system is only partially normalized.

The product promise says mapped claims should use normal Claimly claim IDs like every other claim. The codebase is moving in that direction, but it is not all the way there yet.

### 6.2 Auth still has a fail-open anonymous flavor

`AuthContext.tsx` still tries anonymous sign-in on boot if there is no session.

That is understandable historically, but it is now a source of ambiguity because:

- parts of discovery have already been refactored to avoid depending on anonymous auth
- onboarding preview and manual scan behavior now have their own no-session paths

So auth behavior and discovery behavior are not fully aligned yet.

This does not necessarily break the app, but it makes reasoning about "who the user is right now" less clean than it should be.

### 6.3 The runner is strong, but still heuristic-heavy

`WebViewRunnerScreen.tsx` contains a lot of real work, but many important decisions still rely on heuristics:

- completion URL tokens
- title token detection
- step label inference
- transient retry behavior
- secret capture heuristics

This is acceptable for a runner of this kind, but it means:

- reliability depends on continued real-world tuning
- regressions are likely as more claims are added

This is not a criticism of the current implementation. It is the nature of the problem. But it is still a risk.

### 6.4 The watch layer is now truthful, but still needs better curation

The watch state works. That is a real achievement.

But the quality issue moved from:

- "we show junk as claims"

to:

- "we may still show technically real but low-value breach evidence in discovery/watch"

The recent HIBP cleanup already filters obvious garbage:

- alien stealer and alien txt
- exploit.in
- telegram
- combo lists
- txtbase

But second-tier low-signal items still remain.

This is now a curation problem, not a basic plumbing problem.

### 6.5 Catalog quality still needs continuous ops, not just code edits

At `74` local claim rows and `41` adapters, the catalog is no longer small enough to stay trustworthy through occasional manual cleanup alone.

It needs:

- verification cadence
- explicit retirement discipline
- category and ranking maintenance
- notice-gating review
- live URL checks

Without that, the app will drift again.

## 7. Product-by-product assessment

### 7.1 Claims screen

Current strengths:

- summary card
- `Claims` as the simpler top-level mental model
- tracked claims
- candidate-driven personalization
- discovery feedback recording on removal

Current weaknesses:

- still local-catalog-centric
- watch state was intentionally removed from this surface, which keeps it cleaner
- the main personalized surfaces are now split between onboarding/discovery and claims

Assessment:

- good surface
- cleaner than before
- not the main bottleneck

### 7.2 Browse

Current strengths:

- category rails
- location filtering
- better sorting logic
- cleaner CTA treatment

Current weaknesses:

- still driven entirely by local catalog
- category quality depends on local metadata correctness
- visual curation and logo consistency are still mixed

Assessment:

- solid browse UX for the current catalog
- not yet scalable as the sole discovery universe

### 7.3 My Claims and lifecycle

Current strengths:

- clear split between active and paid
- fee collection hook exists
- payout and event integration is real
- removal is now possible from this surface too, which makes ownership behavior more consistent

Current weaknesses:

- lifecycle truth remains composite, not canonical
- watch state is intentionally not here, which is a good product choice

Assessment:

- strong enough for current state
- should eventually move toward a more authoritative lifecycle backend

### 7.6 Navigation and surface coherence

This is materially better than it was.

The old shape had one common product problem:

- too many adjacent screens with overlapping meaning

The newer shape is better:

- `Claims`
  - explore
  - add
  - browse more
- `Your claims`
  - active
  - paid
  - remove if needed
- `Profile`
  - settings
  - connections

This is easier to explain, easier to market, and easier for first-time users to hold in their heads.

That matters because distribution and retention both improve when the app can be understood quickly.

### 7.4 Profile

Current strengths:

- real profile storage
- vault visibility and deletion
- Gmail connect and disconnect
- onboarding reset
- multi-email discovery UI exists

Current weaknesses:

- still carries some infrastructure feel
- profile is serving too many system functions at once

Assessment:

- functional and useful
- not yet especially elegant

### 7.5 WebView runner

Current strengths:

- substantial and differentiated
- handles notice IDs, PDFs, adaptive learning, and capture

Current weaknesses:

- complicated
- highly heuristic
- hard to reason about casually

Assessment:

- one of Claimly's biggest assets
- also one of its biggest maintenance risks

## 8. Discovery and intelligence assessment

### 8.1 What is working

- HIBP can run in onboarding even without a settled session
- mapped candidates can land in the UI
- watch items can be created and shown
- user feedback can be recorded
- multi-email support exists
- raw-vs-usable breach evidence can now be measured

### 8.2 What is not yet working at full power

- `databreach.com` is not yet live
- CourtListener is not yet high-quality enough for direct discovery expansion
- entity coverage is still too sparse
- promotion from evidence to real claims is still the major bottleneck

### 8.3 Most important current truth

The app now has enough observability to say:

- the evidence layer is not the main weakness anymore
- the promotion layer is

That is a very important milestone.

Before these recent passes, that bottleneck was fuzzy. Now it is measurable.

## 9. Objective strengths vs weaknesses

### Strengths

- coherent product direction
- real runner depth
- real backend schema ambition
- meaningful middle state (`watching`)
- live discovery path
- much better observability than before

### Weaknesses

- discovery claims still not fully first-class everywhere
- catalog and queue still partly local-only
- provider expansion incomplete
- entity coverage still thin
- curation still needs human and ops tightening
- auth and session model still slightly messy

## 10. What is actually missing

Not missing:

- core product concept
- screen architecture
- discovery direction
- runner ambition
- backend seriousness

Still missing:

- true catalog unification between local and remote claims
- live `databreach.com` integration
- stronger entity coverage and alias normalization
- robust watch-to-claim conversion notifications
- a production-grade catalog ops loop
- final discovery curation layer for low-value but non-junk breach items

Also still missing:

- a finalized growth instrumentation layer that cleanly measures:
  - landing page to install
  - onboarding completion
  - claim added
  - form opened
  - filed / submitted progression

## 11. Recommended next priorities

### Priority 1: unify claim identity across the app

The app should stop having two classes of claims:

- local top claims
- broader discovery and catalog claims

As long as queue, lifecycle, and details still privilege `TOP20_CLAIMS`, the discovery architecture will stay partially constrained.

### Priority 2: add second-tier evidence curation

Now that obvious junk is filtered, the next layer should suppress:

- weird but technically real breach items
- low-value or poor-experience watch items

for user-facing discovery, while keeping them available for ops and debug.

### Priority 3: bring `databreach.com` online as a second evidence provider

The architecture is ready. That provider is the next real force multiplier.

### Priority 4: tighten watch-to-claim conversion

The watch state is only as good as the monitoring and promotion loop behind it.

Claimly needs to get faster and more reliable at:

- research outcome
- verified claim path found
- promotion to normalized claim
- personal notification to the user

### Priority 5: keep catalog ops disciplined

At this size, catalog correctness needs to become a standing workflow.

### Priority 6: start controlled distribution with one proven message

Claimly is now strong enough for small, real-world marketing tests if the message stays narrow and true.

The best current truth is still:

- `The official settlement form opens inside the app.`

That should be the core of:

- landing page
- video demo
- Reddit and TikTok tests
- direct creator/operator outreach

The immediate goal is not broad awareness.

It is to learn:

- which exact sentence creates trust
- which audience segment cares most
- which channel produces actual claim intent instead of curiosity clicks

## 12. Bottom line

Claimly is no longer "just an app with claim cards."

It is now:

- a real evidence system
- a real research system
- a real filing runner
- and a partially unified claim product

The app's main problem is no longer lack of ambition or lack of systems.

The main problem is that the systems are unevenly mature:

- some parts already behave like a serious product
- others still behave like a smart prototype wrapped around a local catalog

That is a much better problem to have.

The next phase is not inventing a new product direction. It is making the current direction consistent enough that every layer tells the same truth.

And now that the navigation, site messaging, and product proof are cleaner, Claimly can begin small, honest marketing tests without pretending it is more finished than it is.
