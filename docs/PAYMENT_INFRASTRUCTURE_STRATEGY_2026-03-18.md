# Oyster Monetization, Trust, And Payment Strategy

Date: 2026-03-18  
Status: Strategy memo  
Purpose: determine the best Oyster business model, not only the best payment rail

## Executive Recommendation

Oyster should not treat payment infrastructure as the first decision.

The first decision is Oyster's trust contract with the user:

1. what value the user gets before connecting sensitive data
2. what Oyster is allowed to automate
3. what evidence is strong enough to justify charging a fee
4. how Oyster stays aligned with users while still collecting reliably

The best near-term Oyster model is likely a hybrid:

1. free or low-friction discovery and filing assistance without Gmail
2. Gmail as an optional but strongly encouraged automation layer
3. contingent-fee upside preserved, but not as the only way the business works
4. payment setup only after the user has felt real value
5. multi-signal payout detection, not Gmail-only
6. notice-based, confidence-based charging rather than blind auto-debiting

The best long-term Oyster model is likely direct payout-netting or disbursement-partner integration, where Oyster's fee is collected at or before payout routing and the business depends less on post-hoc detection and recovery.

## The Core Question

The question is not:

1. card or ACH
2. Gmail or not
3. Stripe or not

The real question is:

1. what should Oyster sell
2. when should Oyster ask for trust
3. how should Oyster earn the right to automate collection

That means the business-model layer comes first, and the payment stack sits under it.

## Oyster Today

Based on the existing product docs, Oyster currently leans toward:

1. a consumer claim-filing assistant
2. no upfront fee
3. a 20% downstream fee after payout detection or confirmation
4. Gmail as the current strongest source of payout and update evidence

That can work, but it creates three strategic risks:

1. if Gmail is too central, users who do not want to connect email may never reach the product's best value
2. if contingent fee is the only monetization path, collection quality becomes existential
3. if payout detection is weak, charging becomes a trust and support problem

## What The Research Says

### 1. Stripe's preferred architecture for save-now, charge-later is SetupIntents

Stripe's official docs position [save and reuse](https://docs.stripe.com/payments/save-and-reuse?platform=react-native) and [set up future payments](https://docs.stripe.com/payments/mobile/set-up-future-payments?locale=en-GB) as the correct pattern for collecting a payment method now and charging later off-session.

This is important because it means:

1. Oyster should anchor on SetupIntents rather than using small auth-and-cancel flows as the primary architecture
2. off-session charging can be legitimate when consent is explicit and recorded
3. payment-rail flexibility should come from Stripe's supported future-use setup flow

### 2. ACH is cheaper, but it is not automatically safer for Oyster

Stripe's [ACH Direct Debit docs](https://docs.stripe.com/payments/ach-debit) make clear:

1. ACH requires verification and mandates
2. ACH is delayed-notification and can take up to 4 business days
3. disputes can be final and unappealable through the ACH network
4. mandates can become invalid after disputes or certain failures

So ACH helps margin, but it does not obviously improve Oyster's trust posture.

### 3. Instant bank payments are materially stronger than ACH for user-present flows

Stripe's [Instant Bank Payments via Link docs](https://docs.stripe.com/payments/link/instant-bank-payments.md) indicate:

1. instant confirmation
2. settlement on roughly card-like timelines
3. Stripe guarantee for authorized payments except customer-initiated disputes

This makes instant bank payment a stronger option than ACH when the user is present and ready to act, but it does not eliminate the need for strong detection and consent.

### 4. Consumer authorization and revocation are non-negotiable

Stripe's future-use docs and the CFPB's guidance on recurring auto debits both emphasize:

1. affirmative authorization
2. clear disclosure of how amount and timing are determined
3. record retention
4. ability to revoke

Relevant sources:

