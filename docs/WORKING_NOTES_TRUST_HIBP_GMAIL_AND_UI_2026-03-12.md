# Working Notes: Trust, HIBP, Gmail, And UI
Date: March 12, 2026
Status: Working implementation note

## 1. Goal

Make discovery feel real.
Keep text short.
Cut confusion.

Current priorities:
1. Fix misleading money display when user skipped brands.
2. Reframe Gmail around hidden-settlement discovery.
3. Clarify empty `Secrets` state.
4. Add HIBP into the landing flow as a trust boost.
5. Remove weak placeholder UI.
6. Reduce the bottom helper if kept.
7. Use CourtListener for coverage expansion behind the scenes.

## 2. Product Direction

## 2.1 Money Summary Bug
Do not show payout estimates when the user skipped brands and there is no real personalized basis.

Rule:
1. No basis, no money.

Fallback direction:
1. `Find out what you're owed!`
2. `The average american adult is owed $50`

## 2.2 HIBP Role
HIBP is for trust and discovery.

Flow:
1. User enters email on landing page.
2. User confirms the check in-flow.
3. Claimly runs HIBP.
4. If mapped claims are found, insert one extra page.
5. If mapped claims are not found, flow stays unchanged.
6. Mapped claims go into `Your claims`.

HIBP is not a separate product flow.
It is an extra page only when it earns its place.

## 2.2.1 HIBP Consent And Copy
Do not rely on privacy policy alone.

Low-friction pattern:
1. Short inline disclosure.
2. Button press is the action.
3. No extra checkbox by default.

Draft copy:
1. `Enter your email, find your claims.`
2. Attribution on the inserted page only: `Powered by Have I Been Pwned`

Privacy/data use line:
1. `We use this email only to run the breach check and show matching claims.`

## 2.3 HIBP Inserted Page
Only show this page when mapped claims exist.

Purpose:
1. Feel magical.
2. Show real brands or websites tied to the user.
3. Move those claims into `Your claims`.

What it should feel like:
1. `I only gave my email and it found things I actually used.`

What to show:
1. Recognizable brands or websites.
2. Real mapped claims.
3. Very small supporting labels only when useful.
4. Bottom CTA: `Go file your claims`

What not to do:
1. No no-result page.
2. No breach-report feel.
3. No long explanation.
4. No `Open form now` on landing.
5. No fake certainty.

Design direction:
1. Minimal words.
2. Strong visual recognition.
3. Discovery, not compliance.

## 2.3.1 HIBP To Claim Mapping
HIBP alone is not enough.

Role:
1. HIBP gives breach names, domains, and exposure classes.
2. Claimly maps those against known aliases.
3. Only mapped results go into `Your claims`.
4. The inserted page should show mapped opportunities, not raw breach output.

Mapping logic:
1. Match HIBP breach name to `hibp_name`, `brand`, or `domain` aliases.
2. Confirm the linked settlement is active or trackable.
3. If there is a linked claim, show it.
4. If there is no strong linked claim, do not insert the page.

Short rule:
1. HIBP hit alone is not enough.
2. HIBP hit plus mapped claim creates the extra page.

## 2.3.2 HIBP And Finding Claim Forms
HIBP does not find claim forms by itself.

Claimly's job:
1. Use HIBP to identify possible incidents tied to the user.
2. Use Claimly catalog and alias mapping to find the settlement.
3. Use verified official claim URLs from the catalog.

Landing behavior:
1. Inserted HIBP page does not open forms.
2. CTA goes to `Your claims`.
3. User files from the normal claims flow.

## 2.3.3 CourtListener
CourtListener is now available as a back-office research source.

Role:
1. Help close catalog gaps from HIBP hits.
2. Help find litigation and settlement paths for unmapped incidents.
3. Improve coverage so HIBP does not go to waste.

Do not use it as:
1. direct user-facing output
2. replacement for official claim URLs

## 2.4 `Secrets`
The problem is the empty state, not the concept.

Needed:
1. One short line when empty.

Direction:
1. `Saved from claim forms when needed. Stored only on this device.`

## 2.5 Learning From Claim Forms
Claimly should learn reusable details from claim forms.

Priority:
1. Profile-style details.
2. Claim ID and PIN when labels are clear.

Constraint:
1. High confidence only.
2. No silent learning from ambiguous sensitive fields.

## 2.6 Gmail Positioning
Current phrase `Connect Gmail for notice checks` is weak.

Main use case:
1. Find hidden settlements.

Preferred direction:
1. `Connect Gmail to find hidden settlements`

## 2.7 Gmail Data Use Copy
Keep it short and true.

Should say:
1. Read-only.
2. Claimly scans for settlement notices, payment emails, dates, claim IDs, and purchase evidence.
3. Claimly uses that to map possible claims.
4. Claimly does not send, edit, or delete email.

## 2.8 Gmail Controls On Profile
Gmail controls should exist on Profile too.

Needed:
1. Show Gmail section whether connected or not.
2. Allow connect.
3. Allow disconnect/delete OAuth token.

## 2.9 Quiz Placeholder UI
`Quiz tools (soon)` should likely be removed for now.

## 2.10 Bottom Helper / Tip Box
The current helper can feel too big.

Direction:
1. Reduce it or remove it.
2. If kept, make it quiet.
3. Prefer very small comments at the bottom of claim forms.

## 3. Implementation Areas

## 3.1 Claims Screen
Needed:
1. Fix payout summary logic when user skipped all brands.
2. Replace unsupported money display with neutral text.

## 3.2 Landing Page
Needed:
1. Add email step for HIBP.
2. Add in-flow consent.
3. Keep base flow unchanged unless mapped claims exist.
4. Insert one extra magical page only when mapped claims exist.
5. Send user to `Your claims` from that page.

## 3.3 Profile
Needed:
1. Add short empty-state explanation for `Secrets`.
2. Add Gmail connect/disconnect controls.

## 3.4 Gmail Modal / Hub Copy
Needed:
1. Rewrite Gmail CTA around hidden settlements.
2. Rewrite data-use modal to be short and true.

## 3.5 Form Runner Helper
Needed:
1. Review bottom helper.
2. Shrink or simplify.
3. Possibly replace with very small footer-style hints.

## 3.6 Coverage
Needed:
1. Use CourtListener for back-office research.
2. Expand aliases and catalog from unmapped HIBP hits.
3. Keep official claim URLs as truth.

## 4. Copy Principles

Always:
1. Shortest wording possible.
2. Clear value first.
3. No vague product language.
4. No long explanation unless needed.

Preferred style:
1. `Connect Gmail to find hidden settlements`
2. `Saved from claim forms when needed`
3. `Stored only on this device`
4. Minimal words on HIBP page
5. Recognition over explanation

## 5. Guardrails

1. Do not show personalized money without basis.
2. Do not show HIBP page unless mapped claims exist.
3. Do not create a no-result HIBP page.
4. Do not put `Open form now` on landing.
5. Do not imply Gmail is only for notifications if main value is discovery.
6. Do not make Profile look like it is asking for secrets upfront.
7. Do not keep placeholder features visible if they add confusion.

## 6. Current Working Order

Recommended order:
1. Fix claims money-summary bug.
2. Rewrite Gmail CTA and data-use copy.
3. Add Gmail controls on Profile.
4. Add `Secrets` empty-state clarification.
5. Remove `Quiz tools (soon)`.
6. Reduce or replace bottom helper.
7. Build landing-page HIBP flow and inserted magical page.
8. Use CourtListener to backfill catalog gaps from HIBP hits.
