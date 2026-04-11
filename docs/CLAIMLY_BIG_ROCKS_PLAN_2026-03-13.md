# Claimly Big Rocks Plan
Date: March 13, 2026
Status: Working plan

## 1. Goal

Capture the biggest remaining work so Claimly can feel trustworthy, useful, and scalable as one product.

This is not a screen wishlist.
This is the short list of systems and product moments that still matter most.

## 2. Biggest Remaining Work

## 2.1 Filing Reliability

What is still missing:
1. stronger resilience when official claim forms change
2. better handling for notice ID / PIN / login-gated flows
3. more reliable proof upload and captcha handoff patterns
4. clearer failure recovery when a filing run breaks mid-flow
5. claim-by-claim instrumentation for runner success and failure

Why it matters:
1. Claimly is not only discovery
2. the filing step is where trust is won or lost

## 2.2 Claim Lifecycle Truth

What is still missing:
1. cleaner rules for how claims move between `Your claims`, `My Claims`, `Active Claims`, `Paid History`, and `Updates`
2. stronger source-of-truth rules across local queue state, filing state, Gmail state, and fee state
3. fewer ambiguous states and labels
4. clearer user-facing explanations for where a claim is in its journey

Why it matters:
1. users should never wonder where a claim went
2. lifecycle confusion makes the whole product feel less real

## 2.3 Gmail Sync And Payout Tracking Hardening

What is still missing:
1. better sync reliability and retry behavior
2. duplicate event suppression
3. confidence scoring for payout and status detections
4. stronger failure states when Gmail is stale or disconnected
5. cleaner explanations when tracking is uncertain
6. reliable settlement-match notifications when a new settlement appears to relate to the user
7. reliable notifications when a newly announced settlement may matter to the user
7. notification triggers based on Gmail evidence, onboarding/profile signals, HIBP evidence, and other inferred relevance
8. clear distinction between:
   - new relevant settlement found
   - newly announced settlement worth checking
   - payout/status update on an existing claim
   - lower-confidence inferred match worth checking
9. notification preference controls so the product stays helpful instead of noisy

Why it matters:
1. payout tracking is one of Claimly's strongest trust loops
2. if it feels noisy, the product feels shaky
3. proactive relevant-settlement alerts and new-settlement alerts are some of the best reasons to keep the app installed

## 2.4 Catalog Quality, Freshness, And Ops

What is still missing:
1. better deadline freshness
2. more reliable open vs closed status truth
3. de-duplication and overlap handling
4. stronger region and eligibility verification
5. lightweight operator workflows for broken, stale, or low-confidence claims

Why it matters:
1. stale catalog quality pollutes every surface
2. discovery, browse, and filing all depend on this

## 2.5 Personalized Discovery And Ranking

What is still missing:
1. stronger ranking based on ease, confidence, eligibility, and relevance
2. better "why shown" reasons
3. clearer distinction between easy wins and higher-friction claims
4. better use of onboarding, HIBP, Gmail, and profile signals together
5. smarter browse section ordering over time

Why it matters:
1. Claimly should feel like it found claims for this user
2. not like it loaded a large list

## 2.6 Onboarding Discovery Proof

This remains one of the most important product moments.

Required behavior:
1. page 1 is intro
2. page 2 is the no-paywall trust page
3. page 3 is combined profile + email
4. immediately after that combined step, run the HIBP-backed discovery step
5. if mapped claims exist, show the real results moment
6. if mapped claims do not exist, fall back cleanly to the brand picker or continue when other signal is sufficient
7. do not show a dead-end no-result HIBP page

Why it matters:
1. this is one of Claimly's best "magic" moments
2. it turns onboarding from promise into believable discovery

## 2.7 Production Hardening

What is still missing:
1. stronger analytics coverage
2. better crash and error reporting
3. critical-flow test coverage
4. safer environment and release validation
5. stronger resilience for auth, Gmail, and payment dependencies

Why it matters:
1. this is what makes iteration safe
2. growth without hardening creates operational pain fast

## 2.8 Admin And Operator Tooling

What is still missing:
1. internal claim review and editing workflows
2. broken-form reporting
3. adapter health visibility
4. Gmail sync health monitoring
5. discovery-source monitoring for HIBP and other evidence pipelines
6. visibility into notification delivery health, failure rate, and send quality

Why it matters:
1. the catalog is now too large to manage only through code edits
2. operations quality needs product support too

## 3. Recommended Build Order

## 3.1 Phase 1: Must-Have Product Truth

1. filing reliability
2. claim lifecycle truth
3. Gmail sync and payout tracking hardening

## 3.2 Phase 2: Make Discovery Feel Special

1. onboarding discovery proof
2. personalized discovery and ranking
3. catalog quality and freshness

## 3.3 Phase 3: Scale Without Chaos

1. production hardening
2. admin and operator tooling

## 4. Short Decision

Decision:
1. the biggest remaining work is not adding more screens
2. the biggest remaining work is making discovery, filing, lifecycle, and tracking feel trustworthy together
3. the HIBP step right after the combined profile + email onboarding step is a core planned product moment and should stay explicit in the roadmap
