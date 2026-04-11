import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { supabase } from "../lib/supabase";

export function useGmailConnected(): {
  connected: boolean;
  loading: boolean;
  refetch: () => Promise<boolean>;
} {
  const { session } = useAuth();
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);

  const refetch = useCallback(async () => {
    if (!session?.user?.id) {
      setConnected(false);
      setLoading(false);
      return false;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("gmail_tokens")
        .select("user_id")
        .eq("user_id", session.user.id)
        .maybeSingle();
      const isConnected = !error && !!data;
      setConnected(isConnected);
      return isConnected;
    } catch {
      setConnected(false);
      return false;
    } finally {
      setLoading(false);
    }
  }, [session?.user?.id]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { connected, loading, refetch };
}
