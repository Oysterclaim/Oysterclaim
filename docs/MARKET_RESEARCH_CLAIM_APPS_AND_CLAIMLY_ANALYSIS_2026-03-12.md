# Market Research: Claim Apps And Claimly Analysis
Date: March 12, 2026
Status: Working market read

## 1. Summary

The market is real, but messy.

Three patterns dominate:
1. Free settlement/news content sites.
2. Subscription or growth-hacked claim apps promising "money you're owed".
3. A newer class of apps trying to personalize matching using real user data.

The strongest current consumer-facing competitor signal is not generic browsing.
It is personalized matching.

Catch appears to be the clearest direct signal here:
1. free
2. transaction-history-based matching
3. simple claim-finder framing

Most other products lean harder on:
1. broad claims
2. subscription economics
3. social-proof-heavy landing pages
4. weak clarity on how matching really works

That creates an opening for Claimly.

Claimly should not try to win by sounding louder.
Claimly should win by feeling more real.

## 2. Market Segments

## 2.1 Free Content And Alert Sites

Examples:
1. Claim Depot
2. Top Class Actions
3. ClassAction.org
4. Join Class Actions

What they do well:
1. Large settlement inventory
2. Strong SEO
3. Newsletters and alerts
4. Education and updates

What they do not solve:
1. personalized proof
2. user-specific eligibility evidence
3. in-product filing assistance
4. reusable claim data

Takeaway:
1. These are inventory and awareness players, not magical claim-matching products.

## 2.2 Consumer Claim Apps

Examples seen live:
1. Catch
2. Claimed
3. Payout
4. Compensate
5. Collect
6. Class Action Buddy
7. Settlement Swipe

Common positioning:
1. `find money you're owed`
2. `discover settlements you qualify for`
3. `file in minutes`
4. `get paid`

Common mechanics:
1. browse active settlements
2. light matching
3. claim filing guidance
4. reminders or tracking

Common weaknesses:
1. they often sound more certain than their evidence supports
2. many rely on large marketing claims
3. trust can break if the app feels like a paid link directory

## 2.3 Back-Office Research Sources

Examples:
1. CourtListener
2. official settlement sites
3. administrator sites
4. HIBP
5. HHS OCR breach portal
6. state AG breach notice repositories

These are not end-user competitors.
They are infrastructure and intelligence inputs.

Claimly should use them behind the scenes.

## 3. Competitor Notes

## 3.1 Catch

Most important current competitor to study.

What it says publicly:
1. free
2. helps users find and claim class action settlements
3. analyzes transaction history and matches it against active court-approved settlements

Why it matters:
1. this is the clearest current example of evidence-backed matching in the category
2. it uses real user data, not just generic browsing
3. it makes the value prop obvious fast

Implication for Claimly:
1. Gmail plus HIBP can play a similar role for trust
2. Claimly should frame discovery as `we found this because of your data`, not `browse these lawsuits`

## 3.2 Claimed

Public positioning:
1. `Find money you're already owed`
2. claims to monitor settlements and submit claims on the user's behalf
3. heavy social proof and payout examples

Takeaway:
1. strong headline
2. simple consumer promise
3. less obvious evidence story

## 3.3 Payout

Public positioning:
1. browse hundreds of active settlements
2. file in minutes
3. get paid
4. strong scale and rating claims

Useful note:
1. Payout at least includes a visible disclaimer that it is a discovery platform, not a law firm, and does not guarantee eligibility or earnings

Takeaway:
1. better legal hygiene than some competitors
2. still very broad and generic in the matching story

## 3.4 Compensate

Public positioning:
1. `Find the money that's already yours`
2. `automatically track 1,200+ settlements`
3. strong claims about average yearly recovery

Takeaway:
1. broad promise
2. strong emotional language
3. same category risk: it can sound too good before the user sees why

## 3.5 Collect

Public positioning:
1. browse settlements
2. file your claim
3. track payouts

Takeaway:
1. clean product loop
2. still mostly generic settlement discovery
3. less differentiated on evidence

## 3.6 Claim Depot / Top Class Actions / ClassAction.org

They matter even if they are not the same product shape.

What they are good at:
1. inventory
2. timeliness
3. newsletters
4. search demand capture

