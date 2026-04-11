import { useEffect, useMemo, useState } from "react";
import { TOP20_CLAIMS } from "../data/top20Claims";
import { resolveCanonicalClaimId } from "./claimIdAliases";
import { supabase } from "./supabase";
import type { ClaimCard } from "../types";

type ClaimCatalogRow = {
  claim_id: string;
  brand: string | null;
  title: string | null;
  country_code: "US" | "CA" | null;
  eligible_regions: string[] | null;
  status: "open" | "closing" | "closed" | null;
  deadline_date: string | null;
  amount_max_cents: number | null;
  payout_estimate_cents: number | null;
  payout_estimate_start_date?: string | null;
  payout_estimate_end_date?: string | null;
  proof_required: boolean | null;
  official_info_url: string | null;
  official_claim_url: string | null;
  mode_default: "auto" | "guided" | "track" | null;
};

let cachedClaims: ClaimCard[] = TOP20_CLAIMS;
let hasLoadedRemoteClaims = false;
let inFlightLoad: Promise<ClaimCard[]> | null = null;
const listeners = new Set<(claims: ClaimCard[]) => void>();

function uniqueClaimIds(claims: ClaimCard[]): ClaimCard[] {
  const byId = new Map<string, ClaimCard>();
  for (const claim of claims) {
    byId.set(claim.claim_id, claim);
  }
  return Array.from(byId.values());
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

function mapCatalogRowToClaimCard(row: ClaimCatalogRow): ClaimCard | null {
  const claimId = String(row.claim_id || "").trim();
  if (!claimId) return null;

  const officialInfoUrl = String(row.official_info_url || row.official_claim_url || "").trim();
  const officialClaimUrl = String(row.official_claim_url || row.official_info_url || "").trim();
  if (!officialInfoUrl || !officialClaimUrl) return null;

  return {
    claim_id: resolveCanonicalClaimId(claimId),
    brand: String(row.brand || "").trim() || "Settlement",
    title: String(row.title || "").trim() || claimId,
    country_code: row.country_code ?? "US",
    eligible_regions: Array.isArray(row.eligible_regions) ? row.eligible_regions.filter(Boolean) : undefined,
    mode_default: mapCatalogModeToClaimMode(row.mode_default),
    status: mapCatalogStatusToClaimStatus(row.status),
    deadline_date: row.deadline_date ?? null,
    proof_required: Boolean(row.proof_required),
    official_info_url: officialInfoUrl,
    official_claim_url: officialClaimUrl,
    payout_up_to: centsToDollars(row.amount_max_cents) ?? centsToDollars(row.payout_estimate_cents),
    payout_estimate_start_date: row.payout_estimate_start_date ?? null,
    payout_estimate_end_date: row.payout_estimate_end_date ?? null,
  };
}

function emitClaims(nextClaims: ClaimCard[]) {
  cachedClaims = uniqueClaimIds(nextClaims);
  hasLoadedRemoteClaims = true;
  for (const listener of listeners) {
    listener(cachedClaims);
  }
}

export function getCachedClaimCatalog(): ClaimCard[] {
  return cachedClaims;
}

export async function loadClaimCatalog(): Promise<ClaimCard[]> {
  if (inFlightLoad) return inFlightLoad;

  inFlightLoad = (async () => {
    const localById = new Map(TOP20_CLAIMS.map((claim) => [claim.claim_id, claim] as const));

    const { data, error } = await supabase
      .from("claim_catalog")
      .select(
        "claim_id,brand,title,country_code,eligible_regions,status,deadline_date,amount_max_cents,payout_estimate_cents,payout_estimate_start_date,payout_estimate_end_date,proof_required,official_info_url,official_claim_url,mode_default",
      )
      .order("deadline_date", { ascending: true, nullsFirst: false });

    if (error) {
      if (!hasLoadedRemoteClaims) {
        emitClaims(TOP20_CLAIMS);
      }
      throw new Error(error.message || "Failed to load claim catalog.");
    }

    for (const row of (data ?? []) as ClaimCatalogRow[]) {
      const mapped = mapCatalogRowToClaimCard(row);
      if (!mapped) continue;
      const prev = localById.get(mapped.claim_id);
      localById.set(mapped.claim_id, {
        ...prev,
        ...mapped,
        payout_estimate_start_date:
          mapped.payout_estimate_start_date ?? prev?.payout_estimate_start_date ?? null,
        payout_estimate_end_date:
          mapped.payout_estimate_end_date ?? prev?.payout_estimate_end_date ?? null,
      });
    }

    const merged = Array.from(localById.values());
    emitClaims(merged);
    return merged;
  })();

  try {
    return await inFlightLoad;
  } finally {
    inFlightLoad = null;
  }
}

export function subscribeClaimCatalog(listener: (claims: ClaimCard[]) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useClaimCatalog() {
  const [claims, setClaims] = useState<ClaimCard[]>(getCachedClaimCatalog());
  const [loading, setLoading] = useState(!hasLoadedRemoteClaims);

  useEffect(() => {
    const unsubscribe = subscribeClaimCatalog((nextClaims) => {
      setClaims(nextClaims);
      setLoading(false);
    });

    void loadClaimCatalog()
      .then((nextClaims) => {
        setClaims(nextClaims);
        setLoading(false);
      })
      .catch(() => {
        setClaims(getCachedClaimCatalog());
        setLoading(false);
      });

    return unsubscribe;
  }, []);

  const claimById = useMemo(() => new Map(claims.map((claim) => [claim.claim_id, claim] as const)), [claims]);

  return { claims, claimById, loading };
}
