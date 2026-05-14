import { isSupabaseConfigured, supabase } from "./supabase";
import { catalogQueryIdsForCanonical, resolveCanonicalClaimId } from "./claimIdAliases";
import { getCachedClaimCatalog, upsertCachedClaimCatalog } from "./claimCatalog";
import type { ClaimCard } from "../types";

type ClaimCatalogRow = {
  claim_id: string;
  brand: string;
  title: string;
  country_code: "US" | "CA" | null;
  eligible_regions: string[] | null;
  status: "open" | "closing" | "closed" | null;
  deadline_date: string | null;
  amount_max_cents: number | null;
  payout_estimate_cents: number | null;
  proof_required: boolean | null;
  official_info_url: string | null;
  official_claim_url: string | null;
  mode_default: "auto" | "guided" | "track" | null;
};

function uniqueCanonicalClaimIds(claimIds: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of claimIds) {
    const id = resolveCanonicalClaimId(String(raw || "").trim());
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

function mapCatalogModeToClaimMode(value: ClaimCatalogRow["mode_default"]): ClaimCard["mode_default"] {
  if (value === "track") return "track_only";
  return "guided_webview";
}

function mapCatalogStatusToClaimStatus(value: ClaimCatalogRow["status"]): ClaimCard["status"] {
  return value === "closed" ? "closed" : "open";
}

function centsToDollars(value: number | null | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.round(value / 100);
}

export function mapCatalogRowToClaimCard(row: ClaimCatalogRow): ClaimCard {
  const payoutUpTo = centsToDollars(row.amount_max_cents) ?? centsToDollars(row.payout_estimate_cents);
  const officialInfoUrl = String(row.official_info_url || row.official_claim_url || "").trim();
  const officialClaimUrl = String(row.official_claim_url || row.official_info_url || "").trim();

  return {
    claim_id: resolveCanonicalClaimId(row.claim_id),
    brand: String(row.brand || "").trim() || "Settlement",
    title: String(row.title || "").trim() || row.claim_id,
    country_code: row.country_code ?? "US",
    eligible_regions: Array.isArray(row.eligible_regions) ? row.eligible_regions.filter(Boolean) : undefined,
    mode_default: mapCatalogModeToClaimMode(row.mode_default),
    status: mapCatalogStatusToClaimStatus(row.status),
    deadline_date: row.deadline_date ?? null,
    proof_required: Boolean(row.proof_required),
    official_info_url: officialInfoUrl,
    official_claim_url: officialClaimUrl,
    payout_up_to: payoutUpTo,
  };
}

export async function hydrateDiscoveryClaimsByIds(claimIds: string[]): Promise<ClaimCard[]> {
  const ids = uniqueCanonicalClaimIds(claimIds);
  if (ids.length === 0) return [];

  const localById = new Map(getCachedClaimCatalog().map((claim) => [claim.claim_id, claim] as const));
  const missingIds = ids.filter((id) => !localById.has(id));
  if (missingIds.length === 0) {
    return ids
      .map((claimId) => localById.get(claimId) ?? null)
      .filter((claim): claim is ClaimCard => Boolean(claim));
  }

  const remoteById = new Map<string, ClaimCard>();

  if (missingIds.length > 0 && isSupabaseConfigured) {
    const queryIds = Array.from(new Set(missingIds.flatMap((id) => catalogQueryIdsForCanonical(id))));
    const { data, error } = await supabase
      .from("claim_catalog")
      .select(
        "claim_id,brand,title,country_code,eligible_regions,status,deadline_date,amount_max_cents,payout_estimate_cents,proof_required,official_info_url,official_claim_url,mode_default",
      )
      .in("claim_id", queryIds);

    if (error) {
      throw new Error(error.message || "Failed to load discovery claims.");
    }

    for (const row of (data ?? []) as ClaimCatalogRow[]) {
      const card = mapCatalogRowToClaimCard(row);
      remoteById.set(card.claim_id, card);
    }

    if (remoteById.size > 0) {
      upsertCachedClaimCatalog(Array.from(remoteById.values()));
    }
  }

  return ids
    .map((claimId) => remoteById.get(claimId) ?? localById.get(claimId) ?? null)
    .filter((claim): claim is ClaimCard => Boolean(claim));
}
