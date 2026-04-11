import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

export type GmailEventType =
  | "payout_detected"
  | "claim_received"
  | "claim_approved"
  | "claim_denied"
  | "deadline_reminder"
  | "settlement_update"
  | "unknown";

export type GmailSyncResult = {
  userId: string;
  ok: boolean;
  scanned: number;
  matched: number;
  inserted: number;
  updated: number;
  unknown: number;
  signalsUpserted?: number;
  purchaseEventsUpserted?: number;
  purchaseMatchSignalsUpserted?: number;
  extractedSecretsUpserted?: number;
  error?: string;
};

type GmailTokenRow = {
  refresh_token: string;
};

type GmailMessageRef = {
  id: string;
  threadId?: string;
};

type GmailHeader = {
  name: string;
  value: string;
};

type GmailMessagePayload = {
  headers?: GmailHeader[];
  mimeType?: string;
  filename?: string;
  body?: {
    data?: string;
  };
  parts?: GmailMessagePayload[];
};

type GmailMessageDetails = {
  id: string;
  threadId?: string;
  historyId?: string;
  snippet?: string;
  internalDate?: string;
  payload?: GmailMessagePayload;
};

type ClassifiedEvent = {
  eventType: GmailEventType;
  eventSubtype: string | null;
  confidence: number;
  reasons: string[];
};

type ClaimMatcher = {
  claimId: string;
  domains: string[];
  terms: string[];
};

type ClaimAliasRow = {
  claim_id?: string | null;
  alias_type?: string | null;
  alias_value?: string | null;
};

type DiscoverySignalType =
  | "notice_email"
  | "lifecycle_email"
  | "payout_email"
  | "deadline_email"
  | "receipt_email";

type GmailEventRow = {
  user_id: string;
  gmail_message_id: string;
  gmail_thread_id: string | null;
  message_date: string | null;
  from_email: string | null;
  from_domain: string | null;
  subject: string;
  snippet: string;
  event_type: GmailEventType;
  event_subtype: string | null;
  claim_id: string | null;
  confidence: number;
  raw_metadata: Record<string, unknown>;
};

type ClaimDiscoverySignalRow = {
  user_id: string;
  claim_id: string;
  signal_type: DiscoverySignalType;
  signal_strength: number;
  source_ref: string;
  reason: Record<string, unknown>;
  metadata: Record<string, unknown>;
  last_seen_at: string;
};

type ParsedReceipt = {
  confidence: number;
  reasons: string[];
  merchantName: string | null;
  merchantDomain: string | null;
  inferredCountryCode: string | null;
  inferredRegionCode: string | null;
  orderId: string | null;
  amountCents: number | null;
  currency: string | null;
  purchaseDate: string | null;
  productHints: string[];
};

type PurchaseEventRow = {
  user_id: string;
  gmail_message_id: string;
  gmail_thread_id: string | null;
  message_date: string | null;
  purchase_date: string | null;
  from_email: string | null;
  from_domain: string | null;
  merchant_name: string | null;
  merchant_domain: string | null;
  order_id: string | null;
  amount_cents: number | null;
  currency: string | null;
  inferred_country_code: string | null;
  inferred_region_code: string | null;
  confidence: number;
  source_type: "receipt_email";
  evidence: Record<string, unknown>;
  raw_metadata: Record<string, unknown>;
};

type ExtractedSecretType = "claim_id" | "pin";

type ParsedClaimSecret = {
  secretType: ExtractedSecretType;
  value: string;
  confidence: number;
  reason: string;
};

type GmailExtractedClaimSecretRow = {
  user_id: string;
  claim_id: string;
  gmail_message_id: string;
  gmail_thread_id: string | null;
  message_date: string | null;
  secret_type: ExtractedSecretType;
  secret_value: string;
  display_hint: string;
  confidence: number;
  source: string;
  evidence: Record<string, unknown>;
  last_seen_at: string;
};

const DEFAULT_LOOKBACK_HOURS = 24;
const MAX_LOOKBACK_HOURS = 24 * 30;
const GMAIL_LIST_MAX_RESULTS = 50;
const GMAIL_MAX_CANDIDATE_MESSAGES = 150;
const CONFIDENCE_THRESHOLD = 0.65;
const RECEIPT_CONFIDENCE_THRESHOLD = 0.56;
const CLAIM_MATCHER_CACHE_TTL_MS = 5 * 60 * 1000;
const CLAIM_SECRET_MIN_CONFIDENCE = 0.7;
const CLAIM_SECRET_SOURCE = "gmail_sync_v1";

const GMAIL_SETTLEMENT_QUERY_TERMS = "(settlement OR claim OR payout OR payment OR administrator OR \"class action\")";
const GMAIL_RECEIPT_QUERY_TERMS =
  "(\"order confirmation\" OR receipt OR invoice OR \"order placed\" OR \"thanks for your order\" OR \"payment confirmation\" OR \"subscription renewed\")";

const TOP_MERCHANT_SENDERS = [
  { name: "Amazon", domain: "amazon.com" },
  { name: "Apple", domain: "apple.com" },
  { name: "Target", domain: "target.com" },
  { name: "Walmart", domain: "walmart.com" },
  { name: "Costco", domain: "costco.com" },
  { name: "Best Buy", domain: "bestbuy.com" },
  { name: "eBay", domain: "ebay.com" },
  { name: "Etsy", domain: "etsy.com" },
  { name: "Chewy", domain: "chewy.com" },
  { name: "Doordash", domain: "doordash.com" },
  { name: "Uber", domain: "uber.com" },
  { name: "Instacart", domain: "instacart.com" },
  { name: "Lyft", domain: "lyft.com" },
  { name: "Netflix", domain: "netflix.com" },
  { name: "Hulu", domain: "hulu.com" },
  { name: "Spotify", domain: "spotify.com" },
  { name: "Google Play", domain: "google.com" },
  { name: "Airbnb", domain: "airbnb.com" },
  { name: "Expedia", domain: "expedia.com" },
  { name: "Southwest", domain: "southwest.com" },
];

const RECEIPT_KEYWORDS = [
  "order confirmation",
  "thanks for your order",
  "your order",
  "order placed",
  "receipt",
  "invoice",
  "payment confirmation",
  "subscription renewed",
  "purchase confirmation",
  "order total",
  "total charged",
  "amount paid",
  "billing statement",
];

