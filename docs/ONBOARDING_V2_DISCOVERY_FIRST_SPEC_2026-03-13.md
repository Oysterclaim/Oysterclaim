# Onboarding V2 Discovery-First Spec
Date: March 13, 2026
Status: Draft

## 1. Goal

Make onboarding feel:
1. real
2. useful
3. trustworthy
4. low-friction

Claimly should win onboarding by showing believable discovery fast.

## 2. Core Principle

Show value first.
Ask for work second.

Do not lead with:
1. long explanation
2. giant market stats
3. fake money estimates
4. too many setup steps

## 3. What The User Should Understand Fast

Within the first screen or two, the user should understand:
1. Claimly finds claims tied to brands or services they actually used.
2. Claimly helps fill forms and track payouts.
3. Claimly is not asking for trust without showing value.
4. The next action is simple.

## 4. Product Direction

The best onboarding for Claimly is discovery-first, not marketing-first.

The flow should optimize for:
1. trust
2. relevance
3. momentum

Not for:
1. hype
2. high-friction input first
3. speculative payout framing
4. generic value bullets across many screens

## 5. Recommended Onboarding Flow

## 5.1 Screen 1: Intro

Purpose:
1. Explain Claimly in one glance.
2. Make the user want to continue.

Copy:
1. Wordmark: `claimly`
2. Headline: `Find claims tied to brands you've used.`
3. Support line: `Claimly spots settlements, helps fill forms, and tracks payouts.`
4. CTA: `Get started`
5. Small trust line: `Only pay if you get paid.`

Rules:
1. No stats.
2. No bullet list.
3. No giant explanation block.
4. Let design carry most of the emotion.

Visual direction:
1. Discovery feel, not law-office feel.
2. One strong visual or collage.
3. Recognizable brands or claim-related artifacts.
4. Minimal text.

## 5.2 Screen 2: No-Paywall Trust Page

Purpose:
1. Remove the hidden-catch feeling before asking for personal input.
2. Make the next step feel fair.

Copy:
1. Title: `No paywall up front`
2. Support line: `Claimly only gets paid if you get paid.`
3. CTA: `Continue`

Why this belongs here:
1. It reduces suspicion before the app asks for email or profile data.
2. It makes the next input step feel more reasonable.
3. It supports trust without turning onboarding into legal copy.

## 5.3 Screen 3: Profile + Email

Purpose:
1. Collect autofill basics and discovery input in one step.
2. Avoid making email feel like a standalone gate.

Copy:
1. Title: `Fill once. Use across claims.`
2. Support line: `We'll use this to prefill forms and check for relevant matches.`
3. CTA: `Continue`

Fields:
1. First name
2. Last name
3. Email
4. Phone optional

Why combine them:
1. Email feels less like friction when it sits inside a broader profile step.
2. This keeps the flow compact.
3. The user only does one real input step before discovery proof.

Required next step:
1. After this page, run the HIBP-backed discovery step before deciding whether to show mapped results or fall back to the brand picker.
2. This should feel like an inserted discovery step, not a raw breach-results page.

## 5.4 Screen 4: HIBP Discovery Step

Purpose:
1. Turn the profile + email step into a real discovery proof moment.
2. Use HIBP as a trust and matching signal, not as a breach-report product.

Behavior:
1. Run only after the user completes profile + email.
2. If mapped claims exist, continue into the results moment.
3. If mapped claims do not exist, continue into the brand picker or pass through if enough other signal already exists.
4. Do not show a no-result dead-end page.
5. Do not show a raw list of HIBP incidents.

## 5.5 Screen 5: Results Moment

Purpose:
1. Prove the product.
2. Make Claimly feel real.

Show this only when mapped claims exist.

Copy:
1. Title: `We found claims tied to brands you know.`
2. Support line: `These are the strongest matches we found right now.`
3. CTA: `See your claims`

Card content:
1. Brand
2. Short claim title
3. One friction chip
4. Optional reason line like:
   - `Matched from breach data`
   - `Popular national claim`
   - `Available in your state`

Rules:
1. No breach-report tone.
2. No raw HIBP dump.
3. No fake certainty.
4. No “open form now” here.

## 5.6 Screen 5 Fallback: Brand Picker

Use this when:
1. mapped claims are not found
2. extra signal is needed
3. the app still needs a better relevance signal before entering the main product

Purpose:
1. Let the user guide discovery fast.
2. Keep momentum instead of showing a no-result dead end.

Copy:
1. Title: `Pick brands you've used`
2. Support line: `We'll use this to find claims worth checking.`
3. CTA: `Find my claims`

UX direction:
1. Searchable brand picker
2. Recognizable logos
3. Fast multi-select
4. Prefer one compact picker over many quiz pages

## 5.7 Screen 6: Enter App

Purpose:
1. Move directly into product usage.

Destination:
1. `Your claims`

Rules:
1. Do not end onboarding on a soft “you’re all set” screen.
2. Drop the user into live value.
3. Show why claims were surfaced where possible.

## 5.8 Gmail Upgrade

Purpose:
1. Position Gmail as a discovery power-up.
2. Avoid making it feel mandatory.
3. Support later discovery of settlements that appear to match the user.

Best placement:
1. After the user already sees claims in the app.

Copy:
1. `Connect Gmail to find hidden settlements`
2. `Read-only. We scan for settlement notices, claim IDs, payout emails, and purchase evidence.`
3. CTA: `Connect Gmail`
4. Secondary: `Not now`

Notification note:
1. Gmail connection should support later notifications when Claimly finds a settlement that appears to relate to the user.
2. Those notifications can come from Gmail evidence, HIBP evidence, onboarding/profile signals, newly announced settlements, and other inferred matches.
3. This is not only about payout tracking. It is also about surfacing newly relevant settlements and newly announced ones worth checking.

## 6. What To Remove From The Current Direction

Remove or reduce:
1. speculative missed-money estimate screens
2. big stat pages
3. extra reassurance screens that repeat the same message
4. long quiz-like onboarding if a searchable picker can do the job
5. generic done screens with no product momentum

## 7. Branching Rules

## 7.1 If Mapped Results Exist

Flow:
1. Intro
2. No-paywall trust page
3. Profile + email
4. HIBP discovery step
5. Results moment
6. Your claims

## 7.2 If No Mapped Results Exist

Flow:
1. Intro
2. No-paywall trust page
3. Profile + email
4. HIBP discovery step
5. Brand picker
6. Your claims / browse claims

## 8. Copy Principles

Always:
1. Minimal words
2. Clear value first
3. Recognition over explanation
4. No legalese
5. No scammy money language

Preferred examples:
1. `Find claims tied to brands you've used.`
2. `No paywall up front`
3. `We found claims tied to brands you know.`
4. `Fill once. Use across claims.`
5. `Connect Gmail to find hidden settlements`

## 9. Guardrails

1. Do not show fake personalized money.
2. Do not show a no-result HIBP page.
3. Do not force Gmail during onboarding.
4. Do not ask for more profile data than needed upfront.
5. Do not delay product value with too many persuasion screens.
6. Do not make onboarding feel like work before trust is earned.

## 10. Short Decision

Decision:
1. Claimly onboarding should be rebuilt around discovery-first value.
2. The first screen should carry almost all of the gist with minimal text and strong aesthetics.
3. The no-paywall trust page should return as page 2.
4. Email should be folded into the profile step instead of living as its own early screen.
5. Brand picker should remain as fallback signal collection, not the default main path.
4. Profile setup should happen after value is shown.
5. Gmail should be an optional in-app upgrade, not the centerpiece of onboarding.
