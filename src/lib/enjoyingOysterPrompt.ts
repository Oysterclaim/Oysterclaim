import { emitAppEvent } from "./appEvents";
import {
  maybeRequestPlayStoreReviewAfterClaimSubmit,
  requestPlayStoreReviewFromProfile,
} from "./playStoreReview";

export type EnjoyingPromptSource = "profile_rate_button" | "post_claim_submit";

/**
 * After user taps "Yes" on the enjoying prompt — best-effort in-app review only.
 * Does not promise the Google sheet appeared (quota / internal testing).
 */
export async function runEnjoyingOysterPositivePath(source: EnjoyingPromptSource): Promise<void> {
  void emitAppEvent("enjoying_oyster_prompt_yes", { properties: { source } });

  if (source === "profile_rate_button") {
    await requestPlayStoreReviewFromProfile();
    return;
  }

  await maybeRequestPlayStoreReviewAfterClaimSubmit();
}

export function trackEnjoyingOysterPromptShown(source: EnjoyingPromptSource): void {
  void emitAppEvent("enjoying_oyster_prompt_shown", { properties: { source } });
}

export function trackEnjoyingOysterPromptNo(source: EnjoyingPromptSource): void {
  void emitAppEvent("enjoying_oyster_prompt_no", { properties: { source } });
}
