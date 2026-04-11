# Oyster monetization — outcome-based fee (locked v1)

**Status:** Product policy (engineering + legal should implement together).  
**Code mirror:** `src/lib/monetizationPolicy.ts` (`MONETIZATION_POLICY_VERSION`).

## Principle

- **Filing is free.** We do not charge for access to forms or filing itself.
- **Revenue is tied to successful outcome:** money the user actually received from a settlement, then a **fee on that outcome**.
- **Card collection happens only after** we have a credible signal that value was delivered (detection or user confirmation), not at signup or pre-file.

## Why not card upfront

- User has not received value yet; money does not flow through Oyster at file time.
- Asking early reads as sketchy and **hurts conversion and trust**.

## Payout signal (pick one or combine)

| Priority | Mechanism | Role |
|----------|-----------|------|
| A (best) | **Gmail (read-only)** | Parse approval / payment / “you will receive $X” → drive fee moment with amount. |
| B (ship first) | **Manual confirmation** | Prompt: “Did you receive a payout?” → Yes / Not yet → then fee UI. |
| C (additive) | **Android notification listener** | Weaker signal; can hint or queue for confirmation. |

## Fee moment (when to ask for payment)

**After** payout is detected or confirmed:

1. Show what we believe they received (or what they told us): e.g. “You received **$42** from [settlement].”
2. Show **expected** Oyster fee: e.g. “Oyster fee (**10%**): **$4.20**.”
3. Primary actions: **Pay now** (default path), **Adjust amount**, **Skip** (explicit opt-out).

### Framing (critical)

- **Do not** lead with: “Do you want to pay?”
- **Do** lead with: “Here’s the fee — you can **adjust** or **skip**.”
- Default = pay; user keeps control. **Skip** reduces pressure and supports long-term trust.

## Business model choice (locked)

- **Expected default fee with opt-out** — not “purely optional tip” for the % line, and not “forced with no exit.”
- User can skip or adjust; copy and UX must never feel coercive or hidden.

## Trust and legal guardrails

- **No auto-charge** without clear, specific consent on the fee screen.
- **Disclose %** and basis (of amount received) clearly.
- Do not hide fees or bury terms.
- Align copy with: **only if / after you get paid** (outcome-based).

## Phased rollout

1. **Now:** Keep **donation** as the safe path where it already exists (e.g. profile / support header).
2. **Shipped (app):** **My Claims** — manual “Did you receive a payout?” → amount → moves claim to **Paid**; **Outcome fee modal** (10% default, adjust chips, pay / skip) on **My Claims** and **Paid History**. Stripe only on that fee surface, not at file time.
3. **Then:** **Gmail** payout detection feeding the same fee UI.
4. **Then:** **Android** listener as a supplemental signal.
5. **Later:** Emphasize **% on outcome** as primary; donation can remain for edge cases or skip paths.

## Donation vs outcome fee

- **Donation:** acceptable bridge today; solves trust and early friction; not scalable alone.
- **Outcome %:** real revenue when payout detection + collection **after** value are in place.

---

*Changes to this model should bump `MONETIZATION_POLICY_VERSION` and be reviewed explicitly.*