const CLAIM_ID_PATTERNS: Array<{ regex: RegExp; confidence: number; reason: string }> = [
  {
    regex:
      /\b(?:claim|notice|member|class member|reference|confirmation|case|unique)\s*(?:id|number|no\.?|#)?\s*[:#-]?\s*([A-Z0-9][A-Z0-9-]{5,31})\b/gi,
    confidence: 0.85,
    reason: "labeled_claim_id",
  },
  {
    regex:
      /\b(?:your|this)\s+(?:claim|notice|member|reference)\s*(?:id|number|no\.?)\s*(?:is|:)?\s*([A-Z0-9][A-Z0-9-]{5,31})\b/gi,
    confidence: 0.82,
    reason: "inline_claim_id",
  },
];

const PIN_PATTERNS: Array<{ regex: RegExp; confidence: number; reason: string }> = [
  {
    regex: /\b(?:pin|passcode|security code|access code|verification code)\s*(?:is|:|#|-)?\s*([0-9]{4,10})\b/gi,
    confidence: 0.87,
    reason: "labeled_pin",
  },
  {
    regex: /\b(?:use|enter)\s+(?:pin|passcode|code)\s*[:#-]?\s*([0-9]{4,10})\b/gi,
    confidence: 0.8,
    reason: "inline_pin",
  },
];

const TRUSTED_SENDER_DOMAINS = [
  "e.epiqpay.com",
  "kroll.com",
  "rg2claims.com",
  "veritaglobal.net",
  "claims-administrator.com",
  "ksacms.com",
  "epiqglobal.com",
  "jndla.com",
  "angeiongroup.com",
];

const CORE_SETTLEMENT_TERMS = [
  "class action",
  "settlement",
  "claim",
  "claims administrator",
  "claim administrator",
];

const EVENT_RULES: Array<{
  type: Exclude<GmailEventType, "unknown">;
  subtype: string;
  patterns: string[];
  weight: number;
}> = [
  {
    type: "payout_detected",
    subtype: "payment_sent",
    patterns: [
      "payment sent",
      "you have been paid",
      "paid out",
      "funds are on the way",
      "payment has been issued",
      "venmo payment",
      "zelle",
      "check mailed",
      "your check is in the mail",
      "ach transfer",
      "deposit has been sent",
      "payout",
    ],
    weight: 0.38,
  },
  {
    type: "claim_received",
    subtype: "submission_received",
    patterns: [
      "claim received",
      "we received your claim",
      "submission received",
      "claim submission confirmation",
      "claim has been submitted",
    ],
    weight: 0.33,
  },
  {
    type: "claim_approved",
    subtype: "approved",
    patterns: [
      "claim approved",
      "approved for payment",
      "eligible for payment",
      "approved claim",
      "approved settlement payment",
    ],
    weight: 0.34,
  },
  {
    type: "claim_denied",
    subtype: "denied",
    patterns: [
      "claim denied",
      "ineligible",
      "deficiency",
      "additional documentation required",
      "unable to approve",
      "not approved",
    ],
    weight: 0.34,
  },
  {
    type: "deadline_reminder",
    subtype: "deadline",
    patterns: [
      "deadline",
      "last day to file",
      "final reminder",
      "claim filing deadline",
      "submit by",
      "file your claim by",
    ],
    weight: 0.3,
  },
  {
    type: "settlement_update",
    subtype: "general_update",
    patterns: [
      "case update",
      "settlement update",
      "notice of settlement",
      "status update",
      "distribution update",
      "claim update",
    ],
    weight: 0.27,
  },
];

const CLAIM_MATCHERS: ClaimMatcher[] = [
  {
    claimId: "amazon-prime-d31838ae",
    domains: ["subscriptionmembershipsettlement.com", "veritaconnect.com"],
    terms: ["amazon prime", "subscription membership settlement"],
  },
  {
    claimId: "hyundai-kia-vehicle-theft-settlement-5cf8d3a7",
    domains: ["hyundaitheftsettlement.com"],
    terms: ["hyundai kia theft settlement", "hyundai theft settlement", "kia theft settlement"],
  },
  {
    claimId: "balance-of-nature-supplements-7df3b2e6",
    domains: ["supplements-settlement.com"],
    terms: ["balance of nature settlement", "supplements settlement"],
  },
  {
    claimId: "google-play-store-antitrust-0303b989",
    domains: ["googleplaystateagantitrustlitigation.com"],
    terms: ["google play state ag", "google play antitrust"],
  },
  {
    claimId: "toyota-camry-hvac-california-e32435ae",
    domains: ["toyotacaliforniahvacsettlement.com"],
    terms: ["toyota hvac settlement", "toyota california hvac"],
  },
  {
    claimId: "toyota-of-north-miami-unwanted-texts-996804c4",
    domains: ["frlautomotivetcpacase.com", "karpielfrlautomotive.claims-administrator.com"],
    terms: ["toyota of north miami", "frl automotive tcpa", "karpiel frl automotive"],
  },
  {
    claimId: "ford-powershift-transmissions-e5c5052b",
    domains: ["fordtransmissionsettlement.com"],
    terms: ["ford powershift", "ford transmission settlement"],
  },
  {
    claimId: "wells-fargo-free-trial-billing-fc314139",
    domains: ["freetrialrecurringbillingsettlement.com"],
    terms: ["free trial recurring billing", "wells fargo free trial"],
  },
  {
    claimId: "robinhood-order-flow-8bb59ae1",
    domains: ["robinhoodorderflowsettlement.com"],
    terms: ["robinhood order flow settlement"],
  },
  {
    claimId: "new-york-times-subscriptions-e3eb8652",
    domains: ["newyorkagsettlement.com", "nyagnewyorktimes.claims-administrator.com"],
    terms: ["new york times subscriptions settlement", "ny ag new york times"],
  },
  {
    claimId: "toyota-airbag-control-units-1f372897",
    domains: ["airbagcontrolunitsettlement.com"],
    terms: ["airbag control unit settlement", "toyota airbag control unit"],
  },
  {
    claimId: "capital-one-credit-reports-06b2bf95",
    domains: ["creditreportingsettlement.com"],
    terms: ["capital one credit reporting", "credit reporting settlement"],
  },
  {
    claimId: "kaiser-permanente-out-of-network-claims-cdfa1229",
    domains: ["outofnetworkhealthclaims.com"],
    terms: ["out of network health claims", "kaiser out of network"],
  },
  {
    claimId: "kaiser-data-privacy-727ecb28",
    domains: ["kaiserprivacysettlement.com"],
    terms: ["kaiser privacy settlement", "kaiser data privacy"],
  },
  {
    claimId: "doordash-california-driver-restitution-3f4c2c91",
    domains: ["doordashrestitutioneligibledrivers.com"],
    terms: ["doordash restitution", "eligible drivers restitution"],
  },
  {
    claimId: "siriusxm-tcpa-telemarketing-6ed7b7b9",
    domains: ["sxmtcpasettlement.com"],
    terms: ["siriusxm tcpa settlement", "sxm tcpa settlement"],
  },
  {
    claimId: "michael-kors-outlet-pricing-1178b6ae",
    domains: ["michaelkorsoutletsettlement2026.com"],
    terms: ["michael kors outlet settlement", "michael kors pricing settlement"],
  },
  {
    claimId: "panda-express-data-breach-b0f10a74",
    domains: ["prgbreachsettlement.com"],
    terms: ["panda express data breach settlement", "prg breach settlement"],
  },
  {
    claimId: "dollar-general-shelf-pricing-b8b0306b",
    domains: ["dgpricesettlement.com"],
    terms: ["dollar general pricing settlement", "dg price settlement"],
  },
  {
    claimId: "la-times-cipa-tracker-3b13aa5c",
    domains: ["latimescipasettlement.com"],
    terms: ["los angeles times cipa settlement", "la times cipa settlement"],
  },
];

let cachedServiceClient: SupabaseClient | null = null;
let cachedClaimMatchers: { loadedAt: number; matchers: ClaimMatcher[] } | null = null;

export function getServiceSupabaseClient(): SupabaseClient {
  if (cachedServiceClient) return cachedServiceClient;

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
  }

  cachedServiceClient = createClient(supabaseUrl, serviceRoleKey);
  return cachedServiceClient;
}

export function normalizeLookbackHours(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_LOOKBACK_HOURS;
  return Math.max(1, Math.min(MAX_LOOKBACK_HOURS, Math.round(parsed)));
}

function asErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return String(err ?? "Unknown error");
}

function normalizeDomain(value: string | null | undefined): string | null {
  if (!value) return null;
  const domain = value.trim().toLowerCase().replace(/\.$/, "");
  return domain || null;
}

function domainMatches(actualDomain: string | null, expectedDomain: string): boolean {
  if (!actualDomain) return false;
  const expected = normalizeDomain(expectedDomain);
  if (!expected) return false;
  return actualDomain === expected || actualDomain.endsWith(`.${expected}`);
}

function pushUnique(list: string[], value: string | null): void {
  if (!value) return;
  if (!list.includes(value)) list.push(value);
}

function normalizeAliasTerm(value: string | null | undefined): string | null {
  if (!value) return null;
  const normalized = value.trim().toLowerCase().replace(/\s+/g, " ");
  return normalized || null;
}

function normalizeAliasDomain(value: string | null | undefined): string | null {
  if (!value) return null;
  const raw = value.trim().toLowerCase();
  if (!raw) return null;

  const withoutAt = raw.replace(/^@/, "");
  const candidate = withoutAt.includes("://") ? withoutAt : `https://${withoutAt}`;
  try {
    const parsed = new URL(candidate);
    return normalizeDomain(parsed.hostname);
  } catch {
    const hostOnly = withoutAt.split("/")[0]?.split("?")[0] ?? "";
    if (!hostOnly || /\s/.test(hostOnly)) return null;
    return normalizeDomain(hostOnly);
  }
}

function mergeClaimMatchers(dynamicMatchers: ClaimMatcher[], fallbackMatchers: ClaimMatcher[]): ClaimMatcher[] {
  const merged = new Map<string, ClaimMatcher>();
  const append = (matcher: ClaimMatcher) => {
    const claimId = String(matcher.claimId ?? "").trim();
    if (!claimId) return;
    const existing = merged.get(claimId) ?? { claimId, domains: [], terms: [] };

    for (const domain of matcher.domains ?? []) {
      pushUnique(existing.domains, normalizeAliasDomain(domain));
    }

    for (const term of matcher.terms ?? []) {
      pushUnique(existing.terms, normalizeAliasTerm(term));
    }

    merged.set(claimId, existing);
  };

  for (const matcher of fallbackMatchers) append(matcher);
  for (const matcher of dynamicMatchers) append(matcher);
  return Array.from(merged.values()).filter((matcher) => matcher.domains.length > 0 || matcher.terms.length > 0);
}

async function loadDynamicClaimMatchers(supabase: SupabaseClient): Promise<ClaimMatcher[]> {
  const now = Date.now();
  if (cachedClaimMatchers && now - cachedClaimMatchers.loadedAt < CLAIM_MATCHER_CACHE_TTL_MS) {
    return cachedClaimMatchers.matchers;
  }

  const { data, error } = await supabase
    .from("claim_aliases")
    .select("claim_id,alias_type,alias_value")
    .eq("is_active", true)
    .limit(10000);

  if (error) throw new Error(error.message);

  const byClaim = new Map<string, ClaimMatcher>();
  for (const raw of (data ?? []) as ClaimAliasRow[]) {
    const claimId = String(raw.claim_id ?? "").trim();
    const aliasType = String(raw.alias_type ?? "").trim().toLowerCase();
    const aliasValue = String(raw.alias_value ?? "").trim();
    if (!claimId || !aliasType || !aliasValue) continue;

    const matcher = byClaim.get(claimId) ?? { claimId, domains: [], terms: [] };
    if (aliasType === "domain") {
      pushUnique(matcher.domains, normalizeAliasDomain(aliasValue));
    } else {
      pushUnique(matcher.terms, normalizeAliasTerm(aliasValue));
    }
    byClaim.set(claimId, matcher);
  }

  const matchers = Array.from(byClaim.values()).filter((matcher) => matcher.domains.length > 0 || matcher.terms.length > 0);
  cachedClaimMatchers = {
    loadedAt: now,
    matchers,
  };
  return matchers;
}

async function getActiveClaimMatchers(
  supabase: SupabaseClient,
): Promise<{ source: "fallback" | "dynamic+fallback"; matchers: ClaimMatcher[] }> {
  try {
    const dynamic = await loadDynamicClaimMatchers(supabase);
    if (!dynamic.length) {
      return { source: "fallback", matchers: CLAIM_MATCHERS };
    }
    return {
      source: "dynamic+fallback",
      matchers: mergeClaimMatchers(dynamic, CLAIM_MATCHERS),
    };
  } catch (err) {
    console.warn("[gmail-sync] Falling back to static claim matchers:", asErrorMessage(err));
    return { source: "fallback", matchers: CLAIM_MATCHERS };
  }
}

function getHeaderValue(headers: GmailHeader[] | undefined, headerName: string): string | null {
  if (!headers?.length) return null;
  const lower = headerName.toLowerCase();
  const hit = headers.find((h) => h.name?.toLowerCase() === lower);
  const value = hit?.value?.trim();
  return value || null;
}

function extractEmail(fromHeader: string | null): string | null {
  if (!fromHeader) return null;
  const angleMatch = fromHeader.match(/<([^>]+)>/);
  const candidate = angleMatch?.[1] ?? fromHeader;
  const emailMatch = candidate.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  return emailMatch?.[0]?.toLowerCase() ?? null;
}

function extractDomain(email: string | null): string | null {
  if (!email) return null;
  const at = email.lastIndexOf("@");
  if (at <= 0 || at === email.length - 1) return null;
  return normalizeDomain(email.slice(at + 1));
}

function safeISOStringFromEpochMillis(value: string | undefined): string | null {
  if (!value) return null;
  const millis = Number(value);
  if (!Number.isFinite(millis) || millis <= 0) return null;
  return new Date(millis).toISOString();
}

function safeISOStringFromDateHeader(value: string | null): string | null {
  if (!value) return null;
  const millis = Date.parse(value);
  if (!Number.isFinite(millis)) return null;
  return new Date(millis).toISOString();
}

function roundConfidence(value: number): number {
  const bounded = Math.max(0, Math.min(0.9999, value));
  return Math.round(bounded * 10000) / 10000;
}

function buildSecretDisplayHint(value: string): string {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) return "****";
  if (trimmed.length <= 3) return "****";
  if (trimmed.length <= 6) return `**** ${trimmed.slice(-1)}`;
  if (trimmed.length <= 10) return `**** ${trimmed.slice(-2)}`;
  return `**** ${trimmed.slice(-4)}`;
}

