import type { ClaimCard } from "../types";
import { getAdapter } from "./adapters";
import { getClaimPdfRegistryEntry } from "../data/claimPdfRegistry";

const CLAIM_SEARCH_ALIASES: Record<string, string[]> = {
  "visa-mastercard-discover-amex-antitrust-illinois-4b7d2f19": [
    "amex",
    "american express",
    "amex antitrust",
    "amex antitrust settlement",
  ],
  "eureka-casino-hotel-data-breach-class-action-settlement-2b7211a8": [
    "ech",
    "ech data",
    "ech data settlement",
    "eureka casino hotel",
  ],
  "gskill-dram-memory-settlement": ["g skill", "gskill", "g skill settlement"],
  "gamespot-cipa-settlement": ["gamespot", "game spot"],
  "gen-digital-lifelock-norton-ivr-settlement": ["lifelock", "norton", "gen digital"],
  "northwestern-covid-tuition-refund": ["northwestern", "tuition refund", "northwestern refund"],
  "nrs-pay-tcpa-settlement": ["nrs", "nrs pay"],
  "catholic-health-system-privacy-settlement": ["chs", "catholic health"],
  "american-addiction-centers-data-breach": ["aac", "american addiction centers"],
  "pregon-v-state-farm-settlement": ["state farm", "pregon"],
};

