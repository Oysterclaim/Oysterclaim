import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { isDonationEnabled } from "./donations";
import { isFdroidBuild } from "./buildChannel";
import { canRequestPlayStoreReview } from "./playStoreReview";
import type { QueueStatus } from "../types";

/** Play review only on the first N lifetime claim filings. */
export const POST_SUBMIT_REVIEW_MAX_INDEX = 2;
/** No extra prompts between review window and donation phase. */
export const POST_SUBMIT_DONATION_MIN_INDEX = 6;
const DONATION_LAST_PROMPT_KEY = "oyster_post_submit_donation_last_prompt_at_v1";
/** After the donation phase starts, avoid asking on every subsequent filing. */
const DONATION_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;

export type PostSubmitPromptAction = "play_review" | "donation" | "none";

export function countLifetimeSubmissions(
  statusById: Record<string, QueueStatus | undefined>,
): number {
  let count = 0;
  for (const status of Object.values(statusById)) {
    if (status === "submitted_user" || status === "paid" || status === "fee_paid") count += 1;
  }
  return count;
}

async function canPromptPostSubmitDonation(): Promise<boolean> {
  if (!isDonationEnabled()) return false;
  try {
    const lastRaw = await AsyncStorage.getItem(DONATION_LAST_PROMPT_KEY);
    if (!lastRaw) return true;
    const lastMs = Number(lastRaw);
    return !Number.isFinite(lastMs) || Date.now() - lastMs >= DONATION_COOLDOWN_MS;
  } catch {
    return false;
  }
}

export async function markPostSubmitDonationPrompted(): Promise<void> {
  try {
    await AsyncStorage.setItem(DONATION_LAST_PROMPT_KEY, String(Date.now()));
  } catch {
    // ignore
  }
}

/**
 * Post-celebration prompt cadence (Play/Android store builds):
 * - filings 1–2: Play Store review (when API available + review cooldown allows)
 * - filings 3–5: celebration only
 * - filing 6+: support/donation (30-day cooldown between prompts)
 */
export async function resolvePostClaimSubmitPromptAction(
  lifetimeSubmitIndex: number,
): Promise<PostSubmitPromptAction> {
  if (isFdroidBuild || Platform.OS !== "android") return "none";

  if (lifetimeSubmitIndex <= POST_SUBMIT_REVIEW_MAX_INDEX) {
    if (await canRequestPlayStoreReview()) return "play_review";
    return "none";
  }

  if (lifetimeSubmitIndex < POST_SUBMIT_DONATION_MIN_INDEX) return "none";

  if (await canPromptPostSubmitDonation()) return "donation";
  return "none";
}
