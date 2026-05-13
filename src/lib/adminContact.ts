import type { Adapter } from "./adapters/types";
import type { ClaimCard } from "../types";
import { isFdroidBuild } from "./buildChannel";

function defaultFallbackAdminEmail(): string {
  return isFdroidBuild ? "support@oysterclaim.com" : "support@claimly.com";
}
const CLAIM_ADMIN_EMAIL_CACHE = new Map<string, string>();

// Curated from official claim/info pages for active claims.
const CLAIM_ADMIN_EMAILS: Record<string, string[]> = {
  "hyundai-kia-vehicle-theft-settlement-5cf8d3a7": ["hkinfo@acusettlement.com"],
  "justplay-bipa-biometric-illinois-33e8f9a1": ["info@justplaybipasettlement.com"],
  "robinhood-order-flow-8bb59ae1": [
    "settlementinfo@robinhoodorderflowsettlement.com",
    "ksa.info@kroll.com",
  ],
  "kaiser-data-privacy-727ecb28": ["info@kaiserprivacysettlement.com"],
  "doordash-california-driver-restitution-3f4c2c91": ["info@doordashrestitutioneligibledrivers.com"],
  "michael-kors-outlet-pricing-1178b6ae": ["info@michaelkorsoutletsettlement2026.com"],
  "la-times-cipa-tracker-3b13aa5c": ["ksa.info@kroll.com", "info@bursor.com"],
};

const INTERNAL_BLOCKLIST = ["oysterclaim.com", "tryclaimly.app", "claimly.com"];
const LOCALPART_BAD_HINTS = ["no-reply", "noreply", "donotreply", "webmaster"];
const LOCALPART_GOOD_HINTS = ["info", "admin", "administrator", "claims", "support", "settlement", "contact"];

function isValidEmail(value: string): boolean {
  return /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(value);
}

function normalizeEmail(value: string): string {
  return String(value || "").trim().toLowerCase();
}

function sanitizeEmail(value: string): string | null {
  const email = normalizeEmail(value);
  if (!isValidEmail(email)) return null;
  const [, domain = ""] = email.split("@");
  if (INTERNAL_BLOCKLIST.some((suffix) => domain === suffix || domain.endsWith(`.${suffix}`))) {
    return null;
  }
  return email;
}

function parseHost(value: string): string {
  try {
    return new URL(value).hostname.toLowerCase().trim();
  } catch {
    return "";
  }
}

function uniqueValues(values: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of values) {
    const value = String(raw || "").trim();
    if (!value || seen.has(value)) continue;
    seen.add(value);
    out.push(value);
  }
  return out;
}

function buildCandidateUrls(claim: ClaimCard | null, adapter?: Adapter | null): string[] {
  if (!claim) return [];
  const urls: string[] = [];
  const add = (value: string | null | undefined) => {
    const next = String(value || "").trim();
    if (!next.startsWith("https://")) return;
    urls.push(next);
  };

  add(claim.official_info_url);
  add(claim.official_claim_url);
  add(claim.id_requirements?.no_notice_path_url);

  add(adapter?.urls?.landing_url);
  add(adapter?.urls?.start_url);
  add(adapter?.urls?.claim_form_url);
  add(adapter?.urls?.docs_url);
  add(adapter?.urls?.faq_url);

  const adminHosts = claim.id_requirements?.admin_hosts ?? [];
  for (const host of adminHosts) {
    const normalizedHost = String(host || "").trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
    if (!normalizedHost) continue;
    add(`https://${normalizedHost}`);
    if (!normalizedHost.startsWith("www.")) {
      add(`https://www.${normalizedHost}`);
    }
  }

  return uniqueValues(urls);
}

