import type { QueueStatus } from "../types";

/**
 * Legacy adapter / catalog rows used shorter claim_ids for the same settlement as an
 * older row. Map deprecated ids to the canonical id used in TOP20 and primary adapters.
 */
export const CLAIM_ID_DEPRECATED_TO_CANONICAL: Record<string, string> = {
  "amazon-prime-ftc": "amazon-prime-d31838ae",
  "robinhood-order-flow": "robinhood-order-flow-8bb59ae1",
  "new-york-times-subscription": "new-york-times-subscriptions-e3eb8652",
  "kaiser-privacy": "kaiser-data-privacy-727ecb28",
  "toyota-airbag-control-unit": "toyota-airbag-control-units-1f372897",
};

export function resolveCanonicalClaimId(claimId: string): string {
  const id = String(claimId || "").trim();
  if (!id) return id;
  return CLAIM_ID_DEPRECATED_TO_CANONICAL[id] ?? id;
}

/** All stored id variants (deprecated + canonical) for the same settlement — for vault lookups. */
/** Deprecated ids that may still exist in `claim_catalog` rows for the same settlement. */
export function catalogQueryIdsForCanonical(canonicalOrAnyId: string): string[] {
  const id = resolveCanonicalClaimId(String(canonicalOrAnyId || "").trim());
  if (!id) return [];
  const set = new Set<string>([id]);
  for (const [dep, canon] of Object.entries(CLAIM_ID_DEPRECATED_TO_CANONICAL)) {
    if (canon === id) set.add(dep);
  }
  return Array.from(set);
}

export function claimIdKeyVariants(claimId: string): string[] {
  const id = String(claimId || "").trim();
  if (!id) return [];
  const canonical = resolveCanonicalClaimId(id);
  const set = new Set<string>([canonical, id]);
  for (const [dep, canon] of Object.entries(CLAIM_ID_DEPRECATED_TO_CANONICAL)) {
    if (canon === canonical) set.add(dep);
  }
  return Array.from(set);
}

function statusRank(s: QueueStatus | undefined): number {
  if (s === "paid") return 4;
  if (s === "fee_paid") return 3;
  if (s === "submitted_user") return 2;
  if (s === "queued") return 1;
  return 0;
}

function pickRicherStatus(a: QueueStatus | undefined, b: QueueStatus | undefined): QueueStatus | undefined {
  if (statusRank(b) > statusRank(a)) return b;
  return a;
}

/**
 * Collapse deprecated queue ids into canonical ids and merge status / submitted timestamps.
 */
export function mergeQueueStateForCanonicalClaimIds(state: {
  ids: string[];
  statusById: Record<string, QueueStatus | undefined>;
  submittedAtById: Record<string, string | undefined>;
}): {
  ids: string[];
  statusById: Record<string, QueueStatus | undefined>;
  submittedAtById: Record<string, string | undefined>;
} {
  const keys = new Set([
    ...state.ids,
    ...Object.keys(state.statusById),
    ...Object.keys(state.submittedAtById),
  ]);
  const keysByCanon = new Map<string, string[]>();
  for (const k of keys) {
    const c = resolveCanonicalClaimId(k);
    if (!keysByCanon.has(c)) keysByCanon.set(c, []);
    const list = keysByCanon.get(c)!;
    if (!list.includes(k)) list.push(k);
  }

  const newIds: string[] = [];
  for (const id of state.ids) {
    const c = resolveCanonicalClaimId(id);
    if (!newIds.includes(c)) newIds.push(c);
  }
  for (const [c, ks] of keysByCanon) {
    if (newIds.includes(c)) continue;
    const hasSignal = ks.some((k) => state.statusById[k] != null || state.submittedAtById[k] != null);
    if (hasSignal) newIds.push(c);
  }

  const newStatusById: Record<string, QueueStatus | undefined> = {};
  const newSubmittedAtById: Record<string, string | undefined> = {};
  for (const c of newIds) {
    const ks = keysByCanon.get(c) ?? [c];
    let best: QueueStatus | undefined;
    for (const k of ks) {
      best = pickRicherStatus(best, state.statusById[k]);
    }
    newStatusById[c] = best ?? "queued";

    let bestTs: string | undefined;
    for (const k of ks) {
      const t = state.submittedAtById[k];
      if (!t) continue;
      if (!bestTs || t > bestTs) bestTs = t;
    }
    if (bestTs) newSubmittedAtById[c] = bestTs;
  }

  return { ids: newIds, statusById: newStatusById, submittedAtById: newSubmittedAtById };
}