What they are bad at:
1. proving why this user should care right now
2. converting data into personalized claim opportunities

## 4. Trust And User Skepticism In This Category

This category has a trust problem.

Users worry about:
1. scams
2. fake settlement sites
3. vague matching claims
4. subscriptions that only open external links
5. giving apps personal data without a clear reason

Observed market trust risks:
1. AARP and scam-watch guidance warn that fake settlement emails and sites are common.
2. Reddit discussions show repeated skepticism about paid claim apps.
3. Users specifically complain when an app implies it files claims but really just forwards them to external forms.

Important consequence:
1. Claimly cannot sound like a hype app.
2. Claimly has to answer `why this claim?` very quickly.
3. Claimly has to prove it is helping more than a settlement list plus affiliate links.

## 5. Claimly Analysis From This Repo

Based on current codebase, Claimly already has more real infrastructure than most consumer competitors.

## 5.1 Current Product Shape

Current app shape in repo:
1. onboarding flow with profile and brand quiz
2. claims list and browse flows
3. claim detail screen
4. runnable in-app WebView claim flow
5. local vault for reusable filing details
6. Gmail OAuth and Gmail sync
7. HIBP scan trigger
8. candidate scoring backend
9. tracked claims and payout/update concepts

This is materially more ambitious than a basic settlement listing app.

## 5.2 Current Strengths

### A. Claim filing execution
Claimly does more than discovery.
It has a real claim runner.

That matters because many competitors stop at:
1. discovery
2. links
3. reminders

Claimly can actually help complete official flows.

### B. Reusable private data
Claim IDs, PINs, and related values are stored locally on device and reused.

That is a meaningful UX edge if explained correctly.

### C. Gmail infrastructure
Claimly already has:
1. Gmail connect
2. Gmail sync
3. extracted secrets
4. receipt mining
5. lifecycle and payout signals

Most competitor sites publicly emphasize discovery, not inbox-derived evidence.

### D. HIBP infrastructure
Claimly already has an HIBP edge function and trigger flow.

That gives Claimly a path to a much stronger first-run trust moment than generic browse products.

### E. Candidate scoring model
The repo already has `user_claim_candidates`, discovery signals, alias mapping, and evidence tier concepts.

That means Claimly can become an actual evidence-based matching engine, not just a settlement browser.

### F. CourtListener is now available
Claimly now has CourtListener API access available for back-office use.

That matters because:
1. HIBP can find real incidents that Claimly catalog does not yet cover.
2. CourtListener can help research those gaps.
3. This reduces the chance that HIBP trust moments go to waste.

## 5.3 Current Weaknesses

### A. Trust wording is ahead of evidence
Current product copy sometimes sounds more certain than the evidence the user has seen.

Examples from repo:
1. payout estimate shown too early in onboarding
2. `Your claims` can include weakly personalized items
3. Gmail CTA is vague
4. `Secrets` empty state is underexplained

### B. Catalog coverage is still the bottleneck
Claimly has strong machinery, but limited current catalog breadth compared with broad listing sites.

This means:
1. HIBP or Gmail may find real incidents
2. but Claimly may not yet have the linked claim row or runnable form

### C. Discovery proof is not yet surfaced well
The backend has richer evidence than the frontend currently shows.

That weakens the perceived intelligence of the product.

### D. Some placeholder or half-finished UI still leaks through
Examples:
1. `Quiz tools (soon)`
2. current helper/tip UI feels heavy
3. some trust-critical pages still read like internal MVP scaffolding

## 6. Strategic Positioning For Claimly

Claimly should not position as:
1. another class action list
2. another newsletter
3. another paid link-out app

Claimly should position as:
1. the app that actually finds claims tied to your real history
2. the app that explains why
3. the app that helps finish the form

Best positioning stack:
1. Gmail finds hidden settlements
2. HIBP creates a magical trust moment
3. Claim runner turns discovery into action

That is stronger than:
1. generic browse
2. generic notifications
3. vague `you may be owed money`

## 7. What Claimly Can Win On

## 7.1 Best Available Proof Story

Catch has a strong public proof story with transaction history.
Claimly can build an equally strong or stronger one with:
1. Gmail
2. HIBP
3. claim notices
4. receipts
5. payout tracking

That is a real moat if surfaced clearly.

