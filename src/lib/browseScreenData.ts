import { hydrateDiscoveryClaimsByIds } from "./discoveryClaims";
import { readProfile } from "../storage/profile";
import { readQueueState } from "../storage/queue";
import type { ClaimCard } from "../types";

export type BrowseScreenDataCache = {
  loaded: boolean;
  lastLoadedAt: number;
  queueKey: string;
  profileCountry: string;
  profileRegion: string;
  profileCity: string;
  hydratedQueueClaims: ClaimCard[];
};

const EMPTY_BROWSE_SCREEN_DATA: BrowseScreenDataCache = {
  loaded: false,
  lastLoadedAt: 0,
  queueKey: "",
  profileCountry: "US",
  profileRegion: "",
  profileCity: "",
  hydratedQueueClaims: [],
};

let cachedBrowseScreenData: BrowseScreenDataCache = EMPTY_BROWSE_SCREEN_DATA;
let inFlightBrowseScreenDataLoad: Promise<BrowseScreenDataCache> | null = null;

function getQueueKey(queueIds?: string[]): string {
  return Array.isArray(queueIds) ? queueIds.join("|") : "";
}

function normalizeProfileCountry(value: unknown): "US" | "CA" {
  return String(value || "US").trim().toUpperCase() === "CA" ? "CA" : "US";
}

function applyBrowseScreenData(value: BrowseScreenDataCache): BrowseScreenDataCache {
  cachedBrowseScreenData = value;
  return cachedBrowseScreenData;
}

export function getCachedBrowseScreenData(): BrowseScreenDataCache {
  return cachedBrowseScreenData;
}

export function resetBrowseScreenDataCache(): BrowseScreenDataCache {
  cachedBrowseScreenData = EMPTY_BROWSE_SCREEN_DATA;
  return cachedBrowseScreenData;
}

export function shouldRefreshBrowseScreenData(options?: { queueIds?: string[]; force?: boolean }): boolean {
  if (options?.force) return true;
  if (!cachedBrowseScreenData.loaded) return true;
  const nextQueueKey = getQueueKey(options?.queueIds);
  if (cachedBrowseScreenData.queueKey !== nextQueueKey) return true;
  return false;
}

export async function loadBrowseScreenData(queueIds?: string[]): Promise<BrowseScreenDataCache> {
  if (inFlightBrowseScreenDataLoad) return inFlightBrowseScreenDataLoad;

  inFlightBrowseScreenDataLoad = (async () => {
    try {
      const resolvedQueueIds = Array.isArray(queueIds) ? queueIds : (await readQueueState()).ids;
      const profile = await readProfile();
      const hydratedQueueClaims = await hydrateDiscoveryClaimsByIds(resolvedQueueIds);

      return applyBrowseScreenData({
        loaded: true,
        lastLoadedAt: Date.now(),
        queueKey: getQueueKey(resolvedQueueIds),
        profileCountry: normalizeProfileCountry(profile.country),
        profileRegion: String(profile.region || "").trim(),
        profileCity: String(profile.city || "").trim(),
        hydratedQueueClaims,
      });
    } catch {
      return applyBrowseScreenData({
        loaded: true,
        lastLoadedAt: Date.now(),
        queueKey: getQueueKey(queueIds),
        profileCountry: "US",
        profileRegion: "",
        profileCity: "",
        hydratedQueueClaims: [],
      });
    }
  })();

  try {
    return await inFlightBrowseScreenDataLoad;
  } finally {
    inFlightBrowseScreenDataLoad = null;
  }
}

export async function prewarmBrowseScreenData(): Promise<void> {
  await loadBrowseScreenData();
}
