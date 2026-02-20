export type ClaimModeDefault = "guided_webview" | "track_only";

export type ClaimStatus = "open" | "closed";

export type ClaimCard = {
  claim_id: string;
  brand: string;
  title: string;
  mode_default: ClaimModeDefault;
  status: ClaimStatus;
  deadline_date: string | null; // YYYY-MM-DD
  proof_required: boolean;
  official_info_url: string;
  official_claim_url: string;
  /** Max potential payout in USD (e.g. from settlement notice). null if unknown. */
  payout_up_to: number | null;
};

export type QueueStatus = "queued" | "submitted_user" | "paid" | "fee_paid";

