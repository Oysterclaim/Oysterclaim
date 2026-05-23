import AsyncStorage from "@react-native-async-storage/async-storage";
import * as StoreReview from "expo-store-review";
import { InteractionManager, Platform } from "react-native";
import { isFdroidBuild } from "./buildChannel";
import { emitAppEvent } from "./appEvents";
import { logWarn } from "./runtimeLogger";

const LAST_REQUESTED_KEY = "oyster_play_store_review_last_requested_at_v1";
/** Google may not show the dialog every time; avoid nagging between prompts. */
const COOLDOWN_MS = 90 * 24 * 60 * 60 * 1000;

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

export async function canRequestPlayStoreReview(): Promise<boolean> {
  if (isFdroidBuild || Platform.OS !== "android") return false;

  try {
    const available = await StoreReview.isAvailableAsync();
    if (!available) return false;

    const lastRaw = await AsyncStorage.getItem(LAST_REQUESTED_KEY);
    if (lastRaw) {
      const lastMs = Number(lastRaw);
      if (Number.isFinite(lastMs) && Date.now() - lastMs < COOLDOWN_MS) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Ask Google Play to show the native in-app review sheet.
 * Waits for UI to settle, then calls StoreReview.requestReview() (no custom star UI).
 */
export async function maybeRequestPlayStoreReviewAfterClaimSubmit(): Promise<boolean> {
  if (!(await canRequestPlayStoreReview())) {
    if (__DEV__) {
      logWarn("[Oyster] Play in-app review skipped (unavailable, cooldown, or not Play build)");
    }
    return false;
  }

  try {
    const hasAction =
      typeof StoreReview.hasAction === "function" ? await StoreReview.hasAction() : true;
    if (!hasAction) {
      if (__DEV__) {
        logWarn("[Oyster] Play in-app review skipped (hasAction false)");
      }
      return false;
    }
  } catch {
    // Continue — some devices omit hasAction; requestReview may still work.
  }

  await waitForIdleInteractions();

  try {
    void emitAppEvent("play_store_review_requested", {
      properties: { source: "post_claim_submit" },
    });

    await StoreReview.requestReview();
    await AsyncStorage.setItem(LAST_REQUESTED_KEY, String(Date.now()));
    return true;
  } catch (err) {
    if (__DEV__) {
      logWarn("[Oyster] Play in-app review request failed", err);
    }
    return false;
  }
}
