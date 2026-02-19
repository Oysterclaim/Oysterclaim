import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { QueueStatus } from "../types";
import { readQueueState, writeQueueState } from "../storage/queue";

type QueueContextValue = {
  ready: boolean;
  ids: string[];
  statusById: Record<string, QueueStatus | undefined>;
  add: (claimId: string) => Promise<void>;
  remove: (claimId: string) => Promise<void>;
  setStatus: (claimId: string, status: QueueStatus) => Promise<void>;
  isQueued: (claimId: string) => boolean;
};

const QueueContext = createContext<QueueContextValue | null>(null);

function normalizeId(value: string): string {
  return String(value || "").trim();
}

export function QueueProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [ids, setIds] = useState<string[]>([]);
  const [statusById, setStatusById] = useState<Record<string, QueueStatus | undefined>>({});

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const state = await readQueueState();
      if (cancelled) return;
      setIds(state.ids);
      setStatusById(state.statusById);
      setReady(true);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const persist = useCallback(
    async (nextIds: string[], nextStatusById: Record<string, QueueStatus | undefined>) => {
      setIds(nextIds);
      setStatusById(nextStatusById);
      await writeQueueState({ ids: nextIds, statusById: nextStatusById });
    },
    [],
  );

  const add = useCallback(
    async (claimId: string) => {
      const id = normalizeId(claimId);
      if (!id) return;
      if (ids.includes(id)) return;
      const nextIds = [...ids, id];
      const nextStatusById = { ...statusById, [id]: statusById[id] ?? "queued" };
      await persist(nextIds, nextStatusById);
    },
    [ids, persist, statusById],
  );

  const remove = useCallback(
    async (claimId: string) => {
      const id = normalizeId(claimId);
      if (!id) return;
      const nextIds = ids.filter((x) => x !== id);
      await persist(nextIds, statusById);
    },
    [ids, persist, statusById],
  );

  const setStatus = useCallback(
    async (claimId: string, status: QueueStatus) => {
      const id = normalizeId(claimId);
      if (!id) return;
      const next = { ...statusById, [id]: status };
      await persist(ids, next);
    },
    [ids, persist, statusById],
  );

  const isQueued = useCallback((claimId: string) => ids.includes(normalizeId(claimId)), [ids]);

  const value = useMemo<QueueContextValue>(
    () => ({ ready, ids, statusById, add, remove, setStatus, isQueued }),
    [add, ids, isQueued, ready, remove, setStatus, statusById],
  );

  return <QueueContext.Provider value={value}>{children}</QueueContext.Provider>;
}

export function useQueue(): QueueContextValue {
  const ctx = useContext(QueueContext);
  if (!ctx) throw new Error("useQueue must be used within QueueProvider");
  return ctx;
}

