# Claims Ranking And Browse Navigation Spec
Date: March 13, 2026
Status: Draft

## 1. Goal

Make claims feel current, recognizable, and easy to navigate.

The app should:
1. Prefer claims people are broadly eligible for.
2. Prefer brands people recognize.
3. Prefer claims that are easy to file.
4. Make browse feel scannable instead of like one long dump.

## 2. Current Problems

## 2.1 Catalog Freshness

The UI hides expired claims at render time, but the catalog itself is not reliably current.

Examples seen in repo on March 13, 2026:
1. Some rows still say `open` even when their deadline has already passed.
2. This means app behavior depends on screen logic compensating for stale claim data.

Rule:
1. Catalog should be current on its own.
2. UI filtering is a safety net, not the main freshness strategy.

## 2.2 Ranking Is Too Simple

Current ordering is mostly a hard-coded brand priority list.

That helps recognition, but it does not answer:
1. Can most people actually file this?
2. Does this require a notice ID?
3. Does this require proof?
4. Is this national or limited to one state/city?
5. Is this a runnable form or only track-only?

Result:
1. Some recognizable brands appear too high even when eligibility is narrow.
2. Some easy, broad, no-proof claims do not get enough visibility.

## 2.3 Browse Is Too Hard To Scan

Current browse behavior is too close to a flat list.

Problems:
1. Not enough grouping.
2. No obvious sort modes.
3. No clear reason why a claim is shown.
4. Too much cognitive work to find easy wins.

## 3. Product Direction

We should optimize browse for:
1. likely eligibility
2. brand recognition
3. filing ease
4. deadline urgency

Not for:
1. raw payout cap alone
2. niche legal categories first
3. random catalog order

## 4. Ranking Model

## 4.1 Primary Sort: `Best for you`

Default ranking should be a weighted score, not only brand order.

Suggested inputs:
1. Broad eligibility
   - national > state-limited > city-limited
2. Brand recognition
   - Amazon, Google Play, Facebook, Wells Fargo, Robinhood, Tinder, DoorDash, etc.
3. Filing ease
   - no notice ID required
   - no proof required
   - guided web form available
4. Current relevance
   - active
   - not close to stale/uncertain status
5. Personal relevance
   - matched from onboarding brands
   - matched from Gmail
   - matched from HIBP
   - matched from profile location

## 4.2 Suggested Ranking Heuristic

Initial practical scoring:
1. `+40` national claim
2. `+20` state-limited claim
3. `+0` city-limited claim
4. `+30` recognizable brand tier 1
5. `+20` recognizable brand tier 2
6. `+20` no notice ID required
7. `+15` no proof required
8. `+15` guided runnable form
9. `+10` matched onboarding brand
10. `+20` matched Gmail / HIBP / notice evidence
11. `-20` track-only
12. `-20` notice required
13. `-15` proof required

This does not need to be perfect first.
It needs to be more truthful than brand-only ordering.

## 4.3 Secondary Sort Modes

Add explicit browse modes:
1. `Best for you`
2. `Big brands`
3. `Easy to file`
4. `Closing soon`
5. `Track only`

Definitions:
1. `Big brands`: recognition-first
2. `Easy to file`: no notice ID, no proof, runnable form
3. `Closing soon`: nearest active deadlines first
4. `Track only`: claims without verified runnable filing flow

## 5. Browse Navigation Changes

## 5.1 Structure

Browse should not feel like one long generic list.

Use grouped sections:
1. `Best for you`
2. `Easy claims`
3. `Big brands`
4. `Location-limited`
5. `Notice ID required`
6. `Track only`

Not every section must always render.
Only show a section when it has enough useful claims.

## 5.2 Filters

Add simple filters near the top:
1. `National`
2. `My state`
3. `No ID`
4. `No proof`
5. `Big brands`
6. `Track only`

Optional second pass:
1. brand search
2. category filter
3. deadline filter

## 5.3 Card Labels

Each card should explain filing friction and scope fast.

Preferred chips:
1. `National`
2. `California only`
3. `Notice ID required`
4. `No ID needed`
5. `Proof needed`
6. `No proof`
7. `Track only`
8. `Guided`

## 5.4 Why Shown

When possible, add one short reason line:
1. `Matched from your brands`
2. `Popular national claim`
3. `Available in your state`
4. `Found from Gmail`
5. `Requires notice email`

This improves trust and reduces “why am I seeing this?” friction.

## 6. Catalog Freshness Requirements

## 6.1 Data Rule

We should not rely on screen logic alone to hide stale rows.

Needed:
1. Regular verification of official URLs and deadlines.
2. Catalog rows updated when deadlines pass.
3. A freshness field for each claim.

Suggested fields:
1. `last_verified_at`
2. `verification_status`
3. `official_status`
4. `deadline_confidence`

## 6.2 UI Rule

UI should still keep the current deadline safety filter.

But product truth should come from:
1. verified catalog
2. official source links

## 7. Recommended UX For Claims vs Browse

## 7.1 `Your claims`

Show:
1. matched claims
2. queued claims
3. track-only claims user chose to follow

This screen should feel personal and compact.

## 7.2 `Browse settlements`

Show:
1. strong defaults
2. clear filters
3. grouped sections
4. visible friction chips

This screen should feel explorable, not exhaustive.

## 8. Implementation Order

Recommended sequence:
1. Add this ranking spec and align product direction.
2. Replace hard-coded brand-only sort with score-based ranking.
3. Add grouped browse sections.
4. Add top-level sort chips.
5. Add friction/scope chips on cards.
6. Add “why shown” explanations.
7. Add catalog freshness metadata and verification workflow.

## 9. Guardrails

1. Do not rank by payout cap alone.
2. Do not place niche or city-limited claims above broad national claims by default.
3. Do not hide filing friction such as notice ID or proof requirements.
4. Do not call claims “up to date” unless official dates and URLs were recently verified.
5. Do not make browse feel like a legal database dump.

## 10. Short Decision

Decision:
1. Keep recognizable brands prominent.
2. Stop using brand recognition as the main ranking system.
3. Make browse easier through sections, sort modes, and friction labels.
4. Treat catalog freshness as a first-class product problem, not just a UI filter.
