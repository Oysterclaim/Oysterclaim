# Claimly Product Alignment Gaps
Date: March 13, 2026
Status: Working product alignment note

## 1. Goal

Define what still needs to happen for the app to fully feel like Claimly.

Claimly should feel like:
1. a real claim discovery product
2. a filing assistant
3. a payout and status tracker

Not like:
1. a generic settlement catalog
2. a legal database
3. an MVP with mixed product directions

## 2. What Now Feels Right

These parts are moving in the right direction:
1. onboarding is becoming discovery-first
2. first-screen messaging is clearer
3. email-first input is better than quiz-first
4. Gmail is framed around hidden-settlement discovery
5. claim details are more specific and useful
6. profile and secrets are more understandable

This is the right product direction.

## 3. What Still Feels Off

The app is still not fully coherent.

Main issue:
1. old MVP behavior and new product direction are still mixed together

Result:
1. some screens feel like Claimly
2. some screens still feel like internal scaffolding or a generic claims browser

## 4. Highest-Priority Gaps

## 4.1 `Your claims` Does Not Feel Personalized Enough

Problem:
1. `Your claims` still behaves too much like a list container.
2. It does not yet strongly explain why claims are shown.
3. Ranking is not yet based on real user relevance.

Needed:
1. rank by broad eligibility, recognition, and ease
2. show `why shown` reasons
3. surface the strongest claims first
4. make the screen feel obviously personal

## 4.2 `Browse settlements` Still Feels Too Hard To Navigate

Problem:
1. browse is still too close to a flat catalog
2. it takes too much effort to find easy wins
3. filing friction is not obvious enough

Needed:
1. grouped browse sections
2. better ranking
3. easier scanning
4. friction chips like:
   - `No ID`
   - `Proof needed`
   - `California only`
   - `Track only`
5. sort modes and filters

## 4.3 Claim Ranking Is Not Strong Enough

Problem:
1. current ordering leans too much on brand priority
2. it does not strongly optimize for:
   - broad eligibility
   - no notice ID
   - no proof
   - national coverage
   - likely conversion

Needed:
1. score-based ranking
2. user-relevance weighting
3. better defaults in both `Your claims` and browse

## 4.4 Catalog Freshness Is Still A Product Problem

Problem:
1. claims may still be marked `open` in the catalog after deadlines pass
2. UI logic is compensating for stale data

Needed:
1. freshness metadata
2. regular official-source verification
3. clearer catalog truth
4. less dependence on render-time deadline filtering

## 4.5 Onboarding Handoff Is Still Too Soft

Problem:
1. onboarding is now much better, but still ends on a soft done state
2. it should hand the user directly into product value

Needed:
1. remove or reduce the done screen
2. land directly in `Your claims`
3. show obvious value immediately after onboarding

## 4.6 Discovery Proof Is Not Fully Built Yet

Problem:
1. onboarding now points toward discovery-first behavior
2. but the strongest proof moment is still missing

Needed:
1. actual results moment after email input when mapped claims exist
2. no dead-end no-results page
3. clear fallback to brand picker only when needed

This is one of the most important missing product moments.

## 4.7 Some UI Still Feels Like MVP Scaffolding

Problem:
1. some screen flows still feel transitional rather than final
2. some labels, structure, and navigation still reveal internal build phases

Needed:
1. fewer placeholder-feeling transitions
2. cleaner route sequencing
3. more consistent visual intent across claims, browse, onboarding, and profile

## 5. Product Standard To Hold Everything Against

Every major surface should answer:
1. why am I seeing this?
2. can I probably file this?
3. how hard is this to file?
4. what should I do next?
5. why should I trust this?

If a screen cannot answer those questions quickly, it still needs work.

## 6. What Claimly Should Feel Like End-To-End

Ideal product feeling:
1. I gave very little input
2. Claimly found things that feel plausible
3. I can tell which claims are easy vs hard
4. I understand why a claim is shown
5. I can move from discovery to filing without confusion

That is the experience the app still needs to fully deliver.

## 7. Recommended Execution Order

## 7.1 Immediate

1. finish onboarding handoff
2. replace soft done state with direct entry into `Your claims`
3. clean up the active onboarding flow fully

## 7.2 Next

1. rebuild claims ranking
2. improve `Your claims`
3. improve browse navigation
4. add friction chips and `why shown`

## 7.3 After That

1. build real results moment after email input
2. tighten mapped-claim discovery UX
3. improve claim freshness system

## 8. Short Decision

Decision:
1. onboarding direction is now closer to correct
2. the app as a whole is not fully aligned yet
3. the remaining center of gravity is claims ranking, browse usability, catalog freshness, and stronger personalization
4. the next work should focus on making the product feel clearly useful, not just functional
