import { isSupabaseConfigured, supabase } from "./supabase";
import type { UserWatchItem, UserWatchItemStatus } from "../types";

type BackendWatchItemRow = {
  id?: string | null;
  watch_key?: string | null;
  entity_key?: string | null;
  related_claim_id?: string | null;
  source_type?: string | null;
  status?: string | null;
  breach_name?: string | null;
  breach_domain?: string | null;
  source_email?: string | null;
  breach_date?: string | null;
  note?: string | null;
  first_seen_at?: string | null;
  last_checked_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
};

function normalizeStatus(value: unknown): UserWatchItemStatus {
  const status = String(value || "").trim();
  if (
    status === "watching" ||
    status === "researching" ||
    status === "claim_opened" ||
    status === "no_active_path" ||
    status === "dismissed"
  ) {
    return status;
  }
  return "watching";
}

function mapWatchItem(row: BackendWatchItemRow): UserWatchItem | null {
  const id = String(row.id ?? "").trim();
  const watchKey = String(row.watch_key ?? "").trim();
  const breachName = String(row.breach_name ?? "").trim();
  const sourceType = String(row.source_type ?? "").trim();
  if (!id || !watchKey || !breachName || !sourceType) return null;

  return {
    id,
    watch_key: watchKey,
    entity_key: String(row.entity_key ?? "").trim() || null,
    related_claim_id: String(row.related_claim_id ?? "").trim() || null,
    source_type: sourceType as UserWatchItem["source_type"],
    status: normalizeStatus(row.status),
    breach_name: breachName,
    breach_domain: String(row.breach_domain ?? "").trim() || null,
    source_email: String(row.source_email ?? "").trim() || null,
    breach_date: String(row.breach_date ?? "").trim() || null,
    note: String(row.note ?? "").trim() || null,
    first_seen_at: String(row.first_seen_at ?? "").trim(),
    last_checked_at: String(row.last_checked_at ?? "").trim(),
    created_at: String(row.created_at ?? "").trim(),
    updated_at: String(row.updated_at ?? "").trim(),
  };
}

export async function listUserWatchItems(): Promise<UserWatchItem[]> {
  if (!isSupabaseConfigured) return [];
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const userId = String(session?.user?.id ?? "").trim();
  if (!userId) return [];

  const { data, error } = await supabase
    .from("user_watch_items")
    .select("id,watch_key,entity_key,related_claim_id,source_type,status,breach_name,breach_domain,source_email,breach_date,note,first_seen_at,last_checked_at,created_at,updated_at")
    .eq("user_id", userId)
    .neq("status", "dismissed")
    .order("updated_at", { ascending: false })
    .limit(100);

  if (error) {
    throw new Error(error.message || "Failed to load watch items.");
  }

  return (Array.isArray(data) ? data : [])
    .map((row) => mapWatchItem(row as BackendWatchItemRow))
    .filter((item): item is UserWatchItem => Boolean(item));
}

export async function listUserWatchItemsForEmail(email: string): Promise<UserWatchItem[]> {
  const normalized = String(email || "").trim().toLowerCase();
  if (!normalized) return [];
  if (!isSupabaseConfigured) return [];

  const {
    data: { session },
  } = await supabase.auth.getSession();
  const userId = String(session?.user?.id ?? "").trim();
  if (!userId) return [];

  const { data, error } = await supabase
    .from("user_watch_items")
    .select("id,watch_key,entity_key,related_claim_id,source_type,status,breach_name,breach_domain,source_email,breach_date,note,first_seen_at,last_checked_at,created_at,updated_at")
    .eq("user_id", userId)
    .eq("source_email", normalized)
    .neq("status", "dismissed")
    .order("updated_at", { ascending: false })
    .limit(50);

  if (error) {
    throw new Error(error.message || "Failed to load watch items.");
  }

  return (Array.isArray(data) ? data : [])
    .map((row) => mapWatchItem(row as BackendWatchItemRow))
    .filter((item): item is UserWatchItem => Boolean(item));
}
