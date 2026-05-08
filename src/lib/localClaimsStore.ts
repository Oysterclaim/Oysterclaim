import { useEffect, useState } from "react";
import { claimMatchesOnboardingBrand } from "../data/onboardingQuizBrands";
import { getCachedClaimCatalog, syncClaimCatalogFromRemote } from "./claimCatalog";
import { getCachedLocalClaimsSnapshot, restoreLocalClaimsSnapshot, type StoredBrowseSection, updateLocalClaimsSnapshot } from "./localClaimsSnapshot";
import { getCachedBrowseScreenData, loadBrowseScreenData } from "./browseScreenData";
import { getCachedClaimsScreenData, loadClaimsScreenData } from "./claimsScreenData";
import {
  dedupeClaimsById,
  filterClaimsForDiscoveryCatalog,
  hasRunnableClaimForm,
  isClaimCatalogClosed,
  matchesClaimCountry,
  shouldShowClaimForProfileLocation,
  sortClaimsByBrandPriority,
} from "./claims";
import { readQueueState } from "../storage/queue";
import type { ClaimCard, UserClaimCandidate } from "../types";

export type LocalClaimsStoreState = {
  loaded: boolean;
  profileCountry: string;
  claimsSummaryValue: string;
  yourClaims: ClaimCard[];
  trackedClaims: ClaimCard[];
  browseSections: StoredBrowseSection[];
  candidateRecords: UserClaimCandidate[];
};

const EMPTY_STORE_STATE: LocalClaimsStoreState = {
  loaded: false,
  profileCountry: "US",
  claimsSummaryValue: getCachedLocalClaimsSnapshot().claims.summaryValue,
  yourClaims: getCachedLocalClaimsSnapshot().claims.yourClaims,
  trackedClaims: getCachedLocalClaimsSnapshot().claims.trackedClaims,
  browseSections: getCachedLocalClaimsSnapshot().browse.sections,
  candidateRecords: [],
};

let cachedLocalClaimsStoreState: LocalClaimsStoreState = EMPTY_STORE_STATE;
let inFlightLocalClaimsStoreRefresh: Promise<LocalClaimsStoreState> | null = null;
const listeners = new Set<(state: LocalClaimsStoreState) => void>();

function emitLocalClaimsStore(next: LocalClaimsStoreState): LocalClaimsStoreState {
  cachedLocalClaimsStoreState = next;
  for (const listener of listeners) {
    listener(cachedLocalClaimsStoreState);
  }
  return cachedLocalClaimsStoreState;
}

