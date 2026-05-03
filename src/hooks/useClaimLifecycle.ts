import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { useClaimCatalog } from "../lib/claimCatalog";
import { resolveCanonicalClaimId } from "../lib/claimIdAliases";
import { isClaimClosed, isPastDeadline } from "../lib/claims";
import { formatOutcomeFeeCents, OUTCOME_FEE_DEFAULT_PERCENT } from "../lib/monetizationPolicy";
import { readDismissedClaimIds } from "../storage/myClaimsDismissed";
import { readManualPayoutReports, readOutcomeFeeSkippedClaimIds } from "../storage/outcomeManualPayout";
import { useQueue } from "../state/QueueContext";
import type { ClaimCard, QueueStatus } from "../types";
import { useGmailUpdates, type GmailUpdateEvent } from "./useGmailUpdates";
import { usePayoutSignals } from "./usePayoutSignals";

export type ClaimLifecycleItem = {
  claimId: string;
  brand: string;
  title: string;
  payoutUpTo: number | null;
  deadlineDate: string | null;
  payoutEstimateStartDate: string | null;
  payoutEstimateEndDate: string | null;
  status: QueueStatus | "unknown";
  submittedAt: string | null;
  payoutDetected: boolean;
  payoutAt: string | null;
  payoutAmountCents: number | null;
  events: GmailUpdateEvent[];
};

export function resolveRecoveredCents(
  payoutAmountCents: number | null,
  payoutUpTo: number | null,
): { cents: number; estimated: boolean } {
  if (payoutAmountCents != null && payoutAmountCents > 0) return { cents: payoutAmountCents, estimated: false };
  if (payoutUpTo != null && payoutUpTo > 0) return { cents: Math.round(payoutUpTo * 100), estimated: true };
  return { cents: 0, estimated: true };
}

/** Success fee on recovered amount (policy default %). */
export function calculateOutcomeFeeCents(item: ClaimLifecycleItem): number | null {
  const recovered = resolveRecoveredCents(item.payoutAmountCents, item.payoutUpTo);
  if (recovered.cents <= 0) return null;
  const fee = formatOutcomeFeeCents(recovered.cents, OUTCOME_FEE_DEFAULT_PERCENT);
  return fee > 0 ? Math.max(50, fee) : null;
}

export function calculateSuggestedSupportAmountCents(item: ClaimLifecycleItem): number | null {
  return calculateOutcomeFeeCents(item);
}

