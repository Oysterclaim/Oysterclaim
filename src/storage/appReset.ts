import AsyncStorage from "@react-native-async-storage/async-storage";
import { resetOnboarding } from "./onboarding";
import { resetQueueState } from "./queue";
import { resetProfileStorage } from "./profile";
import { resetVaultStorage } from "./vault";
import { clearAllClaimFilingProgress } from "./claimFilingProgress";
import { clearPaymentMethod } from "./payment";
import { removeSecureItem } from "./secureKeyValue";

const RESET_ASYNC_KEYS: readonly string[] = [
  // Catalog + snapshots
  "claimly_claim_catalog_v1",
  "claimly_local_claims_snapshot_v1",
  "claimly_local_my_claims_snapshot_v1",

  // Browse/claims UI state
  "claimly_hidden_your_claim_ids_v1",
  "claimly_my_claims_dismissed_claim_ids_v1",
  "claimly_user_claim_candidates_v1",

  // Gmail connection cache
  "claimly_gmail_connection_v1",

  // Submission session id (telemetry)
  "claimly_submission_tracking_session_v1",

  // Manual outcomes
  "claimly_manual_payout_reports_v1",
  "claimly_outcome_fee_skipped_claim_ids_v1",

  // Payment-related non-secure flags
  "claimly_persistence_bonus_granted_v1",
  "claimly_persistence_bonus_remaining_v1",
  "claimly_submitted_claim_billing_unlock_v1",

  // Notifications device id
  "claimly_push_device_id_v1",
];

const RESET_SECURE_KEYS: readonly string[] = [
  // Secure OAuth attempt/session markers
  "claimly_oauth_attempts_v1",
  "claimly_oauth_security_session_v1",
];

export async function resetLocalAppExperience(): Promise<void> {
  // Keep this as "best-effort" so a single failing storage op doesn't block the reset.
  await Promise.allSettled([
    (async () => {
      await AsyncStorage.multiRemove([...RESET_ASYNC_KEYS]);
    })(),
    resetOnboarding(),
    resetQueueState(),
    resetProfileStorage(),
    resetVaultStorage(),
    clearAllClaimFilingProgress(),
    clearPaymentMethod(),
    (async () => {
      for (const key of RESET_SECURE_KEYS) {
        try {
          await removeSecureItem(key);
        } catch {
          // Best-effort only.
        }
      }
    })(),
  ]);
}