function getBrowseCategory(claim: ClaimCard): string {
  const brand = claim.brand.toLowerCase();
  const title = claim.title.toLowerCase();

  if (
    brand.includes("canadian armed forces") ||
    title.includes("federal indian hospitals") ||
    title.includes("deaf schools") ||
    title.includes("nadon")
  ) {
    return "institutions";
  }

  if (
    brand.includes("amazon") ||
    brand.includes("apple") ||
    brand.includes("google") ||
    brand.includes("facebook") ||
    brand.includes("robinhood") ||
    brand.includes("new york times") ||
    brand.includes("doordash") ||
    brand.includes("siriusxm") ||
    brand.includes("tinder") ||
    brand.includes("los angeles times") ||
    brand.includes("target") ||
    brand.includes("grubhub")
  ) {
    return "big-brands";
  }

  if (
    brand.includes("toyota") ||
    brand.includes("ford") ||
    brand.includes("hyundai") ||
    brand.includes("kia") ||
    title.includes("vehicle") ||
    title.includes("transmission") ||
    title.includes("airbag")
  ) {
    return "auto";
  }

  if (
    brand.includes("wells fargo") ||
    brand.includes("capital one") ||
    brand.includes("westlake") ||
    brand.includes("pacific life") ||
    brand.includes("visa") ||
    brand.includes("mastercard") ||
    title.includes("securities") ||
    title.includes("billing") ||
    title.includes("credit") ||
    title.includes("insurance") ||
    title.includes("fees")
  ) {
    return "money";
  }

  if (
    brand.includes("kaiser") ||
    brand.includes("aetna") ||
    brand.includes("gryphon healthcare") ||
    brand.includes("pharmerica") ||
    brand.includes("mclaren health care") ||
    brand.includes("legacy health") ||
    brand.includes("northwell health") ||
    title.includes("health") ||
    title.includes("medical") ||
    title.includes("coverage") ||
    title.includes("infertility")
  ) {
    return "health";
  }

  if (
    brand.includes("23andme") ||
    brand.includes("justplay") ||
    brand.includes("ideal image") ||
    title.includes("privacy") ||
    title.includes("tracking") ||
    title.includes("pixel") ||
    title.includes("biometric")
  ) {
    return "privacy";
  }

  if (
    brand.includes("granite") ||
    brand.includes("panda express") ||
    brand.includes("norton") ||
    brand.includes("hopskipdrive") ||
    brand.includes("lockton") ||
    brand.includes("lee enterprises") ||
    brand.includes("capital health") ||
    brand.includes("geisinger") ||
    brand.includes("hackerone") ||
    brand.includes("everest") ||
    brand.includes("cathay bank") ||
    brand.includes("uprise") ||
    title.includes("data breach") ||
    title.includes("data incident")
  ) {
    return "breaches";
  }

  if (
    brand.includes("keurig") ||
    brand.includes("black diamond") ||
    brand.includes("pieps") ||
    brand.includes("balance of nature") ||
    brand.includes("joint juice") ||
    brand.includes("revitalash") ||
    brand.includes("belkin") ||
    brand.includes("michael kors") ||
    brand.includes("dollar general") ||
    brand.includes("hefty") ||
    brand.includes("kittles") ||
    brand.includes("g.skill") ||
    title.includes("supplement") ||
    title.includes("pricing") ||
    title.includes("false advertising") ||
    title.includes("furnishings")
  ) {
    return "shopping";
  }

  if (
    title.includes("wage") ||
    title.includes("worker") ||
    title.includes("driver") ||
    title.includes("restaurant") ||
    title.includes("consumer") ||
    title.includes("title insurance") ||
    title.includes("casino") ||
    title.includes("match access")
  ) {
    return "services";
  }

  return "more";
}

function buildBrowseSections(browseClaims: ClaimCard[], trackedSectionClaims: ClaimCard[]): StoredBrowseSection[] {
  const grouped = new Map<string, ClaimCard[]>();
  for (const claim of browseClaims) {
    const key = getBrowseCategory(claim);
    const existing = grouped.get(key) ?? [];
    existing.push(claim);
    grouped.set(key, existing);
  }

  const sections: StoredBrowseSection[] = [];
  const orderedDefinitions: Array<Pick<StoredBrowseSection, "key" | "title">> = [
    { key: "big-brands", title: "Big brands" },
    { key: "money", title: "Money & subscriptions" },
    { key: "auto", title: "Auto & travel" },
    { key: "health", title: "Health & insurance" },
    { key: "privacy", title: "Privacy & tracking" },
    { key: "breaches", title: "Data breaches" },
    { key: "shopping", title: "Shopping & products" },
    { key: "services", title: "Services & fees" },
    { key: "institutions", title: "Institutions & redress" },
    { key: "more", title: "More claims" },
  ];

  for (const definition of orderedDefinitions) {
    const claims = grouped.get(definition.key) ?? [];
    if (claims.length === 0) continue;
    sections.push({ ...definition, claims });
  }

  if (trackedSectionClaims.length > 0) {
    sections.push({
      key: "tracked",
      title: "Track only",
      claims: trackedSectionClaims,
      trackOnly: true,
    });
  }

  return sections;
}

