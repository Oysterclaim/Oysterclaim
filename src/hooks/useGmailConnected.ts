import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import {
  getCachedGmailConnectionSnapshot,
  hasCachedGmailConnectionForUser,
  hasCachedGmailConnectionSnapshot,
  writeStoredGmailConnectionSnapshot,
} from "../storage/gmailConnection";

let inFlightGmailConnectionLoad: Promise<boolean> | null = null;
let inFlightGmailConnectionUserId = "";

export function useGmailConnected(): {
  connected: boolean;
  loading: boolean;
  refetch: (options?: { force?: boolean }) => Promise<boolean>;
} {
  const { session } = useAuth();
  const userId = String(session?.user?.id ?? "").trim();
  const [connected, setConnected] = useState(() => {
    if (!hasCachedGmailConnectionForUser(userId)) return false;
    return getCachedGmailConnectionSnapshot().connected;
  });
  const [loading, setLoading] = useState(() => Boolean(userId) && !hasCachedGmailConnectionForUser(userId) && !hasCachedGmailConnectionSnapshot());

  const refetch = useCallback(async (options?: { force?: boolean }) => {
    const force = options?.force === true;
    if (!userId) {
      setConnected(false);
      setLoading(false);
      return false;
    }

    if (!force && hasCachedGmailConnectionForUser(userId)) {
      const nextConnected = getCachedGmailConnectionSnapshot().connected;
      setConnected(nextConnected);
      setLoading(false);
      return nextConnected;
    }

    if (inFlightGmailConnectionLoad && inFlightGmailConnectionUserId === userId) {
      const result = await inFlightGmailConnectionLoad;
      if (hasCachedGmailConnectionForUser(userId)) {
        setConnected(getCachedGmailConnectionSnapshot().connected);
      }
      setLoading(false);
      return result;
    }

    if (!hasCachedGmailConnectionForUser(userId)) {
      setLoading(true);
    }

    inFlightGmailConnectionUserId = userId;
    inFlightGmailConnectionLoad = (async () => {
      try {
        if (!isSupabaseConfigured) {
          if (hasCachedGmailConnectionForUser(userId)) {
            return getCachedGmailConnectionSnapshot().connected;
          }
          await writeStoredGmailConnectionSnapshot({ userId, connected: false });
          return false;
        }
        const { data, error } = await supabase
          .from("gmail_tokens")
          .select("user_id")
          .eq("user_id", userId)
          .maybeSingle();
        if (error) {
          if (hasCachedGmailConnectionForUser(userId)) {
            return getCachedGmailConnectionSnapshot().connected;
          }
          await writeStoredGmailConnectionSnapshot({ userId, connected: false });
          return false;
        }
        const nextConnected = !!data;
        await writeStoredGmailConnectionSnapshot({ userId, connected: nextConnected });
        return nextConnected;
      } catch {
        if (hasCachedGmailConnectionForUser(userId)) {
          return getCachedGmailConnectionSnapshot().connected;
        }
        await writeStoredGmailConnectionSnapshot({ userId, connected: false });
        return false;
      }
    })();

    try {
      const isConnected = await inFlightGmailConnectionLoad;
      if (hasCachedGmailConnectionForUser(userId)) {
        setConnected(getCachedGmailConnectionSnapshot().connected);
      } else {
        setConnected(isConnected);
      }
      return isConnected;
    } finally {
      if (inFlightGmailConnectionUserId === userId) {
        inFlightGmailConnectionLoad = null;
        inFlightGmailConnectionUserId = "";
      }
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      setConnected(false);
      setLoading(false);
      return;
    }
    if (hasCachedGmailConnectionForUser(userId)) {
      setConnected(getCachedGmailConnectionSnapshot().connected);
      setLoading(false);
    }
    void refetch();
  }, [refetch, userId]);

  return { connected, loading, refetch };
}