## 7.2 The Magical Moment

The strongest near-term opportunity is:
1. user gives email
2. Claimly finds recognizable brands or incidents
3. Claimly inserts one extra magical page only when mapped claims exist
4. user feels seen
5. mapped claims appear in `Your claims`

This is much more powerful than:
1. showing a list of public claims
2. showing broad payout promises

## 7.3 Better Claim Completion

Most products appear to stop at discovery or directory behavior.
Claimly has the architecture to help with:
1. prefill
2. saved credentials
3. runner reliability
4. tracked status

If that is polished, it becomes a major differentiator.

## 8. What Claimly Should Not Copy

Do not copy from competitors:
1. inflated payout language without evidence
2. generic `money you're owed` copy everywhere
3. subscription-first energy
4. fake certainty
5. cluttered social-proof spam tone

Those may lift clicks but they also create category distrust.

## 9. What Claimly Should Copy

Worth copying:
1. simple consumer promise
2. fast understanding of product value
3. clear step-by-step flow
4. obvious next action
5. recognizable brands early

Do this in Claimly's style:
1. shorter
2. clearer
3. more evidence-based

## 10. Key Risks

## 10.1 Catalog Coverage Risk
If Claimly finds signals but lacks linked claim records, the product can feel underpowered.

Fix:
1. use CourtListener and other back-office sources for coverage expansion
2. strengthen claim alias operations

## 10.2 Trust Risk
If Claimly sounds more certain than it is, it will be grouped with scammy or low-trust competitors.

Fix:
1. tighten copy
2. show real reasons
3. avoid unsupported money numbers

## 10.3 UX Friction Risk
If Gmail or profile asks feel unrelated, users will bounce.

Fix:
1. always anchor asks to concrete value
2. fewer words
3. clearer main use case

## 11. Recommended Next Moves

## 11.1 Product
1. fix unsupported payout displays
2. rewrite Gmail CTA around hidden settlements
3. clarify `Secrets`
4. remove placeholder quiz UI
5. reduce bottom helper size

## 11.2 Discovery
1. land the HIBP inserted page
2. only show it when mapped claims exist
3. do not put `Open form now` on landing
4. send users into `Your claims`
5. make it feel magical, not technical

## 11.3 Coverage
1. use CourtListener for active back-office research
2. expand aliases and claim catalog from unmapped HIBP hits
3. preserve official claim URLs as truth
4. make HIBP and CourtListener work together so useful hits turn into catalog coverage

## 12. Bottom Line

This market is crowded with broad promise and weak trust.

Claimly should not compete as the loudest claim app.
Claimly should compete as the most believable one.

That means:
1. personalized evidence
2. real mapping
3. real form help
4. much better trust calibration than the category norm

If Claimly gets the HIBP moment, Gmail discovery, and claim runner polished together, it can feel more magical than the current market while also feeling more legitimate.

## 13. Source Notes

Current public sources reviewed on March 12, 2026:
1. CourtListener API docs: https://www.courtlistener.com/help/api/rest/
2. Catch site: https://www.choosecatch.com/
3. Catch App Store page: https://apps.apple.com/us/app/catch-class-action-finder/id6752961879
4. Claimed site: https://www.claimedmoney.app/
5. Payout site: https://www.trypayout.app/
6. Compensate site: https://www.compensateapp.com/
7. Collect site: https://trycollect.app/
8. ClassAction.org: https://www.classaction.org/
9. ClassAction.org newsletter: https://www.classaction.org/newsletter
10. Top Class Actions alerts: https://topclassactions.com/faqs/follow-cases-top-class-actions/
11. AARP scam guidance: https://www.aarp.org/money/scams-fraud/class-action-settlement-notice/
12. OpenClassActions scam/domain guidance: https://openclassactions.org/how-to-verify-a-settlement-website-domain-name/
13. Reddit category sentiment samples:
   - https://www.reddit.com/r/classactions/comments/1nz3r51/claim_app_hoax/
   - https://www.reddit.com/r/ClassActionSettlement/comments/1rraykj/paid_60_for_claimmoneycom_and_got_zero_dollars/
   - https://www.reddit.com/r/ClassActionSettlement/comments/1rcwiz7/settlemate_app_gone_and_scam/
