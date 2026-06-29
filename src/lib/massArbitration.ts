import type { ClaimCard } from "../types";
import { INDIVIDUAL_LAWSUITS_LOWER } from "./individualLawsuitsCopy";

/** Partner law-firm individual-lawsuit intake (not court class-action administrators). */
/** Browse tab only — mass arb / partner intake stays in Gmail + data breach check. */
export function shouldHideClaimFromBrowse(
  claim: Pick<ClaimCard, "claim_id" | "title" | "official_claim_url" | "official_info_url">,
): boolean {
  return isPartnerMassArbitrationClaim(claim);
}

export function isPartnerMassArbitrationClaim(
  claim: Pick<ClaimCard, "claim_id" | "title" | "official_claim_url" | "official_info_url">,
): boolean {
  const id = String(claim.claim_id || "").toLowerCase();
  if (id.includes("personal-action") || id.includes("personal_action")) return true;

  const title = String(claim.title || "");
  if (/personal action|mass arbitration|individual lawsuit/i.test(title)) return true;

  for (const raw of [claim.official_claim_url, claim.official_info_url]) {
    const url = String(raw || "").toLowerCase();
    if (!url) continue;
    if (url.includes("bryson.classaction.org")) return true;
    if (url.includes("form.classaction.org/f/")) return true;
  }

  return false;
}

export const MASS_ARB_DISCLOSURE_URLS = {
  accountSafety: "https://oysterclaim.com/account-safety-mass-arbitration",
  forLawFirms: "https://oysterclaim.com/for-law-firms",
  classVsArbitration: "https://oysterclaim.com/class-actions-vs-personal-arbitration",
  home: "https://oysterclaim.com/",
} as const;

export const MASS_ARB_CONTINGENCY_FEE_PERCENT = 40;

export const MASS_ARB_DISCLOSURE_SECTIONS = [
  {
    id: "net_payout",
    title: "Net payout transparency",
    body: `Oyster takes a 0% cut. To file a high-value ${INDIVIDUAL_LAWSUITS_LOWER} matter, we route you to a partner law firm. Their 40% contingency fee funds the upfront filing fees and absorbs the risk. Do not count the 40% as a loss. Your case alone is worth $0 without the firm; the firm creates the leverage that makes the remaining 60% your true baseline payout.`,
  },
  {
    id: "safe_harbor",
    title: "Safe Harbor (account protection)",
    body: `We only partner with ${INDIVIDUAL_LAWSUITS_LOWER} programs where the law firm has documented or secured a strict non-retaliation framework from the company. This legal Safe Harbor protects your active profiles and digital accounts from being banned or deactivated for exercising your rights.`,
    learnMoreUrl: MASS_ARB_DISCLOSURE_URLS.accountSafety,
    learnMoreLabel: "Account safety guidelines",
  },
  {
    id: "b2b_revenue",
    title: "How Oyster stays free for you",
    body: "We do not split the contingency fee with the attorney. The partner law firm pays Oyster a flat B2B marketing fee out of their own corporate budget for sending them verified matters. Every dollar of your net settlement goes directly to you.",
    learnMoreUrl: MASS_ARB_DISCLOSURE_URLS.forLawFirms,
    learnMoreLabel: "For law firms (B2B model)",
  },
] as const;
