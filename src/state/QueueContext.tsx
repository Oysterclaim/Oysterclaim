import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { emitAppEvent } from "../lib/appEvents";
import { mergeQueueStateForCanonicalClaimIds, resolveCanonicalClaimId } from "../lib/claimIdAliases";
import type { QueueStatus } from "../types";
import { getCachedQueueState, hasCachedQueueState, readQueueState, writeQueueState } from "../storage/queue";
import { markSubmittedClaimBillingUnlock } from "../storage/payment";

type QueueContextValue = {
  ready: boolean;
  ids: string[];
  statusById: Record<string, QueueStatus | undefined>;
  submittedAtById: Record<string, string | undefined>;
  add: (claimId: string, options?: { source?: string }) => Promise<void>;
  remove: (claimId: string) => Promise<void>;
  setStatus: (claimId: string, status: QueueStatus) => Promise<void>;
  isQueued: (claimId: string) => boolean;
};

const QueueContext = createContext<QueueContextValue | null>(null);

function normalizeId(value: string): string {
  return String(value || "").trim();
}

function pruneMapByIds<T>(map: Record<string, T | undefined>, ids: string[]): Record<string, T | undefined> {
  const allowed = new Set(ids);
  const out: Record<string, T | undefined> = {};
  for (const [key, value] of Object.entries(map)) {
    if (!allowed.has(key)) continue;
    out[key] = value;
  }
  return out;
}

function queuePersistSignature(s: {
  ids: string[];
  statusById: Record<string, QueueStatus | undefined>;
  submittedAtById: Record<string, string | undefined>;
}): string {
  return JSON.stringify({
    ids: s.ids,
    status: Object.keys(s.statusById)
      .sort((a, b) => a.localeCompare(b))
      .map((k) => [k, s.statusById[k]] as const),
    submitted: Object.keys(s.submittedAtById)
      .sort((a, b) => a.localeCompare(b))
      .map((k) => [k, s.submittedAtById[k]] as const),
  });
}

