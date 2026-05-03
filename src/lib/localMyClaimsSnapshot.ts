import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ClaimLifecycleItem } from "../hooks/useClaimLifecycle";

type StoredLifecycleEvent = {
  event_type?: string;
  message_date?: string | null;
  created_at?: string;
};

export type LocalMyClaimsSnapshot = {
  totalRecoveredCents: number;
  activeClaims: ClaimLifecycleItem[];
  paidClaims: ClaimLifecycleItem[];
};

const STORAGE_KEY = "claimly_local_my_claims_snapshot_v1";
const EMPTY_SNAPSHOT: LocalMyClaimsSnapshot = {
  totalRecoveredCents: 0,
  activeClaims: [],
  paidClaims: [],
};

let cachedLocalMyClaimsSnapshot: LocalMyClaimsSnapshot = EMPTY_SNAPSHOT;
let restorePromise: Promise<LocalMyClaimsSnapshot> | null = null;

function normalizeEvents(value: unknown): StoredLifecycleEvent[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item) => item && typeof item === "object" && !Array.isArray(item))
    .map((item) => {
      const event = item as StoredLifecycleEvent;
      return {
        event_type: typeof event.event_type === "string" ? event.event_type : "",
        message_date: typeof event.message_date === "string" ? event.message_date : null,
        created_at: typeof event.created_at === "string" ? event.created_at : "",
      };
    });
}

function normalizeClaimLifecycleItem(value: unknown): ClaimLifecycleItem | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const item = value as Partial<ClaimLifecycleItem>;
  const claimId = String(item.claimId ?? "").trim();
  if (!claimId) return null;
  return {
    claimId,
    brand: String(item.brand ?? "").trim() || "Unknown",
    title: String(item.title ?? "").trim() || claimId,
    payoutUpTo: typeof item.payoutUpTo === "number" ? item.payoutUpTo : null,
    deadlineDate: typeof item.deadlineDate === "string" ? item.deadlineDate : null,
    payoutEstimateStartDate: typeof item.payoutEstimateStartDate === "string" ? item.payoutEstimateStartDate : null,
    payoutEstimateEndDate: typeof item.payoutEstimateEndDate === "string" ? item.payoutEstimateEndDate : null,
    status: typeof item.status === "string" ? item.status : "unknown",
    submittedAt: typeof item.submittedAt === "string" ? item.submittedAt : null,
    payoutDetected: Boolean(item.payoutDetected),
    payoutAt: typeof item.payoutAt === "string" ? item.payoutAt : null,
    payoutAmountCents: typeof item.payoutAmountCents === "number" ? item.payoutAmountCents : null,
    events: normalizeEvents(item.events) as ClaimLifecycleItem["events"],
  };
}

function normalizeSnapshot(value: unknown): LocalMyClaimsSnapshot {
  if (!value || typeof value !== "object" || Array.isArray(value)) return EMPTY_SNAPSHOT;
  const snapshot = value as Partial<LocalMyClaimsSnapshot>;
  return {
    totalRecoveredCents:
      typeof snapshot.totalRecoveredCents === "number" && Number.isFinite(snapshot.totalRecoveredCents)
        ? snapshot.totalRecoveredCents
        : 0,
    activeClaims: Array.isArray(snapshot.activeClaims)
      ? snapshot.activeClaims.map(normalizeClaimLifecycleItem).filter((item): item is ClaimLifecycleItem => Boolean(item))
      : [],
    paidClaims: Array.isArray(snapshot.paidClaims)
      ? snapshot.paidClaims.map(normalizeClaimLifecycleItem).filter((item): item is ClaimLifecycleItem => Boolean(item))
      : [],
  };
}

export function getCachedLocalMyClaimsSnapshot(): LocalMyClaimsSnapshot {
  return cachedLocalMyClaimsSnapshot;
}

export async function restoreLocalMyClaimsSnapshot(): Promise<LocalMyClaimsSnapshot> {
  if (restorePromise) return restorePromise;

  restorePromise = (async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (!raw) {
        cachedLocalMyClaimsSnapshot = EMPTY_SNAPSHOT;
        return cachedLocalMyClaimsSnapshot;
      }
      cachedLocalMyClaimsSnapshot = normalizeSnapshot(JSON.parse(raw));
      return cachedLocalMyClaimsSnapshot;
    } catch {
      cachedLocalMyClaimsSnapshot = EMPTY_SNAPSHOT;
      return cachedLocalMyClaimsSnapshot;
    } finally {
      restorePromise = null;
    }
  })();

  return restorePromise;
}

export async function updateLocalMyClaimsSnapshot(next: LocalMyClaimsSnapshot): Promise<LocalMyClaimsSnapshot> {
  cachedLocalMyClaimsSnapshot = normalizeSnapshot(next);
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(cachedLocalMyClaimsSnapshot));
  return cachedLocalMyClaimsSnapshot;
}
