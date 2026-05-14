import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { resolveCanonicalClaimId } from "../lib/claimIdAliases";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

type PayoutRow = {
  claim_id: string | null;
  message_date: string | null;
  created_at: string;
  confidence: number;
  raw_metadata: Record<string, unknown> | null;
};

export type PayoutSignal = {
  claimId: string;
  latestAt: string;
  confidence: number;
  amountCents: number | null;
};

type UsePayoutSignalsResult = {
  byClaimId: Record<string, PayoutSignal>;
  claimIds: string[];
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
};

function parseNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const cleaned = value.replace(/[^0-9.-]/g, "");
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function parseAmountCents(meta: Record<string, unknown> | null): number | null {
  if (!meta) return null;

  const centsCandidates = [
    meta.amount_cents,
    meta.payout_amount_cents,
    meta.detected_amount_cents,
    meta.parsed_amount_cents,
  ];
  for (const candidate of centsCandidates) {
    const n = parseNumber(candidate);
    if (n != null && n > 0) return Math.round(n);
  }

  const dollarCandidates = [
    meta.amount,
    meta.payout_amount,
    meta.detected_amount,
    meta.parsed_amount,
  ];
  for (const candidate of dollarCandidates) {
    const n = parseNumber(candidate);
    if (n != null && n > 0) return Math.round(n * 100);
  }

  return null;
}

export function usePayoutSignals(pollIntervalMs = 60_000): UsePayoutSignalsResult {
  const { session } = useAuth();
  const [rows, setRows] = useState<PayoutRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    const userId = session?.user?.id;
    if (!userId) {
      setRows([]);
      setLoading(false);
      setError(null);
      return;
    }
    if (!isSupabaseConfigured) {
      setRows([]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    try {
      const { data, error: queryError } = await supabase
        .from("gmail_update_events")
        .select("claim_id,message_date,created_at,confidence,raw_metadata")
        .eq("user_id", userId)
        .eq("event_type", "payout_detected")
        .not("claim_id", "is", null)
        .order("created_at", { ascending: false })
        .limit(500);

      if (queryError) throw new Error(queryError.message);
      setRows((data ?? []) as PayoutRow[]);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load payout signals.");
    } finally {
      setLoading(false);
    }
  }, [session?.user?.id]);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  useEffect(() => {
    if (!pollIntervalMs || pollIntervalMs <= 0) return;
    const timer = setInterval(() => {
      void refetch();
    }, pollIntervalMs);
    return () => clearInterval(timer);
  }, [pollIntervalMs, refetch]);

  const byClaimId = useMemo<Record<string, PayoutSignal>>(() => {
    const out: Record<string, PayoutSignal> = {};
    for (const row of rows) {
      const rawId = String(row.claim_id ?? "").trim();
      if (!rawId) continue;
      const claimId = resolveCanonicalClaimId(rawId);

      const timestamp = row.message_date ?? row.created_at;
      const existing = out[claimId];
      if (existing && new Date(existing.latestAt).getTime() >= new Date(timestamp).getTime()) {
        continue;
      }

      out[claimId] = {
        claimId,
        latestAt: timestamp,
        confidence: row.confidence,
        amountCents: parseAmountCents(row.raw_metadata),
      };
    }
    return out;
  }, [rows]);

  const claimIds = useMemo(() => Object.keys(byClaimId), [byClaimId]);

  return { byClaimId, claimIds, loading, error, refetch };
}