function decodeBase64Url(value: string): string {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const pad = normalized.length % 4;
  const padded = pad === 0 ? normalized : `${normalized}${"=".repeat(4 - pad)}`;
  try {
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return "";
  }
}

function stripHtml(value: string): string {
  return value
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function collectPayloadText(payload: GmailMessagePayload | undefined, out: string[]): void {
  if (!payload) return;
  const mimeType = String(payload.mimeType ?? "").toLowerCase();
  const rawData = payload.body?.data;
  if (rawData) {
    const decoded = decodeBase64Url(rawData);
    if (decoded) {
      if (mimeType.includes("text/html")) {
        out.push(stripHtml(decoded));
      } else if (mimeType.includes("text/plain") || !mimeType) {
        out.push(decoded);
      }
    }
  }

  for (const part of payload.parts ?? []) {
    collectPayloadText(part, out);
  }
}

function extractMessageBodyText(payload: GmailMessagePayload | undefined): string {
  const chunks: string[] = [];
  collectPayloadText(payload, chunks);
  if (!chunks.length) return "";
  return chunks
    .join("\n")
    .replace(/\r/g, " ")
    .replace(/\s+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 12000);
}

function countKeywordHits(textLower: string, keywords: string[]): number {
  let hits = 0;
  for (const keyword of keywords) {
    if (textLower.includes(keyword)) hits += 1;
  }
  return hits;
}

function resolveMerchantName(domain: string | null): string | null {
  if (!domain) return null;
  const known = TOP_MERCHANT_SENDERS.find((merchant) => domainMatches(domain, merchant.domain));
  if (known) return known.name;

  const [root] = domain.split(".");
  if (!root) return null;
  const friendly = root.replace(/[-_]/g, " ").trim();
  if (!friendly) return null;
  return friendly.replace(/\b\w/g, (char) => char.toUpperCase());
}

function extractOrderId(text: string): string | null {
  const patterns = [
    /\border(?:\s*(?:number|no\.?|#|id))?\s*[:#-]?\s*([A-Z0-9][A-Z0-9-]{4,24})\b/i,
    /\bconfirmation(?:\s*(?:number|no\.?|#|id))?\s*[:#-]?\s*([A-Z0-9][A-Z0-9-]{4,24})\b/i,
    /\binvoice(?:\s*(?:number|no\.?|#|id))?\s*[:#-]?\s*([A-Z0-9][A-Z0-9-]{4,24})\b/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    const value = match?.[1]?.trim().replace(/[.,;:]+$/, "");
    if (value) return value;
  }
  return null;
}

function toAmountCents(rawValue: string): number | null {
  const numeric = Number(rawValue.replace(/,/g, "").trim());
  if (!Number.isFinite(numeric) || numeric <= 0) return null;
  const cents = Math.round(numeric * 100);
  if (cents <= 0 || cents > 25_000_000) return null;
  return cents;
}

function extractAmountCents(text: string): number | null {
  const focusedPatterns = [
    /(?:order total|total charged|amount paid|payment amount|you paid|charged)\D{0,24}\$?\s*([0-9]{1,6}(?:,[0-9]{3})*(?:\.[0-9]{2})?)/i,
    /(?:subtotal|total)\D{0,24}USD\D{0,8}([0-9]{1,6}(?:,[0-9]{3})*(?:\.[0-9]{2})?)/i,
  ];
  for (const pattern of focusedPatterns) {
    const match = text.match(pattern);
    const cents = toAmountCents(match?.[1] ?? "");
    if (cents) return cents;
  }

  const broadMatches = Array.from(text.matchAll(/\$\s*([0-9]{1,6}(?:,[0-9]{3})*(?:\.[0-9]{2})?)/g));
  let best: number | null = null;
  for (const match of broadMatches) {
    const cents = toAmountCents(match[1] ?? "");
    if (!cents) continue;
    if (best === null || cents > best) best = cents;
  }
  return best;
}

function extractPurchaseDate(text: string, fallbackIso: string | null): string | null {
  const patterns = [
    /\b(?:order date|placed on|purchased on|purchase date|date of purchase)\s*[:\-]?\s*([A-Za-z]{3,9}\s+\d{1,2},\s+\d{4})/i,
    /\b(?:order date|placed on|purchased on|purchase date|date of purchase)\s*[:\-]?\s*(\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4})/i,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (!match?.[1]) continue;
    const millis = Date.parse(match[1]);
    if (!Number.isFinite(millis)) continue;
    return new Date(millis).toISOString();
  }

  return fallbackIso;
}

function extractProductHints(subject: string, bodyText: string): string[] {
  const hints: string[] = [];

  const cleanedSubject = subject
    .replace(/\b(order|confirmation|receipt|invoice|from|your|for|payment|has|been)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (cleanedSubject.length >= 4 && cleanedSubject.length <= 90 && cleanedSubject.toLowerCase() !== "(no subject)") {
    hints.push(cleanedSubject);
  }

  const bodyMatch = bodyText.match(/\b(?:item|product|description)\s*[:\-]\s*([^\n]{4,90})/i);
  const bodyHint = bodyMatch?.[1]?.replace(/\s+/g, " ").trim();
  if (bodyHint && !hints.includes(bodyHint)) {
    hints.push(bodyHint);
  }

  return hints.slice(0, 3);
}

function normalizeClaimSecretValue(secretType: ExtractedSecretType, rawValue: string): string | null {
  const trimmed = String(rawValue ?? "").trim().replace(/[.,;:]+$/, "");
  if (!trimmed) return null;

  if (secretType === "pin") {
    if (!/^\d{4,10}$/.test(trimmed)) return null;
    return trimmed;
  }

  const normalized = trimmed.toUpperCase().replace(/\s+/g, "");
  if (!/^[A-Z0-9-]{6,32}$/.test(normalized)) return null;
  // Avoid common false positives (dates, ZIP-like numbers, short numeric codes).
  if (/^\d{4,8}$/.test(normalized)) return null;
  if (/^\d{1,2}-\d{1,2}-\d{2,4}$/.test(normalized)) return null;
  return normalized;
}

function addParsedSecret(
  out: Map<string, ParsedClaimSecret>,
  next: ParsedClaimSecret,
): void {
  const key = `${next.secretType}:${next.value}`;
  const existing = out.get(key);
  if (!existing || next.confidence > existing.confidence) {
    out.set(key, next);
  }
}

function extractClaimSecrets(text: string): ParsedClaimSecret[] {
  if (!text) return [];
  const source = text.slice(0, 12000);
  const found = new Map<string, ParsedClaimSecret>();

  for (const pattern of CLAIM_ID_PATTERNS) {
    pattern.regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.regex.exec(source)) !== null) {
      const value = normalizeClaimSecretValue("claim_id", match[1] ?? "");
      if (!value) continue;
      addParsedSecret(found, {
        secretType: "claim_id",
        value,
        confidence: roundConfidence(pattern.confidence),
        reason: pattern.reason,
      });
    }
  }

  for (const pattern of PIN_PATTERNS) {
    pattern.regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.regex.exec(source)) !== null) {
      const value = normalizeClaimSecretValue("pin", match[1] ?? "");
      if (!value) continue;
      addParsedSecret(found, {
        secretType: "pin",
        value,
        confidence: roundConfidence(pattern.confidence),
        reason: pattern.reason,
      });
    }
  }

  return Array.from(found.values()).filter((item) => item.confidence >= CLAIM_SECRET_MIN_CONFIDENCE);
}

const US_REGION_CODES = new Set([
  "AL",
  "AK",
  "AZ",
  "AR",
  "CA",
  "CO",
  "CT",
  "DE",
  "FL",
  "GA",
  "HI",
  "ID",
  "IL",
  "IN",
  "IA",
  "KS",
  "KY",
  "LA",
  "ME",
  "MD",
  "MA",
  "MI",
  "MN",
  "MS",
  "MO",
  "MT",
  "NE",
  "NV",
  "NH",
  "NJ",
  "NM",
  "NY",
  "NC",
  "ND",
  "OH",
  "OK",
  "OR",
  "PA",
  "RI",
  "SC",
  "SD",
  "TN",
  "TX",
  "UT",
  "VT",
  "VA",
  "WA",
  "WV",
  "WI",
  "WY",
  "DC",
]);

function inferReceiptGeography(text: string): { countryCode: string | null; regionCode: string | null } {
  const lower = text.toLowerCase();
  const trimmed = text.slice(0, 4000);

  if (/\b(canada|ontario|british columbia|alberta|quebec)\b/i.test(lower)) {
    return { countryCode: "CA", regionCode: null };
  }

  const usPattern = /\b([A-Z]{2})\s+\d{5}(?:-\d{4})?\b/g;
  for (const match of trimmed.matchAll(usPattern)) {
    const region = String(match[1] ?? "").toUpperCase();
    if (US_REGION_CODES.has(region)) {
      return { countryCode: "US", regionCode: region };
    }
  }

  return { countryCode: "US", regionCode: null };
}

function parseReceipt(args: {
  fromDomain: string | null;
  subject: string;
  snippet: string;
  bodyText: string;
  messageDate: string | null;
}): ParsedReceipt | null {
  const text = `${args.subject}\n${args.snippet}\n${args.bodyText}`.trim();
  if (!text) return null;
  const geography = inferReceiptGeography(text);

  const lower = text.toLowerCase();
  let confidence = 0;
  const reasons: string[] = [];

  const merchantDomain = args.fromDomain;
  const merchantName = resolveMerchantName(merchantDomain);
  if (merchantDomain) {
    confidence += 0.27;
    reasons.push("from_domain_present");
  }
  if (merchantName) {
    confidence += 0.12;
    reasons.push("merchant_resolved");
  }

  const receiptKeywordHits = countKeywordHits(lower, RECEIPT_KEYWORDS);
  if (receiptKeywordHits > 0) {
    confidence += Math.min(0.35, 0.16 + (receiptKeywordHits - 1) * 0.05);
    reasons.push(`receipt_keywords:${receiptKeywordHits}`);
  }

  const orderId = extractOrderId(text);
  if (orderId) {
    confidence += 0.15;
    reasons.push("order_id_extracted");
  }

  const amountCents = extractAmountCents(text);
  if (amountCents) {
    confidence += 0.11;
    reasons.push("amount_extracted");
  }

  if (/\b(receipt|invoice|order confirmation)\b/i.test(args.subject)) {
    confidence += 0.08;
    reasons.push("subject_receipt_hint");
  }

  const finalConfidence = roundConfidence(confidence);
  if (finalConfidence < RECEIPT_CONFIDENCE_THRESHOLD) {
    return null;
  }

  return {
    confidence: finalConfidence,
    reasons,
    merchantName,
    merchantDomain,
    inferredCountryCode: geography.countryCode,
    inferredRegionCode: geography.regionCode,
    orderId,
    amountCents,
    currency: amountCents ? "USD" : null,
    purchaseDate: extractPurchaseDate(text, args.messageDate),
    productHints: extractProductHints(args.subject, args.bodyText),
  };
}

function classifyEvent(args: {
  fromDomain: string | null;
  subject: string;
  snippet: string;
  bodyText?: string;
}): ClassifiedEvent {
  const text = `${args.subject} ${args.snippet} ${args.bodyText ?? ""}`.toLowerCase();
  const reasons: string[] = [];
  let baseScore = 0.05;

  if (args.fromDomain) {
    const trustedDomain = TRUSTED_SENDER_DOMAINS.find((domain) => domainMatches(args.fromDomain, domain));
    if (trustedDomain) {
      baseScore += 0.35;
      reasons.push(`trusted_sender:${trustedDomain}`);
    }
  }

  if (CORE_SETTLEMENT_TERMS.some((term) => text.includes(term))) {
    baseScore += 0.15;
    reasons.push("core_settlement_terms");
  }

  let bestType: GmailEventType = "unknown";
  let bestSubtype: string | null = null;
  let bestScore = baseScore;
  let bestReason: string | null = null;

  for (const rule of EVENT_RULES) {
    const matches = rule.patterns.filter((pattern) => text.includes(pattern));
    if (!matches.length) continue;

    const scoreBoost = Math.min((matches.length - 1) * 0.05, 0.15);
    const score = baseScore + rule.weight + scoreBoost;
    if (score > bestScore) {
      bestType = rule.type;
      bestSubtype = rule.subtype;
      bestScore = score;
      bestReason = `${rule.type}:${matches[0]}`;
    }
  }

  if (bestReason) reasons.push(`rule:${bestReason}`);

  const confidence = roundConfidence(bestScore);
  if (bestType !== "unknown" && confidence < CONFIDENCE_THRESHOLD) {
    reasons.push("downgraded:below_threshold");
    return {
      eventType: "unknown",
      eventSubtype: "low_confidence",
      confidence,
      reasons,
    };
  }

  return {
    eventType: bestType,
    eventSubtype: bestSubtype,
    confidence,
    reasons,
  };
}

function linkClaimId(args: {
  fromDomain: string | null;
  subject: string;
  snippet: string;
  bodyText?: string;
}, matchers: ClaimMatcher[]): string | null {
  const text = `${args.subject} ${args.snippet} ${args.bodyText ?? ""}`.toLowerCase();
  let best: { claimId: string; score: number } | null = null;

  for (const matcher of matchers) {
    let score = 0;

    if (args.fromDomain && matcher.domains.some((domain) => domainMatches(args.fromDomain, domain))) {
      score += 0.8;
    }

    if (matcher.domains.some((domain) => text.includes(domain.toLowerCase()))) {
      score += 0.6;
    }

    const termHits = matcher.terms.filter((term) => text.includes(term.toLowerCase())).length;
    if (termHits > 0) {
      score += Math.min(0.5, 0.3 + (termHits - 1) * 0.1);
    }

    if (!best || score > best.score) {
      best = { claimId: matcher.claimId, score };
    }
  }

  if (!best || best.score < 0.6) return null;
  return best.claimId;
}

function mapEventTypeToSignalType(eventType: GmailEventType): DiscoverySignalType | null {
  if (eventType === "payout_detected") return "payout_email";
  if (eventType === "deadline_reminder") return "deadline_email";
  if (eventType === "claim_received" || eventType === "claim_approved" || eventType === "claim_denied") {
    return "lifecycle_email";
  }
  if (eventType === "settlement_update") return "notice_email";
  return null;
}

function toSignalStrength(eventType: GmailEventType, confidence: number): number {
  const base = roundConfidence(confidence);
  switch (eventType) {
    case "payout_detected":
      return roundConfidence(Math.min(0.9999, base + 0.1));
    case "claim_approved":
      return roundConfidence(Math.min(0.9999, base + 0.08));
    case "claim_received":
      return roundConfidence(Math.min(0.9999, base + 0.06));
    case "deadline_reminder":
      return roundConfidence(Math.min(0.9999, base + 0.04));
    case "settlement_update":
      return roundConfidence(Math.min(0.9999, base + 0.03));
    case "claim_denied":
      return roundConfidence(Math.max(0.05, base * 0.75));
    default:
      return roundConfidence(Math.max(0.05, base));
  }
}

async function upsertClaimDiscoverySignals(
  supabase: SupabaseClient,
  userId: string,
  events: GmailEventRow[],
  extraRows: ClaimDiscoverySignalRow[] = [],
): Promise<number> {
  const nowIso = new Date().toISOString();
  const rows: ClaimDiscoverySignalRow[] = [];

  for (const event of events) {
    const claimId = String(event.claim_id ?? "").trim();
    if (!claimId) continue;
    const signalType = mapEventTypeToSignalType(event.event_type);
    if (!signalType) continue;

    const sourceRef = String(event.gmail_message_id ?? "").trim();
    if (!sourceRef) continue;

    rows.push({
      user_id: userId,
      claim_id: claimId,
      signal_type: signalType,
      signal_strength: toSignalStrength(event.event_type, event.confidence),
      source_ref: sourceRef,
      reason: {
        event_type: event.event_type,
        event_subtype: event.event_subtype,
        confidence: event.confidence,
        from_domain: event.from_domain,
        message_date: event.message_date,
      },
      metadata: {
        gmail_thread_id: event.gmail_thread_id,
        matcher_source: event.raw_metadata?.claim_matcher_source ?? "unknown",
      },
      last_seen_at: nowIso,
    });
  }

  for (const row of extraRows) {
    if (!row?.claim_id || !row?.source_ref) continue;
    rows.push({
      ...row,
      user_id: userId,
      last_seen_at: row.last_seen_at || nowIso,
    });
  }

  if (!rows.length) return 0;

  const dedupedRows = Array.from(
    new Map(
      rows.map((row) => [`${row.user_id}|${row.claim_id}|${row.signal_type}|${row.source_ref}`, row]),
    ).values(),
  );

  const { error } = await supabase
    .from("claim_discovery_signals")
    .upsert(dedupedRows, { onConflict: "user_id,claim_id,signal_type,source_ref" });
  if (error) throw new Error(error.message);

  return dedupedRows.length;
}

async function upsertExtractedClaimSecrets(
  supabase: SupabaseClient,
  userId: string,
  rows: GmailExtractedClaimSecretRow[],
): Promise<number> {
  if (!rows.length) return 0;

  const deduped = Array.from(
    new Map(
      rows.map((row) => [`${row.user_id}|${row.claim_id}|${row.secret_type}|${row.secret_value}`, row]),
    ).values(),
  );

  const { error } = await supabase
    .from("gmail_extracted_claim_secrets")
    .upsert(deduped, { onConflict: "user_id,claim_id,secret_type,secret_value" });
  if (error) {
    const message = String(error.message ?? "");
    if (message.toLowerCase().includes("gmail_extracted_claim_secrets")) {
      console.warn("[gmail-sync] gmail_extracted_claim_secrets table missing; skipping extraction upsert.");
      return 0;
    }
    throw new Error(message);
  }

  return deduped.length;
}

async function recomputeUserClaimCandidates(supabase: SupabaseClient, userId: string): Promise<void> {
  const { error } = await supabase.rpc("recompute_user_claim_candidates", { p_user_id: userId });
  if (error) throw new Error(error.message);
}

async function ingestUserPurchaseMatches(supabase: SupabaseClient, userId: string): Promise<number> {
  const { data, error } = await supabase.rpc("ingest_user_purchase_matches", { p_user_id: userId });
  if (error) {
    const message = String(error.message ?? "");
    if (message.toLowerCase().includes("function public.ingest_user_purchase_matches")) {
      console.warn("[gmail-sync] ingest_user_purchase_matches RPC missing; skipping purchase matching.");
      return 0;
    }
    throw new Error(message);
  }

  const payload = (data ?? null) as { signals_upserted?: unknown } | null;
  const parsed = Number(payload?.signals_upserted ?? 0);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.round(parsed);
}

async function fetchAccessToken(refreshToken: string): Promise<string> {
  const clientId = Deno.env.get("GOOGLE_GMAIL_CLIENT_ID");
  const clientSecret = Deno.env.get("GOOGLE_GMAIL_CLIENT_SECRET");
  if (!clientId || !clientSecret) {
    throw new Error("GOOGLE_GMAIL_CLIENT_ID and GOOGLE_GMAIL_CLIENT_SECRET are required.");
  }

  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    client_id: clientId,
    client_secret: clientSecret,
  });

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  const tokenJson = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok) {
    const tokenError =
      (tokenJson as { error_description?: string; error?: string }).error_description ||
      (tokenJson as { error?: string }).error ||
      "Failed to refresh Gmail access token.";
    throw new Error(tokenError);
  }

  const accessToken = (tokenJson as { access_token?: string }).access_token;
  if (!accessToken) {
    throw new Error("No access_token returned from Google token endpoint.");
  }

  return accessToken;
}

