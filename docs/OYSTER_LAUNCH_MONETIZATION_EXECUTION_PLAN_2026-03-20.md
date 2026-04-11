# Oyster Launch Monetization Execution Plan

Date: 2026-03-20  
Status: Execution plan  
Purpose: define the exact Oyster launch monetization posture, post-launch tightening path, and product behavior we will execute

## Final Decision

Oyster is using a two-phase strategy, not a single forever model.

### Launch posture

Launch with a trust-first, low-friction model:

1. no card upfront
2. no mandatory payment gate at first claim
3. optional support or contribution after value
4. Gmail encouraged, not required for initial usefulness
5. HIBP and other enrichment can complete asynchronously after onboarding

### Long-term business model

The long-term destination remains the stronger monetization path previously chosen:

1. Oyster eventually moves beyond pure honor-system collection
2. payment capture becomes more structured after trust and proof are established
3. the product can later evolve toward mandatory fee collection, stronger future payment setup, or other higher-certainty monetization once conversion, trust, and product quality are proven

This is not a contradiction.

It is sequencing:

1. launch for trust and growth
2. prove value and retention
3. tighten monetization later

## The Core Principle

At launch, trust is the product.

In this category, the user is already asking:

1. is this real
2. is this safe
3. is this a scam
4. why do they need my email
5. why do they need my card

If Oyster asks for too much too early, it weakens the exact thing that makes the product sharable.

So the launch objective is not to maximize immediate fee capture.

The launch objective is:

1. maximize completed first sessions
2. maximize successful claim starts
3. maximize "this found something for me" moments
4. maximize trust, reviews, and word of mouth
5. avoid scam-like payment friction

## What We Are Actually Selling At Launch

Oyster at launch is selling:

1. claim discovery
2. filing acceleration
3. future-settlement tracking
4. a clean and private-feeling consumer experience

Oyster is not selling:

1. legal representation
2. aggressive payment enforcement on day one
3. a heavy fintech flow
4. a card-on-file requirement before value is felt

## Launch Product Contract

The launch user contract should be simple:

1. connect Gmail if you want better matching and tracking
2. get immediate claim results without waiting on every background system
3. file claims quickly
4. keep Oyster watching for more future settlements
5. support Oyster later if it helped you

This contract is strong because it matches user intuition.

It does not feel like:

1. hidden billing
2. surprise collection
3. permission grabbing
4. "give us sensitive access before we prove anything"

## Product Rules We Should Execute

### 1. Onboarding must not block on HIBP

HIBP should not be a visible gate during onboarding.

The rule:

1. if HIBP responds quickly, great
2. if HIBP is slow, keep moving
3. if HIBP is rate-limited, keep moving
4. if HIBP fails, keep moving

The user should still receive:

1. immediate claims from the normal discovery stack
2. a clear sense that Oyster is still checking for more
3. later additions in `Future settlements` or `Watched claims`

HIBP is an enrichment system, not the thing that decides whether onboarding succeeds.

### 2. Gmail should be encouraged, not used as the first hard wall

At launch, Gmail is valuable because it improves:

1. discovery
2. claim updates
3. payout signals
4. future-settlement tracking

But Gmail should be framed as:

1. "unlock better matching"
2. "keep watching for new settlements"
3. "help us detect updates and payouts"

Not as:

1. "connect this or the product is mostly useless"
2. a suspicious or coercive request before any value

### 3. Payment should happen after felt value

Do not ask for a card during the first trust-building moment.

The right launch payment moments are:

1. after a successful claim start
2. after multiple claims are found
3. after clear evidence of payout or successful recovery
4. on the paid claims screen or similar "value realized" surface

### 4. The app should keep discovering after onboarding

The user should never feel that discovery is frozen at the end of the onboarding flow.

The system should be able to say, implicitly or explicitly:

1. here are claims now
2. we are still checking for more
3. we found new items later

That is a stronger product story than pretending onboarding results are final.

## Recommended Launch Monetization Behavior

At launch, Oyster should use optional support, not hard collection.

That means:

1. no mandatory fee collection before the product has proof
2. no card-on-file requirement at first launch
3. no heavy-handed collection language
4. a lightweight support ask after value

### Launch payment copy direction

The ask should feel like support, not an invoice.

Prefer language like:

1. Support Oyster
2. Keep Oyster free for more people
3. Oyster helped you find money. Support the product if you want to.
4. Pay what feels fair

Avoid launch language like:

