import type { Adapter } from "./adapters/types";
import type { ClaimCard } from "../types";

/** Shared with native `WebViewRunnerScreen` — hosts often used by settlement administrators. */
export const GENERIC_COMMON_SETTLEMENT_HOSTS = [
  "claims-administrator.com",
  "forms.ksacms.com",
  "kccsecure.com",
  "veritaconnect.com",
];

export function getHostname(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

export function toBaseDomain(host: string): string {
  const normalized = String(host || "")
    .trim()
    .toLowerCase();
  if (!normalized) return "";
  const parts = normalized.split(".").filter(Boolean);
  if (parts.length < 2) return normalized;
  return `${parts[parts.length - 2]}.${parts[parts.length - 1]}`;
}

function uniqueHosts(values: string[]): string[] {
  const out: string[] = [];
  for (const raw of values) {
    const host = String(raw || "")
      .trim()
      .toLowerCase();
    if (!host) continue;
    if (!out.includes(host)) out.push(host);
  }
  return out;
}

export function buildGenericAdapterForClaim(claim: ClaimCard): Adapter {
  const infoHost = getHostname(claim.official_info_url);
  const claimHost = getHostname(claim.official_claim_url);
  const hosts = uniqueHosts([
    infoHost,
    claimHost,
    toBaseDomain(infoHost),
    toBaseDomain(claimHost),
    ...GENERIC_COMMON_SETTLEMENT_HOSTS,
  ]);
  const matchPatterns = uniqueHosts([infoHost, claimHost]);

  return {
    claim_id: claim.claim_id,
    mode: claim.mode_default,
    version: "generic-smart-v1",
    status: "draft",
    urls: {
      landing_url: claim.official_info_url,
      start_url: claim.official_claim_url || claim.official_info_url,
      claim_form_url: claim.official_claim_url,
    },
    allowlist: {
      allowed_hosts: hosts,
    },
    requirements: {
      required_secrets: [],
      recommended_docs: [],
    },
    steps: [
      {
        id: "generic_claim_flow",
        label: "Smart Prefill",
        match: {
          url_contains: matchPatterns.length > 0 ? matchPatterns : ["http"],
        },
        instructions: [
          "Smart prefill is on for common fields (name, address, email, phone).",
          "Review everything before final submit on the official page.",
        ],
        prefill_actions: [],
      },
    ],
    completion: {
      type: "user_confirmed_submit",
    },
  };
}

export function chooseInitialUrl(adapter: Adapter): string {
  const claimFormUrl = String(adapter.urls.claim_form_url || "").trim();
  if (claimFormUrl) return claimFormUrl;

  const start = adapter.urls.start_url;
  const landing = adapter.urls.landing_url;
  if (start && start.trim().length > 0) return start;
  return landing;
}

export function uniqueUrls(values: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of values) {
    const normalized = String(raw || "").trim();
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    out.push(normalized);
  }
  return out;
}

export function buildFallbackUrlCandidates(
  adapter: Adapter,
  claim: ClaimCard | null | undefined,
): string[] {
  return uniqueUrls(
    [
      adapter.urls.claim_form_url,
      adapter.urls.start_url,
      adapter.urls.portal_url,
      adapter.urls.landing_url,
      adapter.urls.docs_url,
      adapter.urls.faq_url,
      claim?.official_claim_url,
      claim?.official_info_url,
      claim?.id_requirements?.no_notice_path_url,
    ]
      .map((value) => String(value || "").trim())
      .filter(Boolean),
  ).filter((value) => value.startsWith("http"));
}
