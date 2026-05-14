import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

export function useGmailUnreadCount(pollIntervalMs = 60_000): {
  count: number;
  loading: boolean;
  refetch: () => Promise<void>;
} {
  const { session } = useAuth();
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const refetch = useCallback(async () => {
    const userId = session?.user?.id;
    if (!userId) {
      setCount(0);
      setLoading(false);
      return;
    }
    if (!isSupabaseConfigured) {
      setCount(0);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const { count: unreadCount, error } = await supabase
        .from("gmail_update_events")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("is_read", false);

      if (error) {
        setCount(0);
        return;
      }
      setCount(Math.max(0, unreadCount ?? 0));
    } catch {
      setCount(0);
    } finally {
      setLoading(false);
    }
  }, [session?.user?.id]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  useEffect(() => {
    if (!pollIntervalMs || pollIntervalMs <= 0) return;
    const timer = setInterval(() => {
      void refetch();
    }, pollIntervalMs);
    return () => clearInterval(timer);
  }, [pollIntervalMs, refetch]);

  return { count, loading, refetch };
}