function buildGmailQueries(lookbackHours: number): string[] {
  const afterUnixSeconds = Math.floor(Date.now() / 1000 - lookbackHours * 3600);
  const merchantQuery = TOP_MERCHANT_SENDERS.map((merchant) => `from:${merchant.domain}`).join(" OR ");

  return [
    `after:${afterUnixSeconds} in:anywhere ${GMAIL_SETTLEMENT_QUERY_TERMS}`,
    `after:${afterUnixSeconds} in:anywhere ${GMAIL_RECEIPT_QUERY_TERMS} (${merchantQuery})`,
  ];
}

async function listCandidateMessagesForQuery(accessToken: string, query: string): Promise<GmailMessageRef[]> {
  const url = new URL("https://gmail.googleapis.com/gmail/v1/users/me/messages");
  url.searchParams.set("q", query);
  url.searchParams.set("maxResults", String(GMAIL_LIST_MAX_RESULTS));

  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = (json as { error?: { message?: string } })?.error?.message ?? "Failed to list Gmail messages.";
    throw new Error(message);
  }

  const messages = (json as { messages?: GmailMessageRef[] }).messages ?? [];
  return messages.filter((msg) => Boolean(msg?.id));
}

async function listCandidateMessages(accessToken: string, lookbackHours: number): Promise<GmailMessageRef[]> {
  const queries = buildGmailQueries(lookbackHours);
  const deduped = new Map<string, GmailMessageRef>();

  for (const query of queries) {
    const messages = await listCandidateMessagesForQuery(accessToken, query);
    for (const message of messages) {
      const id = String(message?.id ?? "").trim();
      if (!id) continue;
      deduped.set(id, message);
      if (deduped.size >= GMAIL_MAX_CANDIDATE_MESSAGES) break;
    }
    if (deduped.size >= GMAIL_MAX_CANDIDATE_MESSAGES) break;
  }

  return Array.from(deduped.values());
}

