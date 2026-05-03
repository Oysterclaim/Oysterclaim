import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ClaimCard } from "../types";

export type StoredBrowseSection = {
  key: string;
  title: string;
  claims: ClaimCard[];
  trackOnly?: boolean;
};

export type LocalClaimsSnapshot = {
  claims: {
    summaryValue: string;
    yourClaims: ClaimCard[];
    trackedClaims: ClaimCard[];
  };
  browse: {
    sections: StoredBrowseSection[];
  };
};

const STORAGE_KEY = "claimly_local_claims_snapshot_v1";

const EMPTY_SNAPSHOT: LocalClaimsSnapshot = {
  claims: {
    summaryValue: "$0.00",
    yourClaims: [],
    trackedClaims: [],
  },
  browse: {
    sections: [],
  },
};

let cachedLocalClaimsSnapshot: LocalClaimsSnapshot = EMPTY_SNAPSHOT;
let restorePromise: Promise<LocalClaimsSnapshot> | null = null;

function isClaimCardLike(value: unknown): value is ClaimCard {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Partial<ClaimCard>;
  return (
    typeof item.claim_id === "string" &&
    typeof item.brand === "string" &&
    typeof item.title === "string" &&
    typeof item.mode_default === "string" &&
    typeof item.status === "string" &&
    typeof item.official_info_url === "string" &&
    typeof item.official_claim_url === "string"
  );
}

function isStoredBrowseSectionLike(value: unknown): value is StoredBrowseSection {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Partial<StoredBrowseSection>;
  return (
    typeof item.key === "string" &&
    typeof item.title === "string" &&
    Array.isArray(item.claims) &&
    item.claims.every(isClaimCardLike)
  );
}

function normalizeSnapshot(value: unknown): LocalClaimsSnapshot {
  if (!value || typeof value !== "object" || Array.isArray(value)) return EMPTY_SNAPSHOT;
  const raw = value as Partial<LocalClaimsSnapshot>;
  const claims = raw.claims;
  const browse = raw.browse;
  return {
    claims: {
      summaryValue:
        claims && typeof claims.summaryValue === "string" && claims.summaryValue.trim()
          ? claims.summaryValue
          : EMPTY_SNAPSHOT.claims.summaryValue,
      yourClaims:
        claims && Array.isArray(claims.yourClaims) ? claims.yourClaims.filter(isClaimCardLike).map((claim) => ({ ...claim })) : [],
      trackedClaims:
        claims && Array.isArray(claims.trackedClaims)
          ? claims.trackedClaims.filter(isClaimCardLike).map((claim) => ({ ...claim }))
          : [],
    },
    browse: {
      sections:
        browse && Array.isArray(browse.sections)
          ? browse.sections
              .filter(isStoredBrowseSectionLike)
              .map((section) => ({ ...section, claims: section.claims.map((claim) => ({ ...claim })) }))
          : [],
    },
  };
}

export function getCachedLocalClaimsSnapshot(): LocalClaimsSnapshot {
  return cachedLocalClaimsSnapshot;
}

export async function restoreLocalClaimsSnapshot(): Promise<LocalClaimsSnapshot> {
  if (restorePromise) return restorePromise;

  restorePromise = (async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (!raw) {
        cachedLocalClaimsSnapshot = EMPTY_SNAPSHOT;
        return cachedLocalClaimsSnapshot;
      }
      cachedLocalClaimsSnapshot = normalizeSnapshot(JSON.parse(raw));
      return cachedLocalClaimsSnapshot;
    } catch {
      cachedLocalClaimsSnapshot = EMPTY_SNAPSHOT;
      return cachedLocalClaimsSnapshot;
    } finally {
      restorePromise = null;
    }
  })();

  return restorePromise;
}

export async function updateLocalClaimsSnapshot(next: Partial<LocalClaimsSnapshot>): Promise<LocalClaimsSnapshot> {
  cachedLocalClaimsSnapshot = {
    claims: {
      ...cachedLocalClaimsSnapshot.claims,
      ...next.claims,
    },
    browse: {
      ...cachedLocalClaimsSnapshot.browse,
      ...next.browse,
    },
  };
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(cachedLocalClaimsSnapshot));
  return cachedLocalClaimsSnapshot;
}
