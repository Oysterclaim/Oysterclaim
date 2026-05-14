import { isSupabaseConfigured, supabase } from "./supabase";
import { logWarn } from "./runtimeLogger";

type DiscoveryFeedbackAction =
  | "removed_from_your_claims"
  | "opened_but_not_added"
  | "opened_and_added"
  | "marked_already_filed"
  | "marked_not_relevant"
  | "dismissed_notification";

export async function recordDiscoveryFeedback(args: {
  claimId: string;
  actionType: DiscoveryFeedbackAction;
  actionContext?: Record<string, unknown>;
  candidateSourceType?: string;
  candidateReasonCode?: string;
}): Promise<void> {
  const claimId = String(args.claimId || "").trim();
  if (!claimId) return;
  if (!isSupabaseConfigured) return;

  const {
    data: { session },
  } = await supabase.auth.getSession();
  const userId = String(session?.user?.id || "").trim();
  if (!userId) return;

  const { error } = await supabase.from("user_claim_candidate_feedback").insert({
    user_id: userId,
    claim_id: claimId,
    candidate_source_type: args.candidateSourceType ?? null,
    candidate_reason_code: args.candidateReasonCode ?? null,
    action_type: args.actionType,
    action_context: args.actionContext ?? {},
  });

  if (error) {
    logWarn("[discoveryFeedback] failed to persist feedback", error.message);
  }
}
