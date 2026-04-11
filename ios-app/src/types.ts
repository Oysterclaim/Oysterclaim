export type ClaimModeDefault = "guided_webview" | "track_only";

export type ClaimStatus = "open" | "closed";

export type ClaimIdRequirements = {
  /** True when the settlement commonly expects a notice/claim identifier. */
  requires_notice_id: boolean;
  /** If true, users can file through an alternate path without notice id. */
  allows_filing_without_notice: boolean;
  /** Display label for the notice identifier field (Claim ID / Notice ID / etc). */
  primary_label: string;
  /** Optional second credential shown on the notice gate (PIN / Passcode / etc). */
  secondary_label?: string;
  /** Raw secret key used by adapters (claim_id, claim_number, class_member_id, unique_id). */
  primary_secret_type?: string;
  /** Optional secondary secret key used by adapters (pin, passcode, etc). */
  secondary_secret_type?: string;
  /** Optional pattern example shown in "Help me find it". */
  id_format_example?: string;
  /** Sender/domain hints for inbox search guidance. */
  sender_examples?: string[];
  /** Subject hints for inbox search guidance. */
  subject_examples?: string[];
  /** Admin host hints for confidence/debug display. */
  admin_hosts?: string[];
  /** Optional explanatory message shown on "I never received a notice". */
  no_notice_message?: string;
  /** Optional direct URL for alternate no-notice filing path. */
  no_notice_path_url?: string;
  /** Privacy reassurance shown near optional Gmail detection entrypoint. */
  privacy_note?: string;
};

export type ClaimCard = {
  claim_id: string;
  brand: string;
  title: string;
  /** Primary market for this claim card; defaults to US when omitted. */
  country_code?: "US" | "CA";
  /** Optional US state / CA province gate. If present, user region must match one of these codes. */
  eligible_regions?: string[];
  /** Optional city gate. If present, user city must match one of these city names. */
  eligible_cities?: string[];
  mode_default: ClaimModeDefault;
  status: ClaimStatus;
  deadline_date: string | null; // YYYY-MM-DD
  /** Optional official deadline text when there is no single universal date. */
  deadline_display?: string;
  proof_required: boolean;
  official_info_url: string;
  official_claim_url: string;
  /** Max potential payout in USD (e.g. from settlement notice). null if unknown. */
  payout_up_to: number | null;
  /**
   * Inclusive window when payouts are typically distributed (YYYY-MM-DD).
   * Used to gate “Did you receive your payout?” on My Claims until we’re in range.
   */
  payout_estimate_start_date?: string | null;
  payout_estimate_end_date?: string | null;
  /** Optional metadata for high-conversion notice/claim ID flows. */
  id_requirements?: ClaimIdRequirements;
};

export type QueueStatus = "queued" | "submitted_user" | "paid" | "fee_paid";

export type UserClaimCandidateSource =
  | "hibp_mapped"
  | "courtlistener_inferred"
  | "onboarding_brand"
  | "gmail_notice";

export type UserClaimCandidateTier = "confirmed" | "likely" | "worth_checking" | "watchlist";

export type UserClaimCandidateEvidenceTier =
  | "T0_unbacked"
  | "T1_weak_inference"
  | "T2_source_matched"
  | "T3_multi_source";

export type UserClaimCandidateReasonCode =
  | "exact_hibp_name_match"
  | "exact_domain_match"
  | "legal_entity_match"
  | "court_case_linked"
  | "region_match"
  | "brand_selected"
  | "gmail_notice_detected"
  | "other";

export type UserClaimCandidate = {
  claim_id: string;
  source_type: UserClaimCandidateSource;
  confidence_tier: UserClaimCandidateTier;
  evidence_tier?: UserClaimCandidateEvidenceTier;
  reason_code: UserClaimCandidateReasonCode;
  reason_text?: string;
  is_hidden_in_your_claims?: boolean;
  is_hidden_in_browse?: boolean;
  source_emails?: string[];
  created_at?: string;
  updated_at?: string;
};

export type UserWatchItemStatus =
  | "watching"
  | "researching"
  | "claim_opened"
  | "no_active_path"
  | "dismissed";

export type UserWatchItem = {
  id: string;
  watch_key: string;
  entity_key?: string | null;
  related_claim_id?: string | null;
  source_type: "hibp" | "databreach" | "courtlistener" | "gmail";
  status: UserWatchItemStatus;
  breach_name: string;
  breach_domain?: string | null;
  source_email?: string | null;
  breach_date?: string | null;
  note?: string | null;
  first_seen_at: string;
  last_checked_at: string;
  created_at: string;
  updated_at: string;
};
