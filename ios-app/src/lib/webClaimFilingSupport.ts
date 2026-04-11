import { Platform } from "react-native";
import raw from "../data/webClaimFilingSupport.json";
import { hasRunnableClaimForm } from "./claims";
import { isWebClaimProxyEnabled } from "./web/webClaimProxy";
import type { ClaimCard } from "../types";

export type IframeEmbedHint = "likely" | "unlikely" | "unknown";

export type WebClaimFilingEntry = {
  iframeEmbed: IframeEmbedHint;
  /** GET query prefill: needs per-site research; "none" = no ? on entry URL */
  queryPrefill: "none" | "unknown";
  urlHasQueryString: boolean;
  auditedUrl: string;
  httpStatus?: number;
  notes?: string;
  checkedAt?: string;
  error?: string;
};

export type WebClaimFilingRegistry = {
  version: number;
  description?: string;
  generatedBy?: string;
  claims: Record<string, WebClaimFilingEntry>;
};

const registry = raw as WebClaimFilingRegistry;

/** True when audit says iframe is likely and the probe wasn’t 401/403 (WAF). */
export function isClaimIframeLikelyOnWeb(claimId: string): boolean {
  const e = registry.claims[String(claimId || "").trim()];
  if (!e || e.iframeEmbed !== "likely") return false;
  if (e.httpStatus === 403 || e.httpStatus === 401) return false;
  return true;
}

export function isClaimInlineFilingSupportedOnWeb(claim: Pick<ClaimCard, "claim_id" | "official_claim_url">): boolean {
  if (Platform.OS !== "web") return true;
  if (!hasRunnableClaimForm(claim)) return false;

  const entry = registry.claims[String(claim.claim_id || "").trim()];
  if (!entry) return !isWebClaimProxyEnabled();
  if (entry.httpStatus === 403 || entry.httpStatus === 401) return false;
  if (isWebClaimProxyEnabled()) return true;
  return entry.iframeEmbed === "likely";
}

export function filterClaimsForInlineWebFiling(claims: readonly ClaimCard[]): ClaimCard[] {
  if (Platform.OS !== "web") return [...claims];
  return claims.filter((claim) => isClaimInlineFilingSupportedOnWeb(claim));
}

/**
 * Web discovery lists: if at least one claim in `claims` is iframe-likely, keep only those.
 * If none qualify (or not web), return claims unchanged.
 */
export function filterClaimsForWebIframeIfAny(claims: readonly ClaimCard[]): ClaimCard[] {
  if (Platform.OS !== "web") return [...claims];
  const likely = claims.filter((c) => isClaimIframeLikelyOnWeb(c.claim_id));
  return likely.length > 0 ? likely : [...claims];
}

/**
 * Registry entry from `npm run audit:web-claims`, optionally merged with catalog `official_claim_url`
 * (e.g. ksacms URLs with `?form-version=`) for query-string hints.
 */
export function getWebClaimFilingSupport(claimId: string, claimCard?: ClaimCard | null): WebClaimFilingEntry | null {
  const id = String(claimId || "").trim();
  if (!id) return null;
  const base = registry.claims[id];
  if (!base) return null;
  const catalogUrl = String(claimCard?.official_claim_url || "").trim();
  if (catalogUrl.includes("?")) {
    return {
      ...base,
      urlHasQueryString: true,
      queryPrefill: base.queryPrefill === "none" ? "unknown" : base.queryPrefill,
      notes: [base.notes, "Catalog official_claim_url includes query params (not profile-filled automatically)."]
        .filter(Boolean)
        .join(" "),
    };
  }
  return base;
}

/** Short label for UI chips */
export function webFilingEmbedLabel(entry: WebClaimFilingEntry | null): string {
  if (!entry) return "Web filing: not audited";
  const query = entry.urlHasQueryString ? " Entry URL has query params (prefill-by-URL not wired yet)." : "";
  if (entry.httpStatus === 403 || entry.httpStatus === 401) {
    return "Web check: blocked (403/401) — use new tab or app." + query;
  }
  if (entry.iframeEmbed === "likely") return "Embedded form: often works." + query;
  if (entry.iframeEmbed === "unlikely") return "Embedded form: often blocked — prefer new tab." + query;
  return "Embedded form: unknown — try or use new tab." + query;
}
