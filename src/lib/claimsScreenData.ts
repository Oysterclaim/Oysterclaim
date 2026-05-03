import { hydrateDiscoveryClaimsByIds } from "./discoveryClaims";
import { readHiddenYourClaimIds } from "../storage/claimsUi";
import { readOnboardingBrandSelections } from "../storage/onboarding";
import { readProfile } from "../storage/profile";
import { readQueueState } from "../storage/queue";
import { readUserClaimCandidates } from "../storage/userClaimCandidates";
import type { ClaimCard, UserClaimCandidate } from "../types";

export type ClaimsScreenDataCache = {
  loaded: boolean;
  lastLoadedAt: number;
  queueKey: string;
  profileCountry: string;
  brandSelections: string[];
  profileRegion: string;
  profileCity: string;
  hiddenClaimIds: string[];
  candidateClaims: ClaimCard[];
  candidateRecords: UserClaimCandidate[];
  hydratedQueueClaims: ClaimCard[];
};

const EMPTY_CLAIMS_SCREEN_DATA: ClaimsScreenDataCache = {
  loaded: false,
  lastLoadedAt: 0,
  queueKey: "",
  profileCountry: "US",
  brandSelections: [],
  profileRegion: "",
  profileCity: "",
  hiddenClaimIds: [],
  candidateClaims: [],
  candidateRecords: [],
  hydratedQueueClaims: [],
};

let cachedClaimsScreenData: ClaimsScreenDataCache = EMPTY_CLAIMS_SCREEN_DATA;
let inFlightClaimsScreenDataLoad: Promise<ClaimsScreenDataCache> | null = null;

function getQueueKey(queueIds?: string[]): string {
  return Array.isArray(queueIds) ? queueIds.join("|") : "";
}

function normalizeProfileCountry(value: unknown): "US" | "CA" {
  return String(value || "US").trim().toUpperCase() === "CA" ? "CA" : "US";
}

function applyClaimsScreenData(value: ClaimsScreenDataCache): ClaimsScreenDataCache {
  cachedClaimsScreenData = value;
  return cachedClaimsScreenData;
}

export function getCachedClaimsScreenData(): ClaimsScreenDataCache {
  return cachedClaimsScreenData;
}

export function resetClaimsScreenDataCache(): ClaimsScreenDataCache {
  cachedClaimsScreenData = EMPTY_CLAIMS_SCREEN_DATA;
  return cachedClaimsScreenData;
}

export function shouldRefreshClaimsScreenData(options?: { queueIds?: string[]; force?: boolean }): boolean {
  if (options?.force) return true;
  if (!cachedClaimsScreenData.loaded) return true;
  const nextQueueKey = getQueueKey(options?.queueIds);
  if (cachedClaimsScreenData.queueKey !== nextQueueKey) return true;
  return false;
}

export async function loadClaimsScreenData(queueIds?: string[]): Promise<ClaimsScreenDataCache> {
  if (inFlightClaimsScreenDataLoad) return inFlightClaimsScreenDataLoad;

  inFlightClaimsScreenDataLoad = (async () => {
    try {
      const resolvedQueueIds = Array.isArray(queueIds) ? queueIds : (await readQueueState()).ids;
      const [brandSelections, profile, hiddenClaimIds, candidateRecords] = await Promise.all([
        readOnboardingBrandSelections(),
        readProfile(),
        readHiddenYourClaimIds(),
        readUserClaimCandidates(),
      ]);

      const candidateIds = candidateRecords
        .filter(
          (candidate) =>
            candidate.confidence_tier === "confirmed" ||
            candidate.confidence_tier === "likely" ||
            candidate.confidence_tier === "watchlist",
        )
        .filter((candidate) => !candidate.is_hidden_in_your_claims)
        .map((candidate) => candidate.claim_id);

      const [hydratedQueueClaims, hydratedCandidateClaims] = await Promise.all([
        hydrateDiscoveryClaimsByIds(resolvedQueueIds),
        hydrateDiscoveryClaimsByIds(candidateIds),
      ]);

      return applyClaimsScreenData({
        loaded: true,
        lastLoadedAt: Date.now(),
        queueKey: getQueueKey(resolvedQueueIds),
        profileCountry: normalizeProfileCountry(profile.country),
        brandSelections,
        profileRegion: String(profile.region || "").trim(),
        profileCity: String(profile.city || "").trim(),
        hiddenClaimIds,
        candidateClaims: hydratedCandidateClaims,
        candidateRecords,
        hydratedQueueClaims,
      });
    } catch {
      return applyClaimsScreenData({
        loaded: true,
        lastLoadedAt: Date.now(),
        queueKey: getQueueKey(queueIds),
        profileCountry: "US",
        brandSelections: [],
        profileRegion: "",
        profileCity: "",
        hiddenClaimIds: [],
        candidateClaims: [],
        candidateRecords: [],
        hydratedQueueClaims: [],
      });
    }
  })();

  try {
    return await inFlightClaimsScreenDataLoad;
  } finally {
    inFlightClaimsScreenDataLoad = null;
  }
}

export async function prewarmClaimsScreenData(): Promise<void> {
  await loadClaimsScreenData();
}
