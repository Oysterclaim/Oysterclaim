-- Auto-file evidence + email fallback support
-- Feb 5, 2026

-- Claim items: store evidence for automated submissions
ALTER TABLE public.claim_items
  ADD COLUMN IF NOT EXISTS auto_submit_strategy TEXT,
  ADD COLUMN IF NOT EXISTS auto_submit_status TEXT CHECK (auto_submit_status IN ('succeeded', 'failed')),
  ADD COLUMN IF NOT EXISTS auto_submit_confirmation_number TEXT,
  ADD COLUMN IF NOT EXISTS auto_submit_response_status INT,
  ADD COLUMN IF NOT EXISTS auto_submit_response_snippet TEXT,
  ADD COLUMN IF NOT EXISTS auto_submit_error TEXT,
  ADD COLUMN IF NOT EXISTS auto_submit_attempted_at TIMESTAMPTZ;
COMMENT ON COLUMN public.claim_items.auto_submit_strategy IS 'Strategy used by Claimly automation: http | browser | email.';
COMMENT ON COLUMN public.claim_items.auto_submit_status IS 'Result of Claimly automated attempt (succeeded|failed).';
COMMENT ON COLUMN public.claim_items.auto_submit_confirmation_number IS 'Best-effort confirmation/reference number extracted from response.';
COMMENT ON COLUMN public.claim_items.auto_submit_response_snippet IS 'Truncated response HTML/text snippet for debugging/verification.';
-- Storage bucket for evidence (screenshots/PDFs). Service role can always access.
-- Note: this is best-effort; bucket policies are managed in Supabase Storage.
DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    INSERT INTO storage.buckets (id, name, public)
    VALUES ('autofile-evidence', 'autofile-evidence', false)
    ON CONFLICT (id) DO NOTHING;
  END IF;
END $$;