function normalizeSearchText(value: string): string {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function getClaimSearchAliases(claimId: string | null | undefined): string[] {
  const normalizedClaimId = String(claimId || "").trim();
  if (!normalizedClaimId) return [];
  return CLAIM_SEARCH_ALIASES[normalizedClaimId] ?? [];
}

export function claimMatchesSearchQuery(
  claim: Pick<ClaimCard, "claim_id" | "brand" | "title">,
  query: string | null | undefined,
): boolean {
  const normalizedQuery = normalizeSearchText(query || "");
  if (!normalizedQuery) return true;

  const searchCorpus = [
    claim.brand,
    claim.title,
    ...getClaimSearchAliases(claim.claim_id),
  ]
    .map(normalizeSearchText)
    .filter(Boolean)
    .join(" ");

  return searchCorpus.includes(normalizedQuery);
}

const US_REGION_CODE_BY_NAME: Record<string, string> = {
  ALABAMA: "AL",
  ALASKA: "AK",
  ARIZONA: "AZ",
  ARKANSAS: "AR",
  CALIFORNIA: "CA",
  COLORADO: "CO",
  CONNECTICUT: "CT",
  DELAWARE: "DE",
  "DISTRICT OF COLUMBIA": "DC",
  FLORIDA: "FL",
  GEORGIA: "GA",
  HAWAII: "HI",
  IDAHO: "ID",
  ILLINOIS: "IL",
  INDIANA: "IN",
  IOWA: "IA",
  KANSAS: "KS",
  KENTUCKY: "KY",
  LOUISIANA: "LA",
  MAINE: "ME",
  MARYLAND: "MD",
  MASSACHUSETTS: "MA",
  MICHIGAN: "MI",
  MINNESOTA: "MN",
  MISSISSIPPI: "MS",
  MISSOURI: "MO",
  MONTANA: "MT",
  NEBRASKA: "NE",
  NEVADA: "NV",
  "NEW HAMPSHIRE": "NH",
  "NEW JERSEY": "NJ",
  "NEW MEXICO": "NM",
  "NEW YORK": "NY",
  "NORTH CAROLINA": "NC",
  "NORTH DAKOTA": "ND",
  OHIO: "OH",
  OKLAHOMA: "OK",
  OREGON: "OR",
  PENNSYLVANIA: "PA",
  "RHODE ISLAND": "RI",
  "SOUTH CAROLINA": "SC",
  "SOUTH DAKOTA": "SD",
  TENNESSEE: "TN",
  TEXAS: "TX",
  UTAH: "UT",
  VERMONT: "VT",
  VIRGINIA: "VA",
  WASHINGTON: "WA",
  "WEST VIRGINIA": "WV",
  WISCONSIN: "WI",
  WYOMING: "WY",
};

function normalizeSpacing(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function normalizeRegionToken(value: string): string {
  const normalized = normalizeSpacing(String(value || "").toUpperCase().replace(/[^A-Z ]+/g, " "));
  if (!normalized) return "";
  if (/^[A-Z]{2}$/.test(normalized)) return normalized;
  const mapped = US_REGION_CODE_BY_NAME[normalized];
  if (mapped) return mapped;
  return normalized;
}

function collectRegionTokens(value: string | null | undefined): Set<string> {
  const out = new Set<string>();
  const raw = String(value || "").trim();
  if (!raw) return out;

  const parts = raw
    .split(/[,/|;]+|\s+-\s+/g)
    .map((part) => part.trim())
    .filter(Boolean);

  for (const part of parts) {
    const token = normalizeRegionToken(part);
    if (!token) continue;
    out.add(token);
  }

  const collapsed = normalizeRegionToken(raw);
  if (collapsed) out.add(collapsed);

  return out;
}

function normalizeCityToken(value: string): string {
  const cleaned = normalizeSpacing(String(value || "").toUpperCase().replace(/[^A-Z0-9 ]+/g, " "));
  if (!cleaned) return "";
  return cleaned.replace(/^CITY OF\s+/, "");
}

function collectCityTokens(value: string | null | undefined): Set<string> {
  const out = new Set<string>();
  const raw = String(value || "").trim();
  if (!raw) return out;

  const parts = raw
    .split(/[,/|;]+/g)
    .map((part) => part.trim())
    .filter(Boolean);

  for (const part of parts) {
    const token = normalizeCityToken(part);
    if (!token) continue;
    out.add(token);
  }

  const collapsed = normalizeCityToken(raw);
  if (collapsed) out.add(collapsed);

  return out;
}

function toSortedUnique(values: string[]): string[] {
  const out = Array.from(new Set(values.map((value) => String(value || "").trim()).filter(Boolean)));
  return out.sort((a, b) => a.localeCompare(b));
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const CLAIM_AUTOHIDE_BEFORE_DEADLINE_MS = 24 * 60 * 60 * 1000;

export function isPastDeadline(deadlineDate: string | null | undefined, now: Date = new Date()): boolean {
  if (!deadlineDate) return false;
  const normalized = deadlineDate.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return false;

  const [year, month, day] = normalized.split("-").map((value) => Number(value));
  const deadlineStart = new Date(year, month - 1, day, 0, 0, 0, 0);
  if (Number.isNaN(deadlineStart.getTime())) return false;

  // Auto-hide claims starting 24 hours before the posted deadline date.
  const hideAt = deadlineStart.getTime() - CLAIM_AUTOHIDE_BEFORE_DEADLINE_MS;
  return now.getTime() >= hideAt;
}

function inferCountryFromTitle(title: string): "US" | "CA" | null {
  const t = String(title || "").toLowerCase();
  if (!t) return null;
  // Heuristic fallback for catalog rows missing `country_code`.
  // Keeps "Canada" claims out of US lists and vice versa.
  if (/\bcanada\b/.test(t) || /\bcanadian\b/.test(t) || /\(canada/.test(t)) return "CA";
  return null;
}

export function isUSClaim(claim: Pick<ClaimCard, "country_code" | "title">): boolean {
  return getClaimCountryCode(claim) === "US";
}

export function getClaimCountryCode(claim: Pick<ClaimCard, "country_code" | "title">): "US" | "CA" {
  if (claim.country_code === "CA") return "CA";
  if (claim.country_code === "US") return "US";
  return inferCountryFromTitle(String(claim.title ?? "")) ?? "US";
}

export function matchesClaimCountry(
  claim: Pick<ClaimCard, "country_code" | "title">,
  profileCountry: string | null | undefined,
): boolean {
  const normalizedProfileCountry = String(profileCountry || "").trim().toUpperCase();
  const activeCountry = normalizedProfileCountry === "CA" ? "CA" : "US";
  return getClaimCountryCode(claim) === activeCountry;
}

export function formatClaimTitleForDisplay(
  claim: Pick<ClaimCard, "title" | "country_code">,
  profileCountry: string | null | undefined,
): string {
  let rawTitle = String(claim.title || "").trim();
  if (!rawTitle) return "";

  rawTitle = rawTitle
    .replace(/\s+\((Track)\)$/i, "")
    .replace(/\s+(Class Action\s+)?Settlement$/i, "")
    .replace(/\s+Litigation$/i, "")
    .replace(/\s+Lawsuit$/i, "")
    .trim();

  if (String(profileCountry || "").trim().toUpperCase() !== "CA") return rawTitle;
  if (getClaimCountryCode(claim) !== "CA") return rawTitle;
  return rawTitle.replace(/\s+\((Canada|Canada Track)\)$/i, "").trim();
}

export function isClaimClosed(claim: Pick<ClaimCard, "status" | "deadline_date">, now: Date = new Date()): boolean {
  return claim.status === "closed" || isPastDeadline(claim.deadline_date, now);
}

/** Catalog status only — past filing deadline does not hide (Claims / Browse lists). */
export function isClaimCatalogClosed(
  claim: Pick<ClaimCard, "status" | "deadline_date">,
  now: Date = new Date(),
): boolean {
  return (claim.status ?? "open") === "closed" || isPastDeadline(claim.deadline_date, now);
}

/**
 * Claims tab + Browse: US rows only, and never catalog-`closed` settlements.
 * (Past deadline alone does not remove a row; use `isClaimClosed` for My Claims / full “closed” UX.)
 */
export function filterClaimsForDiscoveryCatalog(claims: readonly ClaimCard[]): ClaimCard[] {
  return claims.filter((c) => !isClaimCatalogClosed(c));
}

export function dedupeClaimsById(claims: readonly ClaimCard[]): ClaimCard[] {
  const byId = new Map<string, ClaimCard>();
  for (const claim of claims) {
    const claimId = String(claim.claim_id || "").trim();
    if (!claimId || byId.has(claimId)) continue;
    byId.set(claimId, claim);
  }
  return Array.from(byId.values());
}

export function formatClaimDeadline(
  deadline:
    | string
    | null
    | undefined
    | Pick<ClaimCard, "deadline_date" | "deadline_display">,
): string {
  const deadlineDate =
    typeof deadline === "object" && deadline !== null && ("deadline_date" in deadline || "deadline_display" in deadline)
      ? deadline.deadline_date
      : deadline;
  const deadlineDisplay =
    typeof deadline === "object" && deadline !== null && "deadline_display" in deadline
      ? String(deadline.deadline_display || "").trim()
      : "";

  if (!deadlineDate) return deadlineDisplay || "See official page";
  const normalized = String(deadlineDate).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return "See official page";
  const [year, month, day] = normalized.split("-").map((value) => Number(value));
  const parsed = new Date(year, month - 1, day);
  if (Number.isNaN(parsed.getTime())) return deadlineDisplay || "See official page";
  return parsed.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatClaimUpTo(payoutUpTo: number | null | undefined): string {
  if (typeof payoutUpTo === "number" && Number.isFinite(payoutUpTo) && payoutUpTo > 0) {
    return `Up to $${payoutUpTo.toLocaleString()}`;
  }
  return "Varies";
}

export function hasRunnableClaimForm(
  claim: Pick<ClaimCard, "claim_id" | "official_claim_url">,
): boolean {
  const claimUrl = String(claim.official_claim_url || "").trim();
  if (/^https?:\/\//i.test(claimUrl)) return true;

  // Remote catalog can mark a claim as track-only while we still ship a runner adapter (e.g. Amazon Prime).
  const adapter = getAdapter(claim.claim_id, false);
  const startUrl = String(adapter?.urls?.start_url || "").trim();
  return /^https?:\/\//i.test(startUrl);
}

const BRAND_PRIORITY_ORDER = [
  "Amazon",
  "Visa / Mastercard / Discover",
  "Robinhood",
  "Hyundai / Kia",
  "Toyota",
  "DoorDash",
  "Tinder",
  "Grubhub",
  "Aetna",
  "Panda Express",
  "Kaiser Permanente",
  "PharMerica",
  "Northwell Health",
  "Los Angeles Times",
  "Dollar General",
  "Google Play",
  "Facebook",
  "Tinder",
  "New York Times",
  "Capital One",
  "Wells Fargo",
  "Ford",
  "SiriusXM",
  "Michael Kors",
  "Balance of Nature",
  "JustPlay",
  "Joint Juice",
  "Belkin",
  "RevitaLash",
] as const;

const BRAND_PRIORITY_INDEX = new Map<string, number>(
  BRAND_PRIORITY_ORDER.map((brand, index) => [brand.toUpperCase(), index]),
);

function normalizeBrandForSort(brand: string): string {
  return String(brand || "").replace(/\s+/g, " ").trim().toUpperCase();
}

function getBrandPriorityIndex(brand: string): number {
  const key = normalizeBrandForSort(brand);
  const found = BRAND_PRIORITY_INDEX.get(key);
  return typeof found === "number" ? found : Number.MAX_SAFE_INTEGER;
}

type ClaimSortFields = Pick<
  ClaimCard,
  "brand" | "title" | "mode_default" | "deadline_date" | "payout_up_to" | "eligible_regions" | "eligible_cities"
>;

function parseDateOnly(value: string | null | undefined): Date | null {
  const normalized = String(value || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return null;
  const [year, month, day] = normalized.split("-").map((part) => Number(part));
  const parsed = new Date(year, month - 1, day, 0, 0, 0, 0);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function daysUntilDeadline(deadlineDate: string | null | undefined, now: Date = new Date()): number | null {
  const parsed = parseDateOnly(deadlineDate);
  if (!parsed) return null;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const diffMs = parsed.getTime() - startOfToday.getTime();
  return Math.round(diffMs / (24 * 60 * 60 * 1000));
}

function countLocationRestrictions(claim: Pick<ClaimCard, "eligible_regions" | "eligible_cities">): number {
  const regionCount = Array.isArray(claim.eligible_regions) ? claim.eligible_regions.filter(Boolean).length : 0;
  const cityCount = Array.isArray(claim.eligible_cities) ? claim.eligible_cities.filter(Boolean).length : 0;
  return regionCount + cityCount;
}

function getClaimRankingScore(claim: ClaimSortFields, now: Date = new Date()): number {
  let score = 0;

  const brandPriority = getBrandPriorityIndex(claim.brand);
  if (brandPriority !== Number.MAX_SAFE_INTEGER) {
    score += Math.max(0, 140 - brandPriority * 5);
  }

  const payout = typeof claim.payout_up_to === "number" && Number.isFinite(claim.payout_up_to) ? claim.payout_up_to : 0;
  if (payout >= 10000) score += 42;
  else if (payout >= 5000) score += 34;
  else if (payout >= 1000) score += 25;
  else if (payout >= 250) score += 16;
  else if (payout >= 50) score += 10;
  else if (payout > 0) score += 4;

  if (claim.mode_default === "guided_webview") score += 18;
  else score -= 10;

  const restrictionCount = countLocationRestrictions(claim);
  if (restrictionCount >= 2) score -= 22;
  else if (restrictionCount === 1) score -= 12;

  const title = String(claim.title || "").toLowerCase();
  if (/data breach|data incident|privacy|pixel|tracking|biometric|bipa/.test(title)) score += 14;
  if (/vehicle theft|airbag|transmission|hvac|warranty|defect/.test(title)) score += 13;
  if (/overdraft|fees|billing|price|pricing|subscription|restitution|refund/.test(title)) score += 9;
  if (/securities|stockholder|investor|shareholder/.test(title)) score -= 14;
  if (/worker|wage|employment|restaurant listings/.test(title)) score -= 9;

  const daysLeft = daysUntilDeadline(claim.deadline_date, now);
  if (daysLeft != null) {
    if (daysLeft <= 10) score -= 36;
    else if (daysLeft <= 21) score -= 24;
    else if (daysLeft <= 45) score -= 12;
    else if (daysLeft >= 120) score += 6;
  }

  return score;
}

export function compareClaimsByBrandPriority(
  a: ClaimSortFields,
  b: ClaimSortFields,
): number {
  const byScore = getClaimRankingScore(b) - getClaimRankingScore(a);
  if (byScore !== 0) return byScore;

  const byPriority = getBrandPriorityIndex(a.brand) - getBrandPriorityIndex(b.brand);
  if (byPriority !== 0) return byPriority;

  const byPayout = (b.payout_up_to ?? -1) - (a.payout_up_to ?? -1);
  if (byPayout !== 0) return byPayout;

  const byBrand = String(a.brand || "").localeCompare(String(b.brand || ""), undefined, { sensitivity: "base" });
  if (byBrand !== 0) return byBrand;

  return String(a.title || "").localeCompare(String(b.title || ""), undefined, { sensitivity: "base" });
}

export function sortClaimsByBrandPriority<T extends ClaimSortFields>(claims: T[]): T[] {
  return [...claims].sort(compareClaimsByBrandPriority);
}

const ID_LIKE_SECRET_TYPES = new Set([
  "claim_id",
  "pin",
  "claim_number",
  "class_member_id",
  "unique_id",
  "notice_id",
  "passcode",
]);

function hasAdapterIdLikeRequirement(claimId: string | null | undefined): boolean {
  const normalizedClaimId = String(claimId || "").trim();
  if (!normalizedClaimId) return false;
  const adapter = getAdapter(normalizedClaimId, false);
  if (!adapter) return false;
  const requiredSecrets = adapter.requirements?.required_secrets ?? [];
  return requiredSecrets.some((rawType) => ID_LIKE_SECRET_TYPES.has(String(rawType || "").trim().toLowerCase()));
}

export function isClaimIdRequired(claim: Pick<ClaimCard, "claim_id" | "id_requirements">): boolean {
  if (claim.id_requirements?.requires_notice_id) return true;

  const registryRequirement = getClaimPdfRegistryEntry(claim.claim_id)?.requiresNoticeId;
  if (registryRequirement) return true;

  return hasAdapterIdLikeRequirement(claim.claim_id);
}

export function formatClaimIdRequirement(claim: Pick<ClaimCard, "claim_id" | "id_requirements">): string {
  return isClaimIdRequired(claim) ? "ID" : "No ID";
}

function hasAdapterProofRequirement(claimId: string | null | undefined): boolean {
  const normalizedClaimId = String(claimId || "").trim();
  if (!normalizedClaimId) return false;
  const adapter = getAdapter(normalizedClaimId, false);
  if (!adapter) return false;
  const recommendedDocs = adapter.requirements?.recommended_docs ?? [];
  return recommendedDocs.some((doc) => String(doc || "").trim().length > 0);
}

export function isClaimProofRequired(claim: Pick<ClaimCard, "claim_id" | "proof_required">): boolean {
  if (claim.proof_required) return true;
  return hasAdapterProofRequirement(claim.claim_id);
}

export function formatClaimProofRequirement(claim: Pick<ClaimCard, "claim_id" | "proof_required">): string {
  return isClaimProofRequired(claim) ? "Proof" : "No Proof";
}

type ClaimDetailGuidance = {
  eligibility: string;
  nextStep: string;
};

const CLAIM_DETAIL_GUIDANCE_MAP: Record<string, ClaimDetailGuidance> = {
  "amazon-prime-d31838ae": {
    eligibility: "Eligible if you paid for Amazon Prime during the covered period, especially if you were enrolled or renewed through disclosures you believe were unclear.",
    nextStep: "Open the official claim portal, confirm your details, and submit online.",
  },
  "visa-mastercard-discover-amex-antitrust-illinois-4b7d2f19": {
    eligibility: "Eligible if you were an Illinois consumer with a covered non-rewards American Express card during the settlement period.",
    nextStep: "Use Official info to confirm class terms, then track payout updates in Oyster.",
  },
  "hyundai-kia-vehicle-theft-settlement-5cf8d3a7": {
    eligibility: "Eligible if you owned or leased a covered Hyundai or Kia vehicle affected by the theft-risk issue, especially if you paid for related losses, repairs, or security measures.",
    nextStep: "Choose your claim type, provide vehicle details, and upload required documents.",
  },
  "balance-of-nature-supplements-7df3b2e6": {
    eligibility: "Eligible if you bought covered Balance of Nature supplements during the class period.",
    nextStep: "Open the claim page directly, complete the form, and submit.",
  },
  "justplay-bipa-biometric-illinois-33e8f9a1": {
    eligibility: "Eligible if you used JustPlay in Illinois and the app collected or stored your biometric data during the covered period.",
    nextStep: "Enter your notice credentials, review the claim form, and submit.",
  },
  "toyota-camry-hvac-california-e32435ae": {
    eligibility: "Eligible if you were a California owner or lessee of a covered Toyota vehicle with the HVAC defect, especially if you paid for diagnosis or repair.",
    nextStep: "Complete claimant + vehicle sections and upload proof if requested.",
  },
  "toyota-of-north-miami-unwanted-texts-996804c4": {
    eligibility: "Eligible if your phone received covered marketing text messages from Toyota of North Miami. You may qualify even if you were never a customer.",
    nextStep: "Use Claim Number + PIN from your notice, then submit the official form.",
  },
  "ford-powershift-transmissions-e5c5052b": {
    eligibility: "Eligible if you owned or leased a covered Ford PowerShift vehicle during the class period, especially if you had shuddering, hesitation, or transmission repairs.",
    nextStep: "Enter Claim ID, then complete any VIN prompts directly on Ford's form.",
  },
  "wells-fargo-free-trial-billing-fc314139": {
    eligibility: "Eligible if Wells Fargo charged you for recurring billing after a covered free-trial or promotional offer.",
    nextStep: "Start from settlement home, sign in with notice credentials, and file.",
  },
  "robinhood-order-flow-8bb59ae1": {
    eligibility: "Eligible if you placed covered trades on Robinhood during the order-flow settlement period. Simply having an account is usually not enough.",
    nextStep: "Use your Class Member ID if requested and submit on the official form.",
  },
  "new-york-times-subscriptions-e3eb8652": {
    eligibility: "Eligible if you paid for a New York Times subscription affected by the New York AG auto-renewal settlement, especially after an introductory offer or renewal flow.",
    nextStep: "Sign in with Claim Number + PIN from your notice and submit.",
  },
  "toyota-airbag-control-units-1f372897": {
    eligibility: "Eligible if you owned or leased a covered Toyota vehicle with the airbag control unit issue, especially if you had warning lights, repairs, or replacement costs.",
    nextStep: "Complete vehicle and reimbursement sections, then upload supporting proof.",
  },
  "capital-one-credit-reports-06b2bf95": {
    eligibility: "Eligible if Capital One reported your credit information in the way challenged by the settlement. This is about reporting errors, not normal billing disputes.",
    nextStep: "This claim is track-only now; monitor deadlines and payout updates in Oyster.",
  },
  "kaiser-permanente-out-of-network-claims-cdfa1229": {
    eligibility: "Eligible if you were a Kaiser member with covered out-of-network reimbursement issues, especially if Kaiser underpaid or denied reimbursement for outside care.",
    nextStep: "Open the official claim flow and follow reimbursement instructions carefully.",
  },
  "kaiser-data-privacy-727ecb28": {
    eligibility: "Eligible if your Kaiser website or app activity data was included in the privacy settlement, often if you received notice or used affected online services.",
    nextStep: "Use your Unique ID from notice, complete the privacy claim form, and submit.",
  },
  "doordash-california-driver-restitution-3f4c2c91": {
    eligibility: "Eligible if you were a California DoorDash driver in the restitution group identified by the settlement or state action.",
    nextStep: "Use your Claim ID or choose PDF fallback if you cannot find the notice.",
  },
  "siriusxm-tcpa-telemarketing-6ed7b7b9": {
    eligibility: "Eligible if you received covered SiriusXM telemarketing calls or text messages on your phone without valid consent.",
    nextStep: "Open submit-claim, fill contact details, and file online.",
  },
  "michael-kors-outlet-pricing-1178b6ae": {
    eligibility: "Eligible if you made qualifying Michael Kors Outlet purchases during the covered period and the pricing representations applied to your purchase.",
    nextStep: "Open the claim form, verify prefilled fields, then submit.",
  },
  "panda-express-data-breach-b0f10a74": {
    eligibility: "Eligible if your personal information was affected by the Panda Express data breach during the covered period, especially if you received a notice or had related expenses.",
    nextStep: "Use the official claimform site and open any required supporting links.",
  },
  "dollar-general-shelf-pricing-b8b0306b": {
    eligibility: "Eligible if Dollar General charged you more at checkout than the posted shelf price during the covered period.",
    nextStep: "Complete the online claim and submit before the deadline.",
  },
  "tinder-age-discrimination-california-9ad65f2b": {
    eligibility: "Eligible if you used Tinder in California and were charged under the covered age-based pricing structure.",
    nextStep: "Start at verification; if needed, use the official PDF fallback path.",
  },
  "la-times-cipa-tracker-3b13aa5c": {
    eligibility: "Eligible if you visited the Los Angeles Times website in California during the covered CIPA period and your interaction was subject to the alleged tracking or recording practice.",
    nextStep: "Open the official filing form and complete the short submission flow.",
  },
};

export function getClaimDetailGuidance(
  claim: Pick<
    ClaimCard,
    "claim_id" | "brand" | "title" | "eligible_regions" | "eligible_cities" | "mode_default" | "id_requirements" | "proof_required"
  >,
): ClaimDetailGuidance {
  const mapped = CLAIM_DETAIL_GUIDANCE_MAP[claim.claim_id];
  if (mapped) {
    return mapped;
  }

  const regions = Array.isArray(claim.eligible_regions) ? claim.eligible_regions.filter(Boolean) : [];
  const regionHint = regions.length > 0 ? ` in ${regions.join(", ")}` : "";
  const title = String(claim.title || "").toLowerCase();
  const brand = String(claim.brand || "").trim();
  const idHint = claim.id_requirements?.requires_notice_id
    ? " If you have a notice email or letter, keep your claim ID/PIN ready."
    : "";
  const trackOnlyNextStep =
    "This is a tracked settlement right now. Open the official page for current filing status, required docs, and payout updates.";

  if (/data breach|data incident|cyber|privacy breach/.test(title)) {
    const eligibility = `Eligible if your ${brand} data was exposed during the covered incident window${regionHint}, especially if you received a breach notice or had fraud, monitoring, or out-of-pocket costs.`;
    return {
      eligibility,
      nextStep:
        claim.mode_default === "track_only"
          ? trackOnlyNextStep
          : `Open the official form, choose documented-loss vs. cash option, and list any fraud/expense impacts tied to the incident.${idHint}`,
    };
  }

  if (/tcpa|text|telemarketing|robocall|do not call|call/.test(title)) {
    const eligibility = `Eligible if you received covered calls or texts from ${brand} during the class period${regionHint}, even if you never became a customer.`;
    return {
      eligibility,
      nextStep:
        claim.mode_default === "track_only"
          ? trackOnlyNextStep
          : `Confirm the phone number that received messages, complete claimant details, and submit the official TCPA claim.${idHint}`,
    };
  }

  if (/pixel|cipa|tracking|website tracking|biometric|bipa/.test(title)) {
    const eligibility = `Eligible if you used ${brand} and your browsing activity or biometric data collection is part of this privacy class${regionHint}.`;
    return {
      eligibility,
      nextStep:
        claim.mode_default === "track_only"
          ? trackOnlyNextStep
          : `Use the official form to attest your covered use period and contact details.${idHint}`,
    };
  }

  if (/securities|stockholder|investor|shareholder/.test(title)) {
    const eligibility = `Eligible if you bought or held the covered security during the lawsuit period${regionHint}.`;
    return {
      eligibility,
      nextStep:
        claim.mode_default === "track_only"
          ? trackOnlyNextStep
          : `Gather transaction records (broker statements/trade confirms), then file through the official securities claim portal.`,
    };
  }

  if (/wage|labor|employee|worker|employment/.test(title)) {
    const eligibility = `Eligible if you worked for ${brand} during the covered payroll or labor-practice period${regionHint}.`;
    return {
      eligibility,
      nextStep:
        claim.mode_default === "track_only"
          ? trackOnlyNextStep
          : "Complete the employment-period fields on the official form and attach records if asked (pay stubs, schedules, or notices).",
    };
  }

  if (/vehicle|airbag|transmission|automotive|vin|kia|hyundai|toyota|ford|nissan/.test(title)) {
    const eligibility = `Eligible if you owned or leased a covered ${brand} vehicle during the settlement period${regionHint}, especially if you experienced the listed defect or paid for repairs.`;
    return {
      eligibility,
      nextStep:
        claim.mode_default === "track_only"
          ? trackOnlyNextStep
          : `Enter vehicle details (VIN, ownership dates, repairs/expenses if applicable) on the official claim form.${idHint}`,
    };
  }

  if (/fee|billing|overdraft|subscription|auto-renew|deceptive|pricing|price|refund/.test(title)) {
    const eligibility = `Eligible if you were charged covered fees or made covered purchases tied to ${brand} during the class period${regionHint}.`;
    return {
      eligibility,
      nextStep:
        claim.mode_default === "track_only"
          ? trackOnlyNextStep
          : `File on the official form using your purchase/account details and submit proof only if the form requests it.${idHint}`,
    };
  }

  const fallbackEligibility = `Eligible if you bought, used, or were directly affected by ${brand} during the case's covered period${regionHint}. Check the official notice for exact dates, products, and exclusions.`;
  return {
    eligibility: fallbackEligibility,
    nextStep:
      claim.mode_default === "track_only"
        ? trackOnlyNextStep
        : `Open the official claim form, confirm your class eligibility on the FAQ/notice page, and submit before the deadline.${idHint}`,
  };
}

export function hasLocationRequirements(claim: Pick<ClaimCard, "eligible_regions" | "eligible_cities">): boolean {
  return Boolean(
    (Array.isArray(claim.eligible_regions) && claim.eligible_regions.length > 0) ||
    (Array.isArray(claim.eligible_cities) && claim.eligible_cities.length > 0),
  );
}

export function matchesClaimLocationRequirements(
  claim: Pick<ClaimCard, "eligible_regions" | "eligible_cities">,
  region: string | null | undefined,
  city: string | null | undefined,
): boolean {
  const allowedRegions = (claim.eligible_regions ?? []).map((value) => normalizeRegionToken(value)).filter(Boolean);
  if (allowedRegions.length > 0) {
    const userRegions = collectRegionTokens(region);
    if (userRegions.size === 0) return false;
    const allowedRegionSet = new Set(allowedRegions);
    let regionMatched = false;
    for (const token of userRegions) {
      if (allowedRegionSet.has(token)) {
        regionMatched = true;
        break;
      }
    }
    if (!regionMatched) return false;
  }

  const allowedCities = (claim.eligible_cities ?? []).map((value) => normalizeCityToken(value)).filter(Boolean);
  if (allowedCities.length > 0) {
    const userCities = collectCityTokens(city);
    if (userCities.size === 0) return false;
    const allowedCitySet = new Set(allowedCities);
    let cityMatched = false;
    for (const token of userCities) {
      if (allowedCitySet.has(token)) {
        cityMatched = true;
        break;
      }
    }
    if (!cityMatched) return false;
  }

  return true;
}

export function shouldShowClaimForProfileLocation(
  claim: Pick<ClaimCard, "eligible_regions" | "eligible_cities">,
  region: string | null | undefined,
  city: string | null | undefined,
): boolean {
  if (!hasLocationRequirements(claim)) return true;
  const hasProfileLocation = collectRegionTokens(region).size > 0 || collectCityTokens(city).size > 0;
  if (!hasProfileLocation) return false;
  return matchesClaimLocationRequirements(claim, region, city);
}

export function buildClaimLocationEligibilityHint(
  claim: Pick<ClaimCard, "eligible_regions" | "eligible_cities">,
): string | null {
  const parts: string[] = [];
  const regionValues = toSortedUnique(claim.eligible_regions ?? []);
  const cityValues = toSortedUnique(claim.eligible_cities ?? []);
  if (regionValues.length > 0) parts.push(`Region: ${regionValues.join(", ")}`);
  if (cityValues.length > 0) parts.push(`City: ${cityValues.join(", ")}`);
  if (!parts.length) return null;
  return parts.join(" - ");
}
