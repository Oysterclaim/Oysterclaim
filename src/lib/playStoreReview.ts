import AsyncStorage from "@react-native-async-storage/async-storage";
import * as StoreReview from "expo-store-review";
import { Platform } from "react-native";
import { isFdroidBuild } from "./buildChannel";
import { emitAppEvent } from "./appEvents";

const LAST_REQUESTED_KEY = "oyster_play_store_review_last_requested_at_v1";
/** Google may not show the dialog every time; avoid nagging between prompts. */
const COOLDOWN_MS = 90 * 24 * 60 * 60 * 1000;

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

export async function maybeRequestPlayStoreReviewAfterClaimSubmit(): Promise<boolean> {
  if (!(await canRequestPlayStoreReview())) return false;

  try {
    void emitAppEvent("play_store_review_requested", {
      properties: { source: "post_claim_submit" },
    });

    await StoreReview.requestReview();
    await AsyncStorage.setItem(LAST_REQUESTED_KEY, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}
