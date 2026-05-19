import AsyncStorage from "@react-native-async-storage/async-storage";
import { randomUUID } from "./cryptoUuid";
import { logWarn } from "./runtimeLogger";
import { isSupabaseConfigured, supabase } from "./supabase";

export type SubmissionSource = "webview_overlay" | "run_screen" | "auto_detection";
export type EvidenceTier =
  | "T0_attested"
  | "T1_notice_secret"
  | "T2_gmail_receipt"
  | "T3_gmail_notice_plus_receipt";

type RecordSubmissionOptions = {
  claimId: string;
  source: SubmissionSource;
  currentUrl?: string | null;
};

const SUBMISSION_TRACKING_SESSION_KEY = "claimly_submission_tracking_session_v1";
const DEFAULT_EVIDENCE_TIER: EvidenceTier = "T0_attested";

function sanitizeUrl(value: string | null | undefined): string | null {
  const raw = String(value || "").trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    parsed.search = "";
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return null;
  }
}

async function getOrCreateTrackingSessionId(): Promise<string> {
  const existing = await AsyncStorage.getItem(SUBMISSION_TRACKING_SESSION_KEY);
  const current = String(existing || "").trim();
  if (current) return current;
  const created = randomUUID();
  await AsyncStorage.setItem(SUBMISSION_TRACKING_SESSION_KEY, created);
  return created;
}

async function getCurrentUserId(): Promise<string | null> {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const userId = String(session?.user?.id || "").trim();
    return userId || null;
  } catch {
    return null;
  }
}

async function upsertUserClaimSubmission(
  userId: string,
  claimId: string,
  source: SubmissionSource,
  evidenceTier: EvidenceTier,
  currentUrl: string | null,
  nowIso: string,
): Promise<boolean> {
  try {
    const { error } = await supabase.from("user_claim_submissions").upsert(
      {
        user_id: userId,
        claim_id: claimId,
        status: "submitted_user",
        evidence_tier: evidenceTier,
        source,
        last_submitted_at: nowIso,
        last_submit_url: currentUrl,
        metadata: {
          source,
          submitted_at: nowIso,
          evidence_tier: evidenceTier,
        },
      },
      {
        onConflict: "user_id,claim_id",
        ignoreDuplicates: false,
      },
    );
    if (error) return false;
    return true;
  } catch {
    return false;
  }
}

async function emitSubmissionEvent(
  userId: string,
  claimId: string,
  source: SubmissionSource,
  evidenceTier: EvidenceTier,
  currentUrl: string | null,
  nowIso: string,
): Promise<void> {
  try {
    await supabase.from("app_events").insert({
      session_id: await getOrCreateTrackingSessionId(),
      event_name: "claim_submitted_user_attested",
      path: `/claims/${claimId}`,
      properties: {
        claim_id: claimId,
        source,
        submitted_at: nowIso,
        user_id: userId,
        evidence_tier: evidenceTier,
        url: currentUrl,
      },
    });
  } catch {
    // Best-effort only.
  }
}

export async function recordClaimSubmittedAttestation(
  options: RecordSubmissionOptions,
): Promise<void> {
  const claimId = String(options.claimId || "").trim();
  if (!claimId) return;
  if (!isSupabaseConfigured) return;

  const userId = await getCurrentUserId();
  if (!userId) return;

  const nowIso = new Date().toISOString();
  const currentUrl = sanitizeUrl(options.currentUrl);
  const evidenceTier = DEFAULT_EVIDENCE_TIER;

  const wroteSubmissionTable = await upsertUserClaimSubmission(
    userId,
    claimId,
    options.source,
    evidenceTier,
    currentUrl,
    nowIso,
  );

  // Always emit event history; this also acts as fallback if the table is missing.
  await emitSubmissionEvent(userId, claimId, options.source, evidenceTier, currentUrl, nowIso);

  if (!wroteSubmissionTable) {
    logWarn("[Oyster] user_claim_submissions upsert failed; used app_events fallback only");
  }
}