function deriveLocalClaimsStoreState(queueState: { ids: string[]; statusById?: Record<string, string | undefined> }): LocalClaimsStoreState {
  const claimCatalog = getCachedClaimCatalog();
  const claimsData = getCachedClaimsScreenData();
  const browseData = getCachedBrowseScreenData();
  const queueIds = Array.isArray(queueState.ids) ? queueState.ids : [];
  const statusById = (queueState.statusById && typeof queueState.statusById === "object") ? queueState.statusById : {};

  const openClaims = filterClaimsForDiscoveryCatalog(claimCatalog).filter((claim) =>
    matchesClaimCountry(claim, claimsData.profileCountry) &&
    shouldShowClaimForProfileLocation(claim, claimsData.profileRegion, claimsData.profileCity),
  );

  const claimById = new Map<string, ClaimCard>();
  for (const claim of sortClaimsByBrandPriority(openClaims)) claimById.set(claim.claim_id, claim);
  for (const claim of claimsData.hydratedQueueClaims) claimById.set(claim.claim_id, claim);

  const queueClaims: ClaimCard[] = [];
  const queuedOnlyClaims: ClaimCard[] = [];
  for (const id of queueIds) {
    const claim = claimById.get(id);
    if (claim) queueClaims.push(claim);
    const status = String(statusById[id] ?? "queued");
    if (status === "queued" && claim) queuedOnlyClaims.push(claim);
  }

  // Claims tab should only show items the user is still actively filing/tracking (status=queued).
  // Submitted/paid claims belong in `MyClaims` lifecycle.
  const formReadyClaims = dedupeClaimsById(sortClaimsByBrandPriority(queuedOnlyClaims.filter((claim) => hasRunnableClaimForm(claim))));
  const trackedClaims = dedupeClaimsById(sortClaimsByBrandPriority(queuedOnlyClaims.filter((claim) => !hasRunnableClaimForm(claim))));

  const brandSelections = claimsData.brandSelections;
  const quizClaims =
    brandSelections.length === 0
      ? ([] as ClaimCard[])
      : openClaims.filter((claim) => brandSelections.some((key) => claimMatchesOnboardingBrand(claim, key)));

  const hidden = new Set(claimsData.hiddenClaimIds);
  const existingClaimIds = new Set(queueIds);

  const suggestedClaims = new Map<string, ClaimCard>();
  for (const claim of quizClaims) {
    if (hidden.has(claim.claim_id)) continue;
    if (existingClaimIds.has(claim.claim_id)) continue;
    suggestedClaims.set(claim.claim_id, claim);
  }

  const mappedCandidateClaims = new Map<string, ClaimCard>();
  for (const claim of claimsData.candidateClaims) {
    if (isClaimCatalogClosed(claim)) continue;
    if (!matchesClaimCountry(claim, claimsData.profileCountry)) continue;
    if (!shouldShowClaimForProfileLocation(claim, claimsData.profileRegion, claimsData.profileCity)) continue;
    if (hidden.has(claim.claim_id)) continue;
    if (existingClaimIds.has(claim.claim_id)) continue;
    mappedCandidateClaims.set(claim.claim_id, claim);
  }

  const suggestedFormClaims = dedupeClaimsById(
    sortClaimsByBrandPriority(Array.from(suggestedClaims.values()).filter((claim) => hasRunnableClaimForm(claim))),
  );
  const suggestedTrackedClaims = dedupeClaimsById(
    sortClaimsByBrandPriority(Array.from(suggestedClaims.values()).filter((claim) => !hasRunnableClaimForm(claim))),
  );

  const yourClaims = dedupeClaimsById(
    sortClaimsByBrandPriority([...formReadyClaims, ...Array.from(mappedCandidateClaims.values()), ...suggestedFormClaims]),
  );
  const trackedClaimCards = dedupeClaimsById(sortClaimsByBrandPriority([...trackedClaims, ...suggestedTrackedClaims]));

  const totalUpTo = [...formReadyClaims, ...trackedClaims, ...Array.from(mappedCandidateClaims.values()), ...suggestedFormClaims, ...suggestedTrackedClaims]
    .reduce((sum, claim) => sum + (typeof claim.payout_up_to === "number" ? claim.payout_up_to : 0), 0);
  const claimsSummaryValue = totalUpTo > 0 ? `Up to $${totalUpTo.toLocaleString()}` : "$0.00";

  const browseOpenClaims = filterClaimsForDiscoveryCatalog(claimCatalog).filter((claim) =>
    matchesClaimCountry(claim, browseData.profileCountry) &&
    shouldShowClaimForProfileLocation(claim, browseData.profileRegion, browseData.profileCity),
  );
  const browseClaimById = new Map<string, ClaimCard>();
  for (const claim of sortClaimsByBrandPriority(browseOpenClaims)) browseClaimById.set(claim.claim_id, claim);
  for (const claim of browseData.hydratedQueueClaims) browseClaimById.set(claim.claim_id, claim);

  const browseQueueClaims: ClaimCard[] = [];
  for (const id of queueIds) {
    const claim = browseClaimById.get(id);
    if (claim) browseQueueClaims.push(claim);
  }

  const trackedClaimIds = new Set(browseQueueClaims.map((claim) => claim.claim_id));
  const browseFormReadyClaims = dedupeClaimsById(sortClaimsByBrandPriority(browseOpenClaims.filter((claim) => hasRunnableClaimForm(claim))));
  const browseTrackedOnlyClaims = dedupeClaimsById(sortClaimsByBrandPriority(browseOpenClaims.filter((claim) => !hasRunnableClaimForm(claim))));
  const browseClaims = dedupeClaimsById(browseFormReadyClaims.filter((claim) => !trackedClaimIds.has(claim.claim_id)));
  const trackedSectionClaims = dedupeClaimsById([
    ...browseTrackedOnlyClaims.filter((claim) => trackedClaimIds.has(claim.claim_id)),
    ...browseTrackedOnlyClaims.filter((claim) => !trackedClaimIds.has(claim.claim_id)),
  ]);
  const browseSections = buildBrowseSections(dedupeClaimsById(browseClaims), trackedSectionClaims);

  return {
    loaded: claimsData.loaded && browseData.loaded,
    profileCountry: claimsData.profileCountry,
    claimsSummaryValue,
    yourClaims,
    trackedClaims: trackedClaimCards,
    browseSections,
    candidateRecords: claimsData.candidateRecords,
  };
}