export function QueueProvider({ children }: { children: React.ReactNode }) {
  const cachedQueueState = getCachedQueueState();
  const [ready, setReady] = useState(hasCachedQueueState());
  const [ids, setIds] = useState<string[]>(cachedQueueState.ids);
  const [statusById, setStatusById] = useState<Record<string, QueueStatus | undefined>>(cachedQueueState.statusById);
  const [submittedAtById, setSubmittedAtById] = useState<Record<string, string | undefined>>(cachedQueueState.submittedAtById);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const raw = await readQueueState();
      const state = mergeQueueStateForCanonicalClaimIds(raw);
      const nextIds = state.ids;
      const nextStatusById = pruneMapByIds(state.statusById, nextIds);
      const nextSubmittedAtById = pruneMapByIds(state.submittedAtById, nextIds);
      const nextPersist = { ids: nextIds, statusById: nextStatusById, submittedAtById: nextSubmittedAtById };

      if (queuePersistSignature(raw) !== queuePersistSignature(nextPersist)) {
        await writeQueueState(nextPersist);
      }

      if (cancelled) return;
      setIds(nextIds);
      setStatusById(nextStatusById);
      setSubmittedAtById(nextSubmittedAtById);
      setReady(true);
    }
    load().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const persist = useCallback(
    async (
      nextIds: string[],
      nextStatusById: Record<string, QueueStatus | undefined>,
      nextSubmittedAtById: Record<string, string | undefined>,
    ) => {
      setIds(nextIds);
      setStatusById(nextStatusById);
      setSubmittedAtById(nextSubmittedAtById);
      await writeQueueState({ ids: nextIds, statusById: nextStatusById, submittedAtById: nextSubmittedAtById });
    },
    [],
  );

  const add = useCallback(
    async (claimId: string, options?: { source?: string }) => {
      const id = resolveCanonicalClaimId(normalizeId(claimId));
      const source = String(options?.source || "").trim() || "unknown";
      emitAppEvent("queue_add_attempted", {
        path: `/claims/${id || "unknown"}`,
        properties: {
          claim_id: id || null,
          source,
        },
      }).catch(() => {});
      if (!id) {
        emitAppEvent("queue_add_failed", {
          path: "/claims/unknown",
          properties: {
            claim_id: null,
            source,
            reason: "invalid_claim_id",
          },
        }).catch(() => {});
        return;
      }
      if (!ids.includes(id)) {
        const nextIds = [...ids, id];
        const nextStatusById: Record<string, QueueStatus | undefined> = { ...statusById, [id]: "queued" };
        try {
          await persist(nextIds, nextStatusById, submittedAtById);
          emitAppEvent("queue_add_succeeded", {
            path: `/claims/${id}`,
            properties: {
              claim_id: id,
              source,
              already_queued: false,
            },
          }).catch(() => {});
        } catch (err) {
          emitAppEvent("queue_add_failed", {
            path: `/claims/${id}`,
            properties: {
              claim_id: id,
              source,
              reason: "persist_failed",
              error_message: err instanceof Error ? err.message : String(err),
            },
          }).catch(() => {});
          throw err;
        }
        return;
      }
      // Idempotent add: never downgrade submitted/paid claims back to queued.
      emitAppEvent("queue_add_succeeded", {
        path: `/claims/${id}`,
        properties: {
          claim_id: id,
          source,
          already_queued: true,
        },
      }).catch(() => {});
      return;
    },
    [ids, persist, statusById, submittedAtById],
  );

  const remove = useCallback(
    async (claimId: string) => {
      const id = resolveCanonicalClaimId(normalizeId(claimId));
      if (!id) return;
      const nextIds = ids.filter((x) => resolveCanonicalClaimId(x) !== id);
      const nextStatusById = { ...statusById };
      for (const key of Object.keys(nextStatusById)) {
        if (resolveCanonicalClaimId(key) === id) delete nextStatusById[key];
      }
      const nextSubmittedAtById = { ...submittedAtById };
      for (const key of Object.keys(nextSubmittedAtById)) {
        if (resolveCanonicalClaimId(key) === id) delete nextSubmittedAtById[key];
      }
      await persist(nextIds, nextStatusById, nextSubmittedAtById);
    },
    [ids, persist, statusById, submittedAtById],
  );

  const setStatus = useCallback(
    async (claimId: string, status: QueueStatus) => {
      const id = resolveCanonicalClaimId(normalizeId(claimId));
      if (!id) return;
      const nextIds = ids.includes(id) ? ids : [...ids, id];
      const nextStatusById = { ...statusById, [id]: status };
      const nextSubmittedAtById = { ...submittedAtById };
      if (status === "submitted_user" && !nextSubmittedAtById[id]) {
        nextSubmittedAtById[id] = new Date().toISOString();
      }
      if (status === "submitted_user" || status === "paid" || status === "fee_paid") {
        await markSubmittedClaimBillingUnlock();
      }
      await persist(nextIds, nextStatusById, nextSubmittedAtById);
    },
    [ids, persist, statusById, submittedAtById],
  );

  const isQueued = useCallback(
    (claimId: string) => {
      const id = resolveCanonicalClaimId(normalizeId(claimId));
      if (!id) return false;
      if (!ids.includes(id)) return false;
      return (statusById[id] ?? "queued") === "queued";
    },
    [ids, statusById],
  );

  const value = useMemo<QueueContextValue>(
    () => ({ ready, ids, statusById, submittedAtById, add, remove, setStatus, isQueued }),
    [add, ids, isQueued, ready, remove, setStatus, statusById, submittedAtById],
  );

  return <QueueContext.Provider value={value}>{children}</QueueContext.Provider>;
}

export function useQueue(): QueueContextValue {
  const ctx = useContext(QueueContext);
  if (!ctx) throw new Error("useQueue must be used within QueueProvider");
  return ctx;
}