export function formatDollars(cents: number): string {
  return "$" + (cents / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function toTimestamp(value: string | null): number {
  if (!value) return 0;
  const ts = new Date(value).getTime();
  return Number.isFinite(ts) ? ts : 0;
}

function hideFromMyClaims(item: ClaimLifecycleItem, catalogClaim: ClaimCard | undefined): boolean {
  if (catalogClaim) return isClaimClosed(catalogClaim);
  return isPastDeadline(item.deadlineDate);
}

export function useClaimLifecycle() {
  const { session } = useAuth();
  const queue = useQueue();
  const { claimById } = useClaimCatalog();
  const { events } = useGmailUpdates(400, 0);
  const { byClaimId: payoutByClaimId, claimIds: payoutClaimIds } = usePayoutSignals(0);
  const [localStateLoaded, setLocalStateLoaded] = useState(false);
  const [manualPayoutByClaimId, setManualPayoutByClaimId] = useState<Record<string, { cents: number; at: string }>>(
    {},
  );
  const [outcomeFeeSkippedIds, setOutcomeFeeSkippedIds] = useState<Set<string>>(new Set());
  const [dismissedClaimIds, setDismissedClaimIds] = useState<Set<string>>(new Set());

  const refreshOutcomeLocalState = useCallback(async () => {
    const [manual, skipped, dismissed] = await Promise.all([
      readManualPayoutReports(),
      readOutcomeFeeSkippedClaimIds(),
      readDismissedClaimIds(),
    ]);
    setManualPayoutByClaimId(manual);
    setOutcomeFeeSkippedIds(skipped);
    setDismissedClaimIds(dismissed);
    setLocalStateLoaded(true);
  }, []);

  useEffect(() => {
    void refreshOutcomeLocalState();
  }, [refreshOutcomeLocalState, session?.user?.id, queue.ids.join("|")]);

  const eventsByClaimId = useMemo<Record<string, GmailUpdateEvent[]>>(() => {
    const out: Record<string, GmailUpdateEvent[]> = {};
    for (const event of events) {
      const claimId = resolveCanonicalClaimId(String(event.claim_id ?? "").trim());
      if (!claimId) continue;
      if (!out[claimId]) out[claimId] = [];
      out[claimId].push(event);
    }
    for (const claimId of Object.keys(out)) {
      out[claimId].sort((a, b) => toTimestamp(b.message_date ?? b.created_at) - toTimestamp(a.message_date ?? a.created_at));
    }
    return out;
  }, [events]);

  const payoutClaimIdSet = useMemo(() => new Set(payoutClaimIds), [payoutClaimIds]);

  const byClaimId = useMemo<Record<string, ClaimLifecycleItem>>(() => {
    const allIds = new Set<string>();
    for (const id of queue.ids) allIds.add(resolveCanonicalClaimId(id));
    for (const id of payoutClaimIds) allIds.add(resolveCanonicalClaimId(id));
    for (const id of Object.keys(eventsByClaimId)) allIds.add(resolveCanonicalClaimId(id));
    for (const id of Object.keys(manualPayoutByClaimId)) allIds.add(resolveCanonicalClaimId(id));

    const out: Record<string, ClaimLifecycleItem> = {};
    for (const canonicalId of allIds) {
      const claim = claimById.get(canonicalId);
      const payoutSignal = payoutByClaimId[canonicalId];
      const manual = manualPayoutByClaimId[canonicalId];
      const signalCents = payoutSignal?.amountCents ?? null;
      const manualCents = manual?.cents ?? null;
      // User-entered amount wins so "How much?" updates Recovered / fee basis over auto-parse.
      const payoutAmountCents =
        manualCents != null && manualCents > 0
          ? manualCents
          : signalCents != null && signalCents > 0
            ? signalCents
            : null;
      const payoutDetected =
        payoutClaimIdSet.has(canonicalId) || (manualCents != null && manualCents > 0);
      const payoutAt =
        manualCents != null && manualCents > 0
          ? manual?.at ?? payoutSignal?.latestAt ?? null
          : payoutSignal?.latestAt ?? manual?.at ?? null;

      out[canonicalId] = {
        claimId: canonicalId,
        brand: claim?.brand ?? "Unknown",
        title: claim?.title ?? canonicalId,
        payoutUpTo: claim?.payout_up_to ?? null,
        deadlineDate: claim?.deadline_date ?? null,
        payoutEstimateStartDate: claim?.payout_estimate_start_date ?? null,
        payoutEstimateEndDate: claim?.payout_estimate_end_date ?? null,
        status: queue.statusById[canonicalId] ?? "unknown",
        submittedAt: queue.submittedAtById[canonicalId] ?? null,
        payoutDetected,
        payoutAt,
        payoutAmountCents,
        events: eventsByClaimId[canonicalId] ?? [],
      };
    }
    return out;
  }, [
    claimById,
    eventsByClaimId,
    manualPayoutByClaimId,
    payoutByClaimId,
    payoutClaimIdSet,
    payoutClaimIds,
    queue.ids,
    queue.statusById,
    queue.submittedAtById,
  ]);

  const activeClaims = useMemo<ClaimLifecycleItem[]>(() => {
    const out: ClaimLifecycleItem[] = [];
    for (const claimId of queue.ids) {
      const id = resolveCanonicalClaimId(claimId);
      const item = byClaimId[id];
      if (!item) continue;
      if (item.status === "paid" || item.status === "fee_paid") continue;
      if (item.payoutDetected) continue;
      if (item.status === "submitted_user") out.push(item);
    }
    out.sort((a, b) => toTimestamp(b.submittedAt) - toTimestamp(a.submittedAt));
    return out;
  }, [byClaimId, queue.ids]);

  const paidClaims = useMemo<ClaimLifecycleItem[]>(() => {
    const ids = new Set<string>();
    for (const id of payoutClaimIds) ids.add(resolveCanonicalClaimId(id));
    for (const id of queue.ids) {
      const cid = resolveCanonicalClaimId(id);
      const s = queue.statusById[cid];
      if (s === "fee_paid" || s === "paid") ids.add(cid);
    }
    for (const id of Object.keys(manualPayoutByClaimId)) {
      ids.add(resolveCanonicalClaimId(id));
    }

    const out: ClaimLifecycleItem[] = [];
    for (const claimId of ids) {
      const cid = resolveCanonicalClaimId(claimId);
      if (dismissedClaimIds.has(cid)) continue;
      const item = byClaimId[cid];
      if (!item || !item.payoutDetected) continue;
      const catalogClaim = claimById.get(cid);
      if (hideFromMyClaims(item, catalogClaim)) continue;
      out.push(item);
    }
    out.sort((a, b) => toTimestamp(b.payoutAt) - toTimestamp(a.payoutAt));
    return out;
  }, [byClaimId, claimById, dismissedClaimIds, manualPayoutByClaimId, payoutClaimIds, queue.ids, queue.statusById]);

  const payoutDetectedQueuedClaims = useMemo(() => {
    const out: string[] = [];
    for (const claimId of payoutClaimIds) {
      const cid = resolveCanonicalClaimId(claimId);
      const inQueue = queue.ids.some((q) => resolveCanonicalClaimId(q) === cid);
      if (!inQueue) continue;
      const status = queue.statusById[cid] ?? "queued";
      if (status === "queued" || status === "submitted_user") out.push(cid);
    }
    return out;
  }, [payoutClaimIds, queue.ids, queue.statusById]);

  useEffect(() => {
    if (!payoutDetectedQueuedClaims.length) return;
    let cancelled = false;
    void (async () => {
      for (const claimId of payoutDetectedQueuedClaims) {
        if (cancelled) return;
        try {
          await queue.setStatus(claimId, "paid");
        } catch {
          // Best effort; payout rendering still relies on payout signals.
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [payoutDetectedQueuedClaims, queue.setStatus]);

  const totalRecoveredCents = useMemo(() => {
    let total = 0;
    for (const item of paidClaims) {
      const recovered = resolveRecoveredCents(item.payoutAmountCents, item.payoutUpTo);
      total += recovered.cents;
    }
    return total;
  }, [paidClaims]);

  const queuedClaimIds = useMemo(() => {
    return queue.ids.filter((id) => (queue.statusById[id] ?? "queued") === "queued");
  }, [queue.ids, queue.statusById]);

  return {
    byClaimId,
    activeClaims,
    paidClaims,
    totalRecoveredCents,
    queuedClaimIds,
    outcomeFeeSkippedIds,
    localStateLoaded,
    refreshOutcomeLocalState,
  };
}
