import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { readOnboardingBrandSelections } from "../storage/onboarding";
import { emitAppEvent } from "./appEvents";
import { isSupabaseConfigured, supabase } from "./supabase";

const DEVICE_ID_STORAGE_KEY = "claimly_push_device_id_v1";
const BRAND_PREF_SOURCE = "onboarding_quiz";

if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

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
        | "web_platform"
        | "simulator"
        | "missing_project_id"
        | "permissions_denied"
        | "token_unavailable";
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

function resolveExpoProjectId(): string {
  const fromEasConfig = String((Constants.easConfig as { projectId?: string } | null)?.projectId ?? "").trim();
  if (fromEasConfig) return fromEasConfig;
  const extra = (Constants.expoConfig as { extra?: { eas?: { projectId?: string } } } | null)?.extra;
  const fromExpoConfig = String(extra?.eas?.projectId ?? "").trim();
  return fromExpoConfig;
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

  if (Platform.OS === "web") {
    return { ok: false, skipped: true, reason: "web_platform" };
  }

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "default",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#217A55",
    });
  }

  if (!Device.isDevice) {
    return { ok: false, skipped: true, reason: "simulator" };
  }

  const projectId = resolveExpoProjectId();
  if (!projectId) {
    return { ok: false, skipped: true, reason: "missing_project_id" };
  }

  const permission = await Notifications.getPermissionsAsync();
  let finalStatus = permission.status;
  if (finalStatus !== "granted") {
    const requested = await Notifications.requestPermissionsAsync();
    finalStatus = requested.status;
  }

  if (finalStatus !== "granted") {
    return { ok: false, skipped: true, reason: "permissions_denied" };
  }

  let pushToken = "";
  try {
    const tokenResponse = await Notifications.getExpoPushTokenAsync({ projectId });
    pushToken = String(tokenResponse.data ?? "").trim();
  } catch (err) {
    return {
      ok: false,
      skipped: true,
      reason: "token_unavailable",
      error: err instanceof Error ? err.message : String(err),
    };
  }

  if (!pushToken) {
    return { ok: false, skipped: true, reason: "token_unavailable" };
  }

  const deviceId = await getOrCreatePushDeviceId();
  const platform: "ios" | "android" | "web" =
    Platform.OS === "ios" ? "ios" : Platform.OS === "android" ? "android" : "web";

  const { error } = await supabase.from("user_push_subscriptions").upsert(
    {
      user_id: userId,
      platform,
      push_token: pushToken,
      device_id: deviceId,
      status: "active",
      last_seen_at: new Date().toISOString(),
    },
    { onConflict: "user_id,push_token" },
  );

  if (error) {
    return { ok: false, reason: "write_failed", error: String(error.message || "upsert failed") };
  }

  void emitAppEvent("new_settlement_push_subscription_synced", {
    properties: {
      platform,
      has_token: true,
    },
  });

  return { ok: true, pushToken, platform };
}

/**
 * After onboarding on Android, triggers the system notification permission dialog (no in-app modal).
 * Safe to call on every completion; skips if already granted or not on Android.
 */
export async function promptAndroidNotificationPermissionAfterOnboarding(): Promise<void> {
  if (Platform.OS !== "android") return;
  try {
    await Notifications.setNotificationChannelAsync("default", {
      name: "default",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#217A55",
    });
  } catch {
    // Channel may already exist.
  }
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.status === "granted") return;
    await Notifications.requestPermissionsAsync();
  } catch {
    // Simulator / Expo Go edge cases.
  }
}

export function subscribeToNewSettlementNotificationOpenEvents(
  onOpenClaimId?: (claimId: string) => void,
): () => void {
  if (Platform.OS === "web") return () => {};

  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const data = (response.notification.request.content.data ?? {}) as Record<string, unknown>;
    const type = String(data.type ?? "").trim();
    if (type !== "new_settlement") return;

    const claimId = String(data.claim_id ?? "").trim();
    const deepLink = String(data.deep_link ?? "").trim();

    void emitAppEvent("new_settlement_notification_opened", {
      properties: {
        claim_id: claimId || null,
        has_deep_link: Boolean(deepLink),
      },
    });

    if (claimId && onOpenClaimId) {
      onOpenClaimId(claimId);
    }
  });

  return () => sub.remove();
}