function extractEmailsFromText(raw: string): string[] {
  const text = String(raw || "");
  const emails: string[] = [];

  const mailtoRegex = /mailto:([^"'?\s>]+)/gi;
  let match: RegExpExecArray | null;
  while ((match = mailtoRegex.exec(text)) !== null) {
    const decoded = decodeURIComponent(match[1] || "");
    const sanitized = sanitizeEmail(decoded);
    if (sanitized) emails.push(sanitized);
  }

  const emailRegex = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
  while ((match = emailRegex.exec(text)) !== null) {
    const sanitized = sanitizeEmail(match[0] || "");
    if (sanitized) emails.push(sanitized);
  }

  return uniqueValues(emails);
}

async function fetchTextWithTimeout(url: string, timeoutMs = 7000): Promise<string> {
  try {
    const timeoutPromise = new Promise<Response>((_, reject) => {
      setTimeout(() => reject(new Error("timeout")), timeoutMs);
    });
    const response = (await Promise.race([fetch(url), timeoutPromise])) as Response;
    if (!response || !response.ok) return "";
    const contentType = String(response.headers?.get?.("content-type") || "").toLowerCase();
    if (contentType.includes("application/pdf")) return "";
    return await response.text();
  } catch {
    return "";
  }
}

function scoreEmailCandidate(email: string, contextHosts: string[]): number {
  const normalized = normalizeEmail(email);
  const [localPart = "", domain = ""] = normalized.split("@");
  let score = 0;

  for (const bad of LOCALPART_BAD_HINTS) {
    if (localPart.includes(bad)) score -= 3;
  }
  for (const good of LOCALPART_GOOD_HINTS) {
    if (localPart.includes(good)) score += 2;
  }
  for (const host of contextHosts) {
    if (!host) continue;
    if (domain === host || domain.endsWith(`.${host}`) || host.endsWith(`.${domain}`)) {
      score += 3;
      break;
    }
  }

  return score;
}

async function discoverAdminEmail(claim: ClaimCard | null, adapter?: Adapter | null): Promise<string | null> {
  const urls = buildCandidateUrls(claim, adapter);
  if (urls.length === 0) return null;

  const sampledUrls = urls.slice(0, 8);
  const contextHosts = uniqueValues(
    sampledUrls
      .map((url) => parseHost(url))
      .filter(Boolean),
  );
  const candidateScores = new Map<string, number>();

  const pages = await Promise.all(sampledUrls.map((url) => fetchTextWithTimeout(url)));
  for (const pageText of pages) {
    if (!pageText) continue;
    const emails = extractEmailsFromText(pageText);
    for (const email of emails) {
      const score = scoreEmailCandidate(email, contextHosts);
      const current = candidateScores.get(email) ?? Number.NEGATIVE_INFINITY;
      if (score > current) {
        candidateScores.set(email, score);
      }
    }
  }

  const sorted = [...candidateScores.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([email]) => email);
  return sorted.length > 0 ? sorted[0] : null;
}

function getConfiguredFallbackEmail(): string {
  const configured = sanitizeEmail(String(process.env.EXPO_PUBLIC_CLAIMLY_ADMIN_EMAIL || ""));
  if (configured) return configured;
  return defaultFallbackAdminEmail();
}

export async function resolveClaimAdminEmail(claim: ClaimCard | null, adapter?: Adapter | null): Promise<string> {
  const claimId = String(claim?.claim_id || "").trim();
  if (claimId) {
    const cached = CLAIM_ADMIN_EMAIL_CACHE.get(claimId);
    if (cached) return cached;
  }

  const seeded = CLAIM_ADMIN_EMAILS[claimId] ?? [];
  const seededPrimary = seeded.map(sanitizeEmail).filter((value): value is string => Boolean(value))[0];
  if (seededPrimary) {
    if (claimId) CLAIM_ADMIN_EMAIL_CACHE.set(claimId, seededPrimary);
    return seededPrimary;
  }

  const discovered = await discoverAdminEmail(claim, adapter);
  if (discovered) {
    if (claimId) CLAIM_ADMIN_EMAIL_CACHE.set(claimId, discovered);
    return discovered;
  }

  const fallback = getConfiguredFallbackEmail();
  if (claimId) CLAIM_ADMIN_EMAIL_CACHE.set(claimId, fallback);
  return fallback;
}
