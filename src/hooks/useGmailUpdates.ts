import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

export type GmailUpdateEventType =
  | "payout_detected"
  | "claim_received"
  | "claim_approved"
  | "claim_denied"
  | "deadline_reminder"
  | "settlement_update"
  | "unknown";

export type GmailUpdateEvent = {
  id: string;
  user_id: string;
  gmail_message_id: string;
  gmail_thread_id: string | null;
  message_date: string | null;
  from_email: string | null;
  from_domain: string | null;
  subject: string | null;
  snippet: string | null;
  event_type: GmailUpdateEventType;
  event_subtype: string | null;
  claim_id: string | null;
  confidence: number;
  is_read: boolean;
  raw_metadata: Record<string, unknown>;
  created_at: string;
};

type UseGmailUpdatesResult = {
  events: GmailUpdateEvent[];
  unreadCount: number;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  markRead: (eventId: string) => Promise<void>;
  markAllRead: () => Promise<void>;
};

export function useGmailUpdates(limit = 50, pollIntervalMs = 60_000): UseGmailUpdatesResult {
  const { session } = useAuth();
  const [events, setEvents] = useState<GmailUpdateEvent[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    const userId = session?.user?.id;
    if (!userId) {
      setEvents([]);
      setUnreadCount(0);
      setLoading(false);
      setError(null);
      return;
    }
    if (!isSupabaseConfigured) {
      setEvents([]);
      setUnreadCount(0);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    try {
      const [eventsResult, unreadResult] = await Promise.all([
        supabase
          .from("gmail_update_events")
          .select(
            "id,user_id,gmail_message_id,gmail_thread_id,message_date,from_email,from_domain,subject,snippet,event_type,event_subtype,claim_id,confidence,is_read,raw_metadata,created_at",
          )
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(limit),
        supabase
          .from("gmail_update_events")
          .select("id", { head: true, count: "exact" })
          .eq("user_id", userId)
          .eq("is_read", false),
      ]);

      if (eventsResult.error) throw new Error(eventsResult.error.message);
      if (unreadResult.error) throw new Error(unreadResult.error.message);

      setEvents((eventsResult.data ?? []) as GmailUpdateEvent[]);
      setUnreadCount(Math.max(0, unreadResult.count ?? 0));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Gmail updates.");
    } finally {
      setLoading(false);
    }
  }, [limit, session?.user?.id]);

  const markRead = useCallback(
    async (eventId: string) => {
      const userId = session?.user?.id;
      if (!userId || !eventId) return;
      if (!isSupabaseConfigured) return;
      const existing = events.find((event) => event.id === eventId);
      const wasUnread = existing ? !existing.is_read : true;

      const { error: updateError } = await supabase
        .from("gmail_update_events")
        .update({ is_read: true })
        .eq("user_id", userId)
        .eq("id", eventId)
        .eq("is_read", false);
      if (updateError) throw new Error(updateError.message);

      setEvents((prev) =>
        prev.map((event) => (event.id === eventId ? { ...event, is_read: true } : event)),
      );
      if (wasUnread) {
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }
    },
    [events, session?.user?.id],
  );

  const markAllRead = useCallback(async () => {
    const userId = session?.user?.id;
    if (!userId) return;
    if (!isSupabaseConfigured) return;

    const { error: updateError } = await supabase
      .from("gmail_update_events")
      .update({ is_read: true })
      .eq("user_id", userId)
      .eq("is_read", false);
    if (updateError) throw new Error(updateError.message);

    setEvents((prev) => prev.map((event) => ({ ...event, is_read: true })));
    setUnreadCount(0);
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

  return {
    events,
    unreadCount,
    loading,
    error,
    refetch,
    markRead,
    markAllRead,
  };
}