1. mandatory 10% fee
2. add your card now
3. we will charge you later
4. any copy that makes Oyster sound like a collections layer before it has earned trust

### Launch payment UI direction

The support flow should be:

1. optional
2. clean
3. low-pressure
4. visually rewarding
5. attached to a moment of success

Good surfaces:

1. successful claim completion
2. payout detected
3. paid claims screen
4. "we found value for you" states

## Why Launching This Way Is Correct

This launch posture wins because it protects the main thing Oyster needs first:

1. trust
2. activation
3. referrals
4. proof that the product actually helps

If Oyster launches with hard collection pressure too early, it risks:

1. lower conversion
2. lower Gmail connection rates
3. worse app-store reviews
4. more scam suspicion
5. weaker word of mouth

The honor-style launch is not the forever economic model.

It is the best trust-acquisition model for launch.

## What The Long-Term Plan Still Is

The long-term destination does not change.

Oyster should still plan to graduate into a stronger model later if the product proves real user value.

Possible later-state moves:

1. mandatory fee after the first successful claim or first payout-linked value event
2. saved payment method after value is felt
3. user choice between auto-charge and confirm-before-charge
4. stronger payout-linked collection architecture
5. eventual payout-netting or disbursement-partner collection if feasible

The key point is timing:

1. do not force this on day one
2. build toward it once trust is earned

## Graduation Criteria From Launch Honor To Stronger Monetization

Oyster should not stay in the soft launch mode forever by accident.

Move to the stronger model only once these are true:

1. users clearly understand what Oyster does
2. product reliability is high enough that the value feels real
3. Gmail-connected users show meaningful retention
4. claim completion and payout-tracking flows are trusted
5. user sentiment and reviews show low scam concern
6. support or contribution conversion proves that users see real value, even if it is not enough on its own

### Practical phase-change triggers

Good triggers for tightening monetization:

1. repeatable activation from new users
2. a meaningful volume of users reaching real claim-completion states
3. strong enough proof that Oyster can detect claim progress or payout with credibility
4. enough social proof that a later payment ask will not feel like an unknown startup asking for a card

## Discovery And Tracking Architecture We Should Operate

### Immediate layer

Show value immediately from:

1. current claim catalog
2. direct matching logic
3. non-HIBP discovery inputs
4. any instant signals already available

### Background layer

Continue scanning with:

1. HIBP
2. Gmail-based matching and monitoring
3. future-settlement tracking logic
4. later non-email enrichment sources if added

### User-facing effect

This should create a simple user experience:

1. immediate claims now
2. more claims later if discovered
3. future settlements watched automatically
4. notifications when new relevant opportunities appear

## HIBP Operating Rule

HIBP is useful, but it should not be treated as a launch-critical synchronous dependency.

The operating rule should be:

1. run it in the background
2. tolerate slowness
3. tolerate temporary failure
4. tolerate rate limits
5. backfill matched claims later

If HIBP is slow or rate-limited, the user experience should remain intact.

The failure should be Oyster's internal retry problem, not the user's onboarding problem.

## Messaging Strategy

### What Oyster should signal at launch

1. simple
2. private-feeling
3. useful fast
4. no card upfront
5. still working for you after onboarding

### Suggested launch positioning

1. find claims fast
2. file with less effort
3. keep watching for more
4. support Oyster later if it helps you

This is much stronger than leading with fee logic.

## Execution Sequence

### Phase 1: Launch

1. keep onboarding low friction
2. avoid blocking on HIBP
3. avoid hard payment asks
4. push Gmail as an enhancement, not a first wall
5. surface future-settlement value clearly
6. use optional support asks only after value moments

### Phase 2: Learn

1. measure onboarding completion
2. measure Gmail connection rate
3. measure claim-start rate
4. measure return rate
5. measure contribution rate
6. measure whether users trust Oyster enough to accept stronger asks later

### Phase 3: Tighten

1. introduce stronger monetization only after proof
2. test post-value payment setup
3. test clearer fee framing once trust is established
4. move toward the stronger long-term monetization model already selected

## Final Execution Verdict

The current best Oyster plan is:

1. launch honor-style and trust-first
2. do not block onboarding on HIBP or other slow enrichment systems
3. make Gmail valuable but not the first hard wall
4. ask for support only after value has been felt
5. keep the stronger post-launch monetization path as the intended destination

So the execution truth is:

1. launch soft
2. learn fast
3. tighten later

That is the best version of the strategy currently available.
