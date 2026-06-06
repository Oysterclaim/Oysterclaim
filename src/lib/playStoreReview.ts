import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as StoreReview from "expo-store-review";
import { InteractionManager, Linking, Platform } from "react-native";
import { isFdroidBuild } from "./buildChannel";
import { emitAppEvent } from "./appEvents";
import { logWarn } from "./runtimeLogger";

const LAST_REQUESTED_KEY = "oyster_play_store_review_last_requested_at_v1";
/** Google may not show the dialog every time; avoid nagging between prompts. */
const COOLDOWN_MS = 90 * 24 * 60 * 60 * 1000;
/** Play Store listing id — must match published app, not fdroid flavor package. */
const PLAY_STORE_PACKAGE = "com.anonymous.claimlynative";

function waitForIdleInteractions(): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      resolve();
    };
    InteractionManager.runAfterInteractions(finish);
    const timeout = setTimeout(finish, 1200);
  });
}

async function isInReviewCooldown(): Promise<boolean> {
  try {
    const lastRaw = await AsyncStorage.getItem(LAST_REQUESTED_KEY);
    if (!lastRaw) return false;
    const lastMs = Number(lastRaw);
    return Number.isFinite(lastMs) && Date.now() - lastMs < COOLDOWN_MS;
  } catch {
    return false;
  }
}

export async function canRequestPlayStoreReview(): Promise<boolean> {
  if (isFdroidBuild || Platform.OS !== "android") return false;

  try {
    if (await isInReviewCooldown()) return false;
    return await StoreReview.isAvailableAsync();
  } catch {
    return false;
  }
}

/**
 * Ask Google Play to show the native in-app review sheet.
 * Waits for UI to settle, then calls StoreReview.requestReview() (no custom star UI).
 */
function playStoreListingUrl(): string | null {
  const fromAndroid = String(
    (Constants.expoConfig?.android as { playStoreUrl?: string } | undefined)?.playStoreUrl ?? "",
  ).trim();
  if (fromAndroid.includes(PLAY_STORE_PACKAGE)) return fromAndroid;
  return `https://play.google.com/store/apps/details?id=${PLAY_STORE_PACKAGE}`;
}

async function openPlayStoreListingFallback(): Promise<boolean> {
  const url = playStoreListingUrl();
  if (!url) return false;
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}

async function markReviewRequested(): Promise<void> {
  try {
    await AsyncStorage.setItem(LAST_REQUESTED_KEY, String(Date.now()));
  } catch {
    // ignore
  }
}

/**
 * Profile path after user chose "Yes" on enjoying prompt.
 * Best-effort only — Google may not show the sheet (quota, internal track, device).
 * Falls back silently to the Play listing when the in-app API is unavailable.
 */
export async function requestPlayStoreReviewFromProfile(): Promise<{
  ok: boolean;
  usedInAppSheet: boolean;
}> {
  const source = "profile_rate_button";

  if (isFdroidBuild) {
    void emitAppEvent("play_store_review_skipped", {
      properties: { source, reason: "fdroid_build" },
    });
    return { ok: await openPlayStoreListingFallback(), usedInAppSheet: false };
  }

  if (Platform.OS !== "android" && Platform.OS !== "ios") {
    void emitAppEvent("play_store_review_skipped", {
      properties: { source, reason: "unsupported_platform" },
    });
    return { ok: false, usedInAppSheet: false };
  }

  try {
    const available = await StoreReview.isAvailableAsync();
    if (!available || (await isInReviewCooldown())) {
      void emitAppEvent("play_store_review_skipped", {
        properties: {
          source,
          reason: available ? "cooldown" : "store_review_unavailable",
        },
      });
      const opened = await openPlayStoreListingFallback();
      return { ok: opened, usedInAppSheet: false };
    }

    void emitAppEvent("play_store_review_api_called", {
      properties: { source, has_action: true, note: "user_initiated_profile" },
    });
    await StoreReview.requestReview();
    await markReviewRequested();
    void emitAppEvent("play_store_review_api_finished", {
      properties: { source },
    });
    return { ok: true, usedInAppSheet: true };
  } catch (err) {
    void emitAppEvent("play_store_review_skipped", {
      properties: {
        source,
        reason: "request_failed",
        message: err instanceof Error ? err.message : String(err),
      },
    });
    const opened = await openPlayStoreListingFallback();
    return { ok: opened, usedInAppSheet: false };
  }
}

export async function maybeRequestPlayStoreReviewAfterClaimSubmit(): Promise<boolean> {
  const source = "post_claim_submit";

  if (isFdroidBuild || Platform.OS !== "android") {
    void emitAppEvent("play_store_review_skipped", {
      properties: { source, reason: "unsupported_build" },
    });
    return false;
  }

  await waitForIdleInteractions();
  // Brief pause so the celebration screen is fully visible (Play needs a foreground Activity).
  await new Promise((resolve) => setTimeout(resolve, 400));

  const onCooldown = await isInReviewCooldown();
  if (!onCooldown) {
    try {
      const available = await StoreReview.isAvailableAsync();
      if (available) {
        void emitAppEvent("play_store_review_api_called", {
          properties: {
            source,
            has_action: true,
            note: "google_may_still_hide_ui",
          },
        });
        await StoreReview.requestReview();
        await markReviewRequested();
        void emitAppEvent("play_store_review_api_finished", {
          properties: { source },
        });
        return true;
      }
    } catch (err) {
      void emitAppEvent("play_store_review_skipped", {
        properties: {
          source,
          reason: "request_failed",
          message: err instanceof Error ? err.message : String(err),
        },
      });
      if (__DEV__) {
        logWarn("[Oyster] Play in-app review request failed", err);
      }
    }
  }

  void emitAppEvent("play_store_review_skipped", {
    properties: {
      source,
      reason: onCooldown ? "cooldown" : "unavailable_or_cooldown",
    },
  });
  if (__DEV__) {
    logWarn("[Oyster] Play in-app review skipped — opening Play listing fallback");
  }
  return openPlayStoreListingFallback();
}
