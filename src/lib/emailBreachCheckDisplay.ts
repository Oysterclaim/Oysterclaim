import type { ClaimCard, UserClaimCandidate, UserWatchItem } from "../types";
import { formatClaimUpTo } from "./claims";
import type { HibpPreviewBreach } from "./hibpDiscovery";

export type EmailCheckUiState = "live_claims" | "watching" | "nothing_strong_yet";

export function buildLogoCandidates(domain: string | null | undefined): string[] {
  const normalized = String(domain || "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/.*$/, "");
  if (!normalized) return [];
  return Array.from(
    new Set([
      `https://logo.clearbit.com/${normalized}`,
      `https://www.google.com/s2/favicons?domain=${encodeURIComponent(normalized)}&sz=128`,
      `https://icons.duckduckgo.com/ip3/${normalized}.ico`,
    ]),
  );
}

export function formatMonthYear(value: string | null | undefined): string | null {
  const raw = String(value || "").trim();
  if (!raw) return null;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric" }).format(parsed);
}

export function cleanWatchNote(value: string | null | undefined): string {
  return String(value || "")
    .replace(/^we found a relevant breach\.\s*/i, "")
    .replace("We'll notify you", "We can notify you")
    .trim();
}

function normalizeBreachKey(b: HibpPreviewBreach): string {
  return String(b.name || b.title || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

function breachDisplayScore(b: HibpPreviewBreach): number {
  const canLogo = buildLogoCandidates(b.domain).length > 0;
  const hasDate = Boolean(String(b.breachDate || "").trim());
  return (canLogo ? 100 : 0) + (hasDate ? 10 : 0);
}

export function dedupeBreachesForDisplay(breaches: HibpPreviewBreach[]): HibpPreviewBreach[] {
  const bestByKey = new Map<string, HibpPreviewBreach>();
  for (const b of breaches) {
    const k = normalizeBreachKey(b);
    if (!k) continue;
    const existing = bestByKey.get(k);
    if (!existing || breachDisplayScore(b) > breachDisplayScore(existing)) {
      bestByKey.set(k, b);
    }
  }
  const values = [...bestByKey.values()];
  values.sort((a, b) => {
    const aCan = buildLogoCandidates(a.domain).length > 0;
    const bCan = buildLogoCandidates(b.domain).length > 0;
    if (aCan !== bCan) return aCan ? -1 : 1;
    const sa = breachDisplayScore(a);
    const sb = breachDisplayScore(b);
    if (sa !== sb) return sb - sa;
    const aKey = String(a.title || a.name || "").toLowerCase();
    const bKey = String(b.title || b.name || "").toLowerCase();
    if (aKey !== bKey) return aKey.localeCompare(bKey);
    return String(a.breachDate || "").localeCompare(String(b.breachDate || ""));
  });
  return values;
}

export function prettyClaimId(claimId: string): string {
  const withoutHash = claimId.replace(/-[a-f0-9]{8,}$/i, "");
  return withoutHash
    .split("-")
    .filter(Boolean)
    .map((chunk) => chunk.charAt(0).toUpperCase() + chunk.slice(1))
    .join(" ");
}

export function mapFilingHint(claim: ClaimCard | undefined): string | null {
  if (!claim) return null;
  const registry = claim.id_requirements;
  if (registry?.requires_notice_id && claim.proof_required) return "May need notice and proof";
  if (registry?.requires_notice_id) return "May need notice";
  if (claim.proof_required) return "Proof may help";
  return "Opens in Oyster";
}

export type LiveClaimDisplayRow = {
  claimId: string;
  claim: ClaimCard | null;
  title: string;
  valueLabel: string;
  filingHint: string | null;
};

export function buildLiveClaimDisplayRows(
  candidates: UserClaimCandidate[],
  catalog: ClaimCard[],
): LiveClaimDisplayRow[] {
  const byId = new Map(catalog.map((c) => [c.claim_id, c] as const));
  const seen = new Set<string>();
  const rows: LiveClaimDisplayRow[] = [];
  for (const c of candidates) {
    const claimId = String(c.claim_id || "").trim();
    if (!claimId || seen.has(claimId)) continue;
    seen.add(claimId);
    const claim = byId.get(claimId) ?? null;
    const title = claim?.title?.trim() || prettyClaimId(claimId);
    const valueLabel = claim ? formatClaimUpTo(claim.payout_up_to) : "";
    rows.push({
      claimId,
      claim,
      title,
      valueLabel: valueLabel.trim() ? valueLabel : "—",
      filingHint: mapFilingHint(claim ?? undefined),
    });
  }
  return rows;
}

export function computeEmailCheckUiState(args: {
  liveClaimCount: number;
  breachCount: number;
  watchItemCount: number;
}): EmailCheckUiState {
  if (args.liveClaimCount > 0) return "live_claims";
  if (args.breachCount + args.watchItemCount > 0) return "watching";
  return "nothing_strong_yet";
}

export function watchLogoCandidates(item: UserWatchItem): string[] {
  const fromDomain = buildLogoCandidates(item.breach_domain ?? null);
  if (fromDomain.length) return fromDomain;
  return buildLogoCandidates(item.breach_name.replace(/\s+/g, "").toLowerCase() + ".com");
}