export function getCachedLocalClaimsStore(): LocalClaimsStoreState {
  return cachedLocalClaimsStoreState;
}

export function subscribeLocalClaimsStore(listener: (state: LocalClaimsStoreState) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function restoreLocalClaimsStore(): Promise<LocalClaimsStoreState> {
  const snapshot = await restoreLocalClaimsSnapshot();
  return emitLocalClaimsStore({
    loaded: false,
    profileCountry: "US",
    claimsSummaryValue: snapshot.claims.summaryValue || "$0.00",
    yourClaims: snapshot.claims.yourClaims,
    trackedClaims: snapshot.claims.trackedClaims,
    browseSections: snapshot.browse.sections,
    candidateRecords: [],
  });
}

export async function refreshLocalClaimsStore(options?: { queueIds?: string[]; force?: boolean }): Promise<LocalClaimsStoreState> {
  if (inFlightLocalClaimsStoreRefresh) return inFlightLocalClaimsStoreRefresh;

  inFlightLocalClaimsStoreRefresh = (async () => {
    try {
      const queueState = await readQueueState();
      const queueIds = Array.isArray(options?.queueIds) ? options.queueIds : queueState.ids;
      await Promise.all([
        // Keep Browse/Claims in sync with freshly ingested Supabase catalog.
        syncClaimCatalogFromRemote({ applyLive: true }).catch(() => null),
        loadClaimsScreenData(queueIds.length ? queueIds : undefined),
        loadBrowseScreenData(queueIds.length ? queueIds : undefined),
      ]);
      const next = deriveLocalClaimsStoreState({ ids: queueIds, statusById: queueState.statusById });
      emitLocalClaimsStore(next);
      await updateLocalClaimsSnapshot({
        claims: {
          summaryValue: next.claimsSummaryValue,
          yourClaims: next.yourClaims,
          trackedClaims: next.trackedClaims,
        },
        browse: {
          sections: next.browseSections,
        },
      });
      return next;
    } finally {
      inFlightLocalClaimsStoreRefresh = null;
    }
  })();

  return inFlightLocalClaimsStoreRefresh;
}

export function invalidateLocalClaimsStore(): LocalClaimsStoreState {
  cachedLocalClaimsStoreState = {
    ...cachedLocalClaimsStoreState,
    loaded: false,
  };
  return cachedLocalClaimsStoreState;
}

export function useLocalClaimsStore(): LocalClaimsStoreState {
  const [state, setState] = useState<LocalClaimsStoreState>(() => getCachedLocalClaimsStore());

  useEffect(() => {
    const unsubscribe = subscribeLocalClaimsStore(setState);
    return unsubscribe;
  }, []);

  return state;
}
