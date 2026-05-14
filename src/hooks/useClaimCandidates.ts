import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

export type ClaimCandidateTier = "confirmed" | "likely" | "watchlist";

export type UserClaimCandidate = {
  claim_id: string;
  tier: ClaimCandidateTier;
  eligibility_score: number;
  evidence_tier?: "T0_unbacked" | "T1_weak_inference" | "T2_source_matched" | "T3_multi_source";
  reasons: Record<string, unknown>;
  signal_summary: Record<string, unknown>;
  source_types?: unknown[];
  source_emails?: unknown[];
  is_hidden_in_your_claims?: boolean;
  is_hidden_in_browse?: boolean;
  last_evaluated_at: string;
};

type UseClaimCandidatesResult = {
  candidates: UserClaimCandidate[];
  candidatesByClaimId: Map<string, UserClaimCandidate>;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
};

export function useClaimCandidates(limit = 200, pollIntervalMs = 60_000): UseClaimCandidatesResult {
  const { session } = useAuth();
  const [candidates, setCandidates] = useState<UserClaimCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    const userId = session?.user?.id;
    if (!userId) {
      setCandidates([]);
      setError(null);
      setLoading(false);
      return;
    }
    if (!isSupabaseConfigured) {
      setCandidates([]);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const { data, error: selectError } = await supabase
        .from("user_claim_candidate_cards_v1")
        .select("claim_id,tier,eligibility_score,evidence_tier,reasons,signal_summary,source_types,source_emails,is_hidden_in_your_claims,is_hidden_in_browse,last_evaluated_at")
        .eq("user_id", userId)
        .order("eligibility_score", { ascending: false })
        .limit(limit);
      if (selectError) throw new Error(selectError.message);
      setCandidates((data ?? []) as UserClaimCandidate[]);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load claim candidates.");
    } finally {
      setLoading(false);
    }
  }, [limit, session?.user?.id]);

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

  const candidatesByClaimId = useMemo(() => {
    const map = new Map<string, UserClaimCandidate>();
    for (const candidate of candidates) {
      const claimId = String(candidate.claim_id ?? "").trim();
      if (!claimId) continue;
      map.set(claimId, candidate);
    }
    return map;
  }, [candidates]);

  return {
    candidates,
    candidatesByClaimId,
    loading,
    error,
    refetch,
  };
}
