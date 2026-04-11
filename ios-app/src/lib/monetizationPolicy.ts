/**
 * Locked product policy for Oyster revenue (outcome-based fee).
 * Full rationale: docs/MONETIZATION_OUTCOME_BASED_FEE_V1.md
 */

export const MONETIZATION_POLICY_VERSION = "1.0.0" as const;

/** Default success fee as a percent of confirmed payout (basis: user-reported or detected amount). */
export const OUTCOME_FEE_DEFAULT_PERCENT = 10;

/**
 * Rollout phase for engineering (UI and detection ship in order).
 * Update when a phase goes live in production.
 */
export type MonetizationRolloutPhase =
  | "donation_primary"
  | "manual_payout_confirm"
  | "gmail_payout_detect"
  | "android_notification_hint";

/** Manual payout confirmation + outcome fee UI live in app; donation remains elsewhere until Gmail lane matures. */
export const MONETIZATION_ROLLOUT_PHASE: MonetizationRolloutPhase = "manual_payout_confirm";

/**
 * UX framing: expected fee with explicit adjust/skip — not "optional tip?" and not forced.
 * Use these (or close paraphrases) on the post-payout fee surface.
 */
export const OUTCOME_FEE_COPY = {
  /** Shown after we know (or user confirms) a payout amount. */
  headlineReceivedTemplate: (amountLabel: string, settlementLabel: string) =>
    `You received ${amountLabel} from ${settlementLabel}.`,

  feeLineTemplate: (percent: number, feeLabel: string) =>
    `Oyster fee (${percent}%): ${feeLabel}`,

  /** Fee card on My Claims–style summary (label + percent + amount; no “=”). */
  feeCardLabel: "Oyster fee",

  /** Core framing — default pay, user keeps control. */
  framingBody:
    "Here’s the fee — you can adjust the amount or skip. Pay only if you’re satisfied with how Oyster helped.",

  ctaPay: "Pay",
  ctaPayNow: "Pay now",
  ctaAdjust: "Adjust amount",
  ctaSkip: "Skip",

  /** Active claim card — one step before the amount screen. */
  manualPayoutClaimQuestion: "Did you receive your payout for this claim?",
  manualPayoutYesNoYes: "Yes",
  manualPayoutYesNoNo: "No",
} as const;

/** Product rules — do not ship flows that violate these without policy update. */
export const MONETIZATION_GUARDRAILS = {
  neverCollectCardBeforeOutcomeSignal: true,
  neverAutoChargeWithoutExplicitFeeConsent: true,
  filingMustRemainFree: true,
  feeScreenMustShowPercentAndBasis: true,
  userMustHaveAdjustOrSkipOnOutcomeFee: true,
} as const;

export function formatOutcomeFeeCents(payoutCents: number, percent: number = OUTCOME_FEE_DEFAULT_PERCENT): number {
  if (!Number.isFinite(payoutCents) || payoutCents <= 0) return 0;
  if (!Number.isFinite(percent) || percent <= 0) return 0;
  return Math.round((payoutCents * percent) / 100);
}
