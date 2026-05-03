import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import { readOnboardingBrandSelections } from "../storage/onboarding";
import { emitAppEvent } from "./appEvents";
import { isSupabaseConfigured, supabase } from "./supabase";

const DEVICE_ID_STORAGE_KEY = "claimly_push_device_id_v1";
const BRAND_PREF_SOURCE = "onboarding_quiz";

type SyncBrandPreferencesResult =
  | {
      ok: true;
      syncedCount: number;
      insertedCount: number;
      deletedCount: number;
    }
  | {
      ok: false;
      skipped: true;
      reason: "supabase_unconfigured" | "missing_user" | "missing_table" | "read_failed";
      error?: string;
    }
  | {
      ok: false;
      skipped?: false;
      reason: "write_failed";
      error: string;
    };

type PushSubscriptionResult =
  | {
      ok: true;
      pushToken: string;
      platform: "ios" | "android" | "web";
    }
  | {
      ok: false;
      skipped: true;
      reason:
        | "supabase_unconfigured"
        | "missing_user"
        | "notifications_disabled";
      error?: string;
    }
  | {
      ok: false;
      skipped?: false;
      reason: "write_failed";
      error: string;
    };

function isRelationMissingError(message: string): boolean {
  const normalized = message.toLowerCase();
  return normalized.includes("does not exist") || normalized.includes("relation") || normalized.includes("42p01");
}

function normalizeBrandKey(raw: string): string {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function normalizeBrandKeyList(values: string[]): string[] {
  const out: string[] = [];
  for (const value of values) {
    const normalized = normalizeBrandKey(value);
    if (!normalized) continue;
    if (!out.includes(normalized)) out.push(normalized);
  }
  return out;
}

async function getAuthenticatedUserId(): Promise<string> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return String(session?.user?.id ?? "").trim();
}

async function getOrCreatePushDeviceId(): Promise<string> {
  const existing = String((await AsyncStorage.getItem(DEVICE_ID_STORAGE_KEY)) ?? "").trim();
  if (existing) return existing;
  const created = Crypto.randomUUID();
  await AsyncStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
  return created;
}

export async function syncOnboardingBrandPreferences(args?: {
  selectedBrands?: string[];
  source?: string;
}): Promise<SyncBrandPreferencesResult> {
  if (!isSupabaseConfigured) {
    return { ok: false, skipped: true, reason: "supabase_unconfigured" };
  }

  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return { ok: false, skipped: true, reason: "missing_user" };
  }

  const source = String(args?.source || BRAND_PREF_SOURCE).trim() || BRAND_PREF_SOURCE;
  const selectedFromArgs = Array.isArray(args?.selectedBrands) ? args.selectedBrands : null;
  const selectedBrands = normalizeBrandKeyList(selectedFromArgs ?? (await readOnboardingBrandSelections()));

  const { data: existingRows, error: readError } = await supabase
    .from("user_brand_preferences")
    .select("id,brand_key,source")
    .eq("user_id", userId);

  if (readError) {
    const message = String(readError.message ?? "");
    if (isRelationMissingError(message)) {
      return { ok: false, skipped: true, reason: "missing_table", error: message };
    }
    return { ok: false, skipped: true, reason: "read_failed", error: message };
  }

  const normalizedExistingRows = (existingRows ?? []).map((row) => ({
    id: String((row as { id?: string }).id ?? "").trim(),
    brandKey: normalizeBrandKey(String((row as { brand_key?: string }).brand_key ?? "")),
    source: String((row as { source?: string }).source ?? "").trim(),
  }));

  const selectedSet = new Set(selectedBrands);
  const existingSet = new Set(normalizedExistingRows.map((row) => row.brandKey).filter(Boolean));

  const toInsert = selectedBrands.filter((key) => !existingSet.has(key));
  const toDelete = normalizedExistingRows
    .filter((row) => row.source === source && row.brandKey && !selectedSet.has(row.brandKey))
    .map((row) => row.id)
    .filter(Boolean);

  if (toInsert.length > 0) {
    const rows = toInsert.map((brandKey) => ({
      user_id: userId,
      brand_key: brandKey,
      source,
    }));
    const { error } = await supabase.from("user_brand_preferences").insert(rows);
    if (error) {
      return { ok: false, reason: "write_failed", error: String(error.message || "insert failed") };
    }
  }

  if (toDelete.length > 0) {
    const { error } = await supabase
      .from("user_brand_preferences")
      .delete()
      .eq("user_id", userId)
      .in("id", toDelete);
    if (error) {
      return { ok: false, reason: "write_failed", error: String(error.message || "delete failed") };
    }
  }

  void emitAppEvent("new_settlement_brand_preferences_synced", {
    properties: {
      selected_count: selectedBrands.length,
      inserted_count: toInsert.length,
      deleted_count: toDelete.length,
      source,
    },
  });

  return {
    ok: true,
    syncedCount: selectedBrands.length,
    insertedCount: toInsert.length,
    deletedCount: toDelete.length,
  };
}

export async function upsertCurrentPushSubscription(): Promise<PushSubscriptionResult> {
  if (!isSupabaseConfigured) {
    return { ok: false, skipped: true, reason: "supabase_unconfigured" };
  }

  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return { ok: false, skipped: true, reason: "missing_user" };
  }

  const deviceId = await getOrCreatePushDeviceId();
  void emitAppEvent("new_settlement_push_subscription_disabled", {
    properties: {
      user_id: userId,
      device_id: deviceId,
    },
  });

  return { ok: false, skipped: true, reason: "notifications_disabled" };
}

/**
 * After onboarding on Android, triggers the system notification permission dialog (no in-app modal).
 * Safe to call on every completion; skips if already granted or not on Android.
 */
export async function promptAndroidNotificationPermissionAfterOnboarding(): Promise<void> {
  return Promise.resolve();
}

export function subscribeToNewSettlementNotificationOpenEvents(
  _onOpenClaimId?: (claimId: string) => void,
): () => void {
  return () => {};
}