1. [Stripe save and reuse compliance](https://docs.stripe.com/payments/save-and-reuse?platform=react-native)
2. [CFPB bulletin on auto debits](https://www.consumerfinance.gov/about-us/newsroom/cfpb-alerts-companies-about-obtaining-consumer-authorization-for-recurring-auto-debits/)

This means Oyster cannot rely on vague implied consent if it wants to charge later with confidence.

### 5. Forced account connections create conversion friction

Research from Plaid and open-banking onboarding guidance consistently shows:

1. connection steps create real drop-off
2. trust messaging matters heavily
3. users are more likely to connect accounts when the benefit is immediate and clearly explained

This suggests Gmail should not be Oyster's first hard gate unless the product absolutely requires it in that moment.

### 6. Digital disbursement is becoming normal in class action payouts

Industry research around digital class-action payouts suggests:

1. users strongly prefer digital over checks when given the option
2. digital payout methods improve satisfaction and speed
3. payout/disbursement vendors exist, but integration is a partnership problem, not a simple API assumption

This matters because the best long-term Oyster model may not be better after-the-fact charging. It may be fee capture at payout routing.

### 7. There are legal and trust risks around adjacent claims-service models

External research also suggests caution around:

1. misleading users about whether representation is required
2. drifting too close to legal-fee sharing or legal-service positioning without proper structure
3. charging in ways that users perceive as surprising or unearned

This does not mean Oyster cannot operate a contingent-fee or success-fee model. It means Oyster should be extremely clear that it is a filing and automation product, not hidden legal representation.

## The Strategic Option Set

Oyster should evaluate four business-model families.

### Option A: pure contingent-fee product

Definition:

1. no upfront payment
2. Oyster earns only when the user gets paid
3. fee collection depends on payout detection and downstream charging

Strengths:

1. strongest marketing simplicity
2. easiest initial user story
3. aligns with "we only win when you win"

Weaknesses:

1. makes payout detection existential
2. makes collection reliability existential
3. increases incentive to over-automate trust-sensitive behavior
4. concentrates risk into support, disputes, and missed collections

Verdict:

Strong user story, but too brittle as Oyster's only monetization path.

### Option B: hybrid freemium plus contingent fee

Definition:

1. free discovery and basic filing access
2. advanced automation, tracking, and/or concierge unlocked by stronger data sharing
3. contingent fee preserved where Oyster creates the most value

Strengths:

1. lowers trust barrier
2. gives users value before a major ask
3. reduces dependence on one monetization mechanism
4. makes Gmail and payout automation feel earned rather than forced

Weaknesses:

1. more product complexity
2. harder pricing and messaging design
3. requires sharp packaging so users understand what is free versus automated

Verdict:

Best near-term Oyster direction.

### Option C: subscription or membership

Definition:

1. pay monthly or annually for claim discovery, alerts, and filing assistance
2. optional lower success fee or no success fee

Strengths:

1. more predictable revenue
2. less dependence on payout collection
3. can reduce post-payout trust tension

Weaknesses:

1. worse top-of-funnel conversion
2. harder to sell before users feel cash value
3. can feel misaligned with class-action claim economics for casual users

Verdict:

Possible later, but likely weaker than hybrid success-fee positioning for Oyster's current stage.

### Option D: B2B, B2B2C, or payout-partner model

Definition:

1. Oyster gets paid by a partner, administrator, platform, employer, bank, or payout intermediary
2. or Oyster collects through direct payout-netting at disbursement time

Strengths:

1. highest collection certainty if structured well
2. best long-term margin profile
3. least dependence on blind post-hoc detection

Weaknesses:

1. long sales cycle
2. high dependency on partnerships
3. much slower to implement than direct consumer product monetization

Verdict:

Best long-term frontier, not best immediate operating model.

## Option Matrix

| Model | User trust | Conversion | Collection reliability | Complexity | Margin potential | Near-term fit |
|---|---|---:|---:|---:|---:|---:|
| Pure contingent fee | High initially, lower later if detection is weak | High | Medium to low | Medium | High if collection works | Medium |
| Hybrid free plus success fee | High | High | Medium to high | Medium to high | High | Best |
| Subscription or membership | Medium | Low to medium | High | Medium | Medium | Low to medium |
| B2B or payout-partner | High for consumer | Medium | Very high | High | Very high | Low now, high later |

## Gmail's Proper Role In Oyster

### Gmail should not be Oyster's only path to value

If Oyster forces Gmail too early, it risks:

1. reduced conversion
2. increased suspicion
3. a product story that sounds more invasive than helpful

The research on account-linking friction suggests people connect sensitive accounts when:

1. the value is immediate
2. the reason is obvious
3. the user still feels in control

So Gmail should be treated as:

1. an automation layer
2. a personalization layer
3. a payout-tracking layer
4. not the sole foundation of Oyster's product

### Best Gmail strategy: tiered, not binary

Recommended packaging:

1. No Gmail:
   - browse claims
   - basic claim discovery
   - manual filing help
   - manual payout self-report
2. Gmail connected:
   - tailored claim discovery
   - settlement email tracking
   - payout detection
   - update feed
   - stronger fee automation
3. Optional later advanced mode:
   - auto-triage
   - smarter tracking
   - more proactive reminders

### What not to do

Do not make Gmail a hard requirement for the second claim just because Oyster wants better enforcement.

That is a monetization-first rule disguised as personalization.

If Oyster gates too much value behind Gmail, users may correctly feel the product is collecting sensitive access primarily for Oyster's benefit.

### What to do instead

Use Gmail as a trust-earned unlock.

Position it like this:

1. connect Gmail to discover claims tied to brands you've actually used
2. connect Gmail to track settlement updates automatically
3. connect Gmail to help Oyster know when you got paid so you do not have to do manual fee handling

This is a much stronger exchange than "connect Gmail or you cannot keep using the app."

## Oyster's Trust Contract

The strongest Oyster trust contract is:

1. we help you find and file claims with minimal upfront friction
2. we ask for more access only when it creates clear extra value for you
3. we do not auto-charge from a weak guess
4. we tell you before charging
5. we make revocation and help easy

That trust contract is the real moat.

## Recommended Monetization Structure

### Near-term model

Oyster should likely run a hybrid model:

1. free claim discovery and free first-file experience
2. optional Gmail for tailored discovery and tracking
3. contingent fee on successful outcomes where Oyster materially helps with automation, tracking, and collection
4. optional future premium or concierge layer only after the core engine proves value

### Why hybrid is better than pure contingent fee

It:

1. keeps the marketing strength of "we only charge if you get paid"
2. reduces dependence on Gmail being universal
3. lowers the pressure to overcharge on weak evidence
4. gives Oyster more room to experiment with packaging

### Possible packaging

1. Free:
   - browse
   - queue
   - guided filing
2. Connected mode:
   - tailored claims
   - payout tracking
   - automated updates
3. Premium later:
   - concierge claim handling
   - higher-priority support
   - bulk claim management

## Detection Strategy

### Oyster should not use one signal only

The strongest design is a multi-signal payout engine.

Signals Oyster can use:

1. Gmail payout and claim-status emails
2. Android notification listener signals
3. user self-confirmation
4. optional bank-linked evidence with explicit permission
5. future disbursement-partner or admin-side confirmation

### Confidence scoring is the right abstraction

Do not treat every signal as equivalent.

Use three levels:

`High confidence`

1. trusted source
2. exact amount or exact payout wording
3. strong claim linkage

`Medium confidence`

1. likely payout or likely claim status change
2. missing amount or partially ambiguous linkage

`Low confidence`

1. vague language
2. no trusted source
3. inconsistent evidence

### Charge policy should depend on confidence

High confidence:

1. send notice
2. charge off-session if mandate permits
3. provide immediate receipt and review path

Medium confidence:

1. ask user to confirm
2. prefer user-present payment or explicit in-app approval

Low confidence:

1. never auto-charge
2. keep it as a review or reminder signal only

## Collection Rails

### Recommended primary rail: saved card

Why:

1. easiest user mental model
2. widest compatibility
3. strongest near-term fit for Oyster's UX
4. natural support for off-session charging after explicit setup

### Recommended secondary rail: bank-based method

Why:

1. lower cost
2. useful for larger fees
3. can improve margin over time

But:

1. ACH is slower and harder in dispute scenarios
2. bank debit is more sensitive from a trust standpoint
3. stronger mandates and revocation UX are required

### Best near-term payment architecture

Use:

1. Stripe SetupIntent-based future payment setup
2. automatic payment methods where possible
3. card as the default primary path
4. bank-based methods as an optional secondary path

Do not force ACH as the default just because it is cheaper.

## Outside-The-Box Options

### 1. Direct payout-netting

This is Oyster's strongest long-term model.

If Oyster can partner with disbursement or settlement-payment providers, the fee could be collected:

1. at payout selection
2. at payout routing
3. before funds land with the user

This would reduce:

1. missed collections
2. disputes over whether the user got paid
3. the need for weak post-hoc evidence

But:

1. this is a partnership and operations problem
2. I did not find evidence of a standard open API Oyster can rely on immediately

### 2. Optional bank-data-assisted verification

Stripe [Financial Connections](https://docs.stripe.com/financial-connections/use-cases?locale=en-GB) can support:

1. ACH setup
2. optional balances data
3. optional transaction evidence

That could make payout verification stronger.

But:

1. it is a much heavier privacy ask
2. it should remain optional
3. it should be used to strengthen confidence, not to become Oyster's first hard gate

### 3. Hybrid user-choice charging

Give the user a choice:

1. "Charge me automatically when you are highly confident"
2. "Ask me to confirm before charging"

This likely improves trust without destroying collection quality.

## What Oyster Should Avoid

### 1. Gmail-only value

If Gmail becomes the only path to meaningful value, Oyster becomes too dependent on one sensitive permission.

### 2. Charging purely from Gmail

Email evidence alone is not strong enough for Oyster's long-term trust contract.

### 3. Forcing sensitive connections too early

If Oyster asks for Gmail or bank access before users clearly feel value, drop-off and suspicion rise.

### 4. Pure manual pay-later

If Oyster never stores a payment method, too many users will simply not pay later.

### 5. Over-positioning as legal representation

Oyster should stay clear that it is a claim-filing and automation product, not hidden counsel or a legal-fee-sharing shell.

## Recommended Oyster Model

### Best near-term Oyster design

Build toward this:

1. free and useful without Gmail
2. significantly better with Gmail
3. contingent fee preserved, but only one part of the monetization stack
4. payment setup after value has been felt
5. multi-signal payout detection
6. confidence-based charging with notice

### Best long-term Oyster design

Aim toward this:

1. payout or disbursement partnerships
2. direct or embedded payout-netting
3. less dependence on downstream recovery
4. Oyster as the trusted operating layer between claim discovery, filing, and payout completion

## Phased Operating Model

### Now

1. keep the success-fee story
2. stop treating Gmail as the only foundation
3. build a tiered value exchange around Gmail
4. use SetupIntents and proper consent for future charges
5. implement multi-signal payout evidence

### Next

1. offer users explicit charging preference choices
2. add non-Gmail evidence paths
3. strengthen notice, revocation, and audit logging
4. test optional bank-based payment methods for larger fee amounts

### Later

1. pursue payout and disbursement partners
2. explore B2B or B2B2C channels
3. reduce Oyster's dependence on post-hoc detection entirely

## Bottom-Line Recommendation

If Oyster is optimized only for "how do we charge 20% after payout," it will overfit to Gmail, overfit to collection pressure, and eventually damage trust.

If Oyster is optimized for the right trust contract, then the best model is:

1. hybrid, not purely contingent-only
2. Gmail as an accelerant, not the sole foundation
3. SetupIntent-based multi-rail payment setup
4. multi-signal payout detection
5. confidence-based charging with notice
6. long-term migration toward payout-netting partnerships

That is the strongest path for both Oyster and the user.

## Sources

### Official and regulatory sources

1. [Stripe: Save a customer's payment method without making a payment](https://docs.stripe.com/payments/save-and-reuse?platform=react-native)
2. [Stripe: Set up future payments](https://docs.stripe.com/payments/mobile/set-up-future-payments?locale=en-GB)
3. [Stripe: ACH Direct Debit](https://docs.stripe.com/payments/ach-debit)
4. [Stripe: Instant Bank Payments via Link](https://docs.stripe.com/payments/link/instant-bank-payments.md)
5. [Stripe: Financial Connections use cases](https://docs.stripe.com/financial-connections/use-cases?locale=en-GB)
6. [CFPB: Authorization for recurring auto debits](https://www.consumerfinance.gov/about-us/newsroom/cfpb-alerts-companies-about-obtaining-consumer-authorization-for-recurring-auto-debits/)

### Supporting market and industry research

1. [Plaid: Optimizing account-link conversion](https://plaid.com/docs/link/best-practices/)
2. [Plaid: Improve Link conversion](https://plaid.com/blog/4-ways-to-improve-link-conversion)
3. [TrueLayer: High-converting open banking signup](https://truelayer.com/blog/open-banking/5-steps-to-a-high-converting-signup/)
4. [Western Alliance / Digital Disbursements research summary](https://www.westernalliancebancorporation.com/news/extraordinary-success-rates-for-digital-payments)
5. [Business Wire: Digital class action payouts improve trust and satisfaction](https://www.businesswire.com/news/home/20240130703786/en/Its-Settled-Digital-Class-Action-Payouts-Improve-Recipient-Trust-Satisfaction)

### Risk and caution references

1. [New York State Bar Association ethics opinion 1271](https://nysba.org/ethics-opinion-1271-sharing-of-legal-fees-with-non-lawyer-impermissible-referral-fees-non-refundable-retainer/)
2. [Class action disbursement and payout vendor example: Epiq payments](https://www.epiqglobal.com/en-us/services/class-action-mass-tort/payments)