async function fetchMessageDetails(accessToken: string, messageId: string): Promise<GmailMessageDetails> {
  const url = new URL(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(messageId)}`);
  url.searchParams.set("format", "full");

  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = (json as { error?: { message?: string } })?.error?.message ?? "Failed to fetch Gmail message.";
    throw new Error(message);
  }

  return json as GmailMessageDetails;
}

async function upsertPurchaseEvents(
  supabase: SupabaseClient,
  rows: PurchaseEventRow[],
): Promise<number> {
  if (!rows.length) return 0;

  const { error } = await supabase
    .from("user_purchase_events")
    .upsert(rows, { onConflict: "user_id,gmail_message_id" });
  if (error) {
    const message = String(error.message ?? "");
    const missingInferredColumns =
      message.includes("inferred_country_code") || message.includes("inferred_region_code");
    if (!missingInferredColumns) throw new Error(message);

    const fallbackRows = rows.map((row) => {
      const { inferred_country_code: _country, inferred_region_code: _region, ...rest } = row;
      return rest;
    });

    const { error: fallbackError } = await supabase
      .from("user_purchase_events")
      .upsert(fallbackRows, { onConflict: "user_id,gmail_message_id" });
    if (fallbackError) throw new Error(fallbackError.message);
    return fallbackRows.length;
  }

  return rows.length;
}

async function upsertSyncState(
  supabase: SupabaseClient,
  userId: string,
  values: Partial<{
    last_scan_at: string | null;
    last_success_at: string | null;
    last_error: string | null;
    last_error_at: string | null;
    last_history_id: string | null;
  }>,
): Promise<void> {
  const { error } = await supabase.from("gmail_sync_state").upsert(
    {
      user_id: userId,
      ...values,
    },
    { onConflict: "user_id" },
  );
  if (error) {
    throw new Error(error.message);
  }
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

export async function runUserGmailSync(args: {
  userId: string;
  lookbackHours?: number;
  supabase?: SupabaseClient;
}): Promise<GmailSyncResult> {
  const userId = String(args.userId ?? "").trim();
  const lookbackHours = normalizeLookbackHours(args.lookbackHours);
  const supabase = args.supabase ?? getServiceSupabaseClient();

  const nowIso = new Date().toISOString();
  if (!userId) {
    return {
      userId,
      ok: false,
      scanned: 0,
      matched: 0,
      inserted: 0,
      updated: 0,
      unknown: 0,
      error: "Missing userId.",
    };
  }

  try {
    const { data: tokenRowRaw, error: tokenError } = await supabase
      .from("gmail_tokens")
      .select("refresh_token")
      .eq("user_id", userId)
      .maybeSingle();
    const tokenRow = (tokenRowRaw ?? null) as GmailTokenRow | null;

    if (tokenError) throw new Error(tokenError.message);
    if (!tokenRow?.refresh_token) {
      const message = "Gmail is not connected for user.";
      await upsertSyncState(supabase, userId, {
        last_scan_at: nowIso,
        last_error: message,
        last_error_at: nowIso,
      });
      return {
        userId,
        ok: false,
        scanned: 0,
        matched: 0,
        inserted: 0,
        updated: 0,
        unknown: 0,
        error: message,
      };
    }

    const accessToken = await fetchAccessToken(tokenRow.refresh_token);
    const messageRefs = await listCandidateMessages(accessToken, lookbackHours);

    if (!messageRefs.length) {
      await upsertSyncState(supabase, userId, {
        last_scan_at: nowIso,
        last_success_at: nowIso,
        last_error: null,
        last_error_at: null,
      });
      return {
        userId,
        ok: true,
        scanned: 0,
        matched: 0,
        inserted: 0,
        updated: 0,
        unknown: 0,
      };
    }

    const details: GmailMessageDetails[] = [];
    const detailErrors: string[] = [];

    for (const group of chunk(messageRefs, 10)) {
      const groupResults = await Promise.allSettled(group.map((item) => fetchMessageDetails(accessToken, item.id)));
      for (const settled of groupResults) {
        if (settled.status === "fulfilled") {
          details.push(settled.value);
        } else {
          detailErrors.push(asErrorMessage(settled.reason));
        }
      }
    }

    const matcherConfig = await getActiveClaimMatchers(supabase);

    const parsedMessages = details.map((message) => {
      const headers = message.payload?.headers ?? [];
      const fromHeader = getHeaderValue(headers, "From");
      const subject = getHeaderValue(headers, "Subject") ?? "(no subject)";
      const dateHeader = getHeaderValue(headers, "Date");
      const fromEmail = extractEmail(fromHeader);
      const fromDomain = extractDomain(fromEmail);
      const snippet = (message.snippet ?? "").trim().slice(0, 600);
      const bodyText = extractMessageBodyText(message.payload);
      const bodyExcerpt = bodyText.slice(0, 3000);
      const messageDate = safeISOStringFromEpochMillis(message.internalDate) ?? safeISOStringFromDateHeader(dateHeader);
      const classified = classifyEvent({ fromDomain, subject, snippet, bodyText: bodyExcerpt });
      const claimId = linkClaimId({ fromDomain, subject, snippet, bodyText: bodyExcerpt }, matcherConfig.matchers);
      const receipt = parseReceipt({ fromDomain, subject, snippet, bodyText, messageDate });
      const extractedSecrets = claimId
        ? extractClaimSecrets(`${subject}\n${snippet}\n${bodyText.slice(0, 8000)}`)
        : [];

      return {
        message,
        subject,
        snippet,
        bodyExcerpt,
        fromEmail,
        fromDomain,
        messageDate,
        classified,
        claimId,
        receipt,
        extractedSecrets,
      };
    });

    const events: GmailEventRow[] = parsedMessages.map((item) => ({
      user_id: userId,
      gmail_message_id: item.message.id,
      gmail_thread_id: item.message.threadId ?? null,
      message_date: item.messageDate,
      from_email: item.fromEmail,
      from_domain: item.fromDomain,
      subject: item.subject,
      snippet: item.snippet,
      event_type: item.classified.eventType,
      event_subtype: item.classified.eventSubtype,
      claim_id: item.claimId,
      confidence: item.classified.confidence,
      raw_metadata: {
        history_id: item.message.historyId ?? null,
        lookback_hours: lookbackHours,
        classification_reasons: item.classified.reasons,
        claim_matcher_source: matcherConfig.source,
        claim_matcher_pool_size: matcherConfig.matchers.length,
      },
    }));

    const purchaseEvents: PurchaseEventRow[] = parsedMessages
      .filter((item) => item.receipt !== null)
      .map((item) => {
        const receipt = item.receipt as ParsedReceipt;
        return {
          user_id: userId,
          gmail_message_id: item.message.id,
          gmail_thread_id: item.message.threadId ?? null,
          message_date: item.messageDate,
          purchase_date: receipt.purchaseDate,
          from_email: item.fromEmail,
          from_domain: item.fromDomain,
          merchant_name: receipt.merchantName,
          merchant_domain: receipt.merchantDomain,
          order_id: receipt.orderId,
          amount_cents: receipt.amountCents,
          currency: receipt.currency,
          inferred_country_code: receipt.inferredCountryCode,
          inferred_region_code: receipt.inferredRegionCode,
          confidence: receipt.confidence,
          source_type: "receipt_email",
          evidence: {
            receipt_reasons: receipt.reasons,
            product_hints: receipt.productHints,
            inferred_country_code: receipt.inferredCountryCode,
            inferred_region_code: receipt.inferredRegionCode,
          },
          raw_metadata: {
            lookback_hours: lookbackHours,
            matcher_source: matcherConfig.source,
            history_id: item.message.historyId ?? null,
            country_code: receipt.inferredCountryCode,
            region_code: receipt.inferredRegionCode,
          },
        };
      });

    const receiptSignalRows: ClaimDiscoverySignalRow[] = parsedMessages
      .filter((item) => item.receipt !== null)
      .map((item) => {
        const receipt = item.receipt as ParsedReceipt;
        const linkedClaimId =
          item.claimId ??
          linkClaimId(
            {
              fromDomain: receipt.merchantDomain ?? item.fromDomain,
              subject: item.subject,
              snippet: `${item.snippet} ${receipt.merchantName ?? ""}`.trim(),
              bodyText: item.bodyExcerpt,
            },
            matcherConfig.matchers,
          );
        if (!linkedClaimId) return null;

        return {
          user_id: userId,
          claim_id: linkedClaimId,
          signal_type: "receipt_email" as const,
          signal_strength: roundConfidence(Math.min(0.9999, Math.max(0.55, receipt.confidence))),
          source_ref: item.message.id,
          reason: {
            event_type: "receipt_email",
            confidence: receipt.confidence,
            merchant_domain: receipt.merchantDomain ?? item.fromDomain,
            order_id: receipt.orderId,
            purchase_date: receipt.purchaseDate,
            product_hints: receipt.productHints,
            inferred_country_code: receipt.inferredCountryCode,
            inferred_region_code: receipt.inferredRegionCode,
          },
          metadata: {
            gmail_thread_id: item.message.threadId ?? null,
            matcher_source: matcherConfig.source,
            amount_cents: receipt.amountCents,
            currency: receipt.currency,
          },
          last_seen_at: nowIso,
        };
      })
      .filter((row): row is ClaimDiscoverySignalRow => row !== null);

    const extractedSecretRows: GmailExtractedClaimSecretRow[] = parsedMessages.flatMap((item) => {
      if (!item.claimId || !item.extractedSecrets?.length) return [];
      return item.extractedSecrets.map((secret) => ({
        user_id: userId,
        claim_id: item.claimId as string,
        gmail_message_id: item.message.id,
        gmail_thread_id: item.message.threadId ?? null,
        message_date: item.messageDate,
        secret_type: secret.secretType,
        secret_value: secret.value,
        display_hint: buildSecretDisplayHint(secret.value),
        confidence: secret.confidence,
        source: CLAIM_SECRET_SOURCE,
        evidence: {
          reason: secret.reason,
          event_type: item.classified.eventType,
          event_subtype: item.classified.eventSubtype,
          from_domain: item.fromDomain,
        },
        last_seen_at: nowIso,
      }));
    });

    const purchaseEventsUpserted = await upsertPurchaseEvents(supabase, purchaseEvents);
    const purchaseMatchSignalsUpserted = await ingestUserPurchaseMatches(supabase, userId);
    const extractedSecretsUpserted = await upsertExtractedClaimSecrets(supabase, userId, extractedSecretRows);

    let signalRowsUpserted = 0;
    if (events.length > 0 || receiptSignalRows.length > 0) {
      signalRowsUpserted = await upsertClaimDiscoverySignals(supabase, userId, events, receiptSignalRows);
    }
    if (signalRowsUpserted > 0 || purchaseMatchSignalsUpserted > 0) {
      await recomputeUserClaimCandidates(supabase, userId);
    }

    const existingIds = new Set<string>();
    if (events.length > 0) {
      const messageIds = events.map((event) => event.gmail_message_id);
      const { data: existingRows, error: existingError } = await supabase
        .from("gmail_update_events")
        .select("gmail_message_id")
        .eq("user_id", userId)
        .in("gmail_message_id", messageIds);
      if (existingError) throw new Error(existingError.message);

      for (const row of existingRows ?? []) {
        const id = String((row as { gmail_message_id?: unknown }).gmail_message_id ?? "");
        if (id) existingIds.add(id);
      }

      const { error: upsertError } = await supabase
        .from("gmail_update_events")
        .upsert(events, { onConflict: "user_id,gmail_message_id" });
      if (upsertError) throw new Error(upsertError.message);
    }

    const inserted = events.filter((event) => !existingIds.has(event.gmail_message_id)).length;
    const updated = events.length - inserted;
    const unknown = events.filter((event) => event.event_type === "unknown").length;

    let maxHistoryId: string | null = null;
    let maxHistoryNumeric = Number.NEGATIVE_INFINITY;
    for (const event of events) {
      const value = event.raw_metadata?.history_id;
      if (typeof value !== "string" || value.length === 0) continue;
      const numeric = Number(value);
      if (Number.isFinite(numeric) && numeric > maxHistoryNumeric) {
        maxHistoryNumeric = numeric;
        maxHistoryId = value;
      }
    }

    await upsertSyncState(supabase, userId, {
      last_scan_at: nowIso,
      last_success_at: nowIso,
      last_error: detailErrors.length > 0 ? `Partial message fetch errors: ${detailErrors[0]}` : null,
      last_error_at: detailErrors.length > 0 ? nowIso : null,
      last_history_id: maxHistoryId,
    });

    return {
      userId,
      ok: true,
      scanned: messageRefs.length,
      matched: events.length,
      inserted,
      updated,
      unknown,
      signalsUpserted: signalRowsUpserted,
      purchaseEventsUpserted,
      purchaseMatchSignalsUpserted,
      extractedSecretsUpserted,
    };
  } catch (err) {
    const message = asErrorMessage(err);
    try {
      await upsertSyncState(supabase, userId, {
        last_scan_at: nowIso,
        last_error: message,
        last_error_at: nowIso,
      });
    } catch {
      // Ignore sync-state write failures in error path.
    }

    return {
      userId,
      ok: false,
      scanned: 0,
      matched: 0,
      inserted: 0,
      updated: 0,
      unknown: 0,
      error: message,
    };
  }
}
