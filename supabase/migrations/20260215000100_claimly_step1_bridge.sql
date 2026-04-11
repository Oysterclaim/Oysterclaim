-- Bridge migration for Claimly Step 1 fields on existing wealthsimple schema.
-- Safe additive changes only.

ALTER TABLE public.filing_requests
  ADD COLUMN IF NOT EXISTS expected_commission NUMERIC(10,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS consent_fee_accepted BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS consent_monitoring_accepted BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS consent_non_law_firm_accepted BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS consent_accepted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS audit_log JSONB DEFAULT '[]'::jsonb;
COMMENT ON COLUMN public.filing_requests.expected_commission IS 'Expected fee value at request creation time.';
COMMENT ON COLUMN public.filing_requests.consent_fee_accepted IS 'User accepted contingency fee terms.';
COMMENT ON COLUMN public.filing_requests.consent_monitoring_accepted IS 'User accepted monitoring / communications consent.';
COMMENT ON COLUMN public.filing_requests.consent_non_law_firm_accepted IS 'User accepted non-law-firm disclosure.';
COMMENT ON COLUMN public.filing_requests.consent_accepted_at IS 'Timestamp when the final consent bundle was accepted.';
COMMENT ON COLUMN public.filing_requests.audit_log IS 'Append-only JSONB event list for filing audit trail.';
ALTER TABLE public.claim_items
  ADD COLUMN IF NOT EXISTS settlement_title TEXT,
  ADD COLUMN IF NOT EXISTS brand TEXT,
  ADD COLUMN IF NOT EXISTS estimated_payout NUMERIC(10,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deficiency_reason TEXT;
ALTER TABLE public.claim_items
  DROP CONSTRAINT IF EXISTS claim_items_status_bridge_check;
ALTER TABLE public.claim_items
  ADD CONSTRAINT claim_items_status_bridge_check
  CHECK (status IN ('pending', 'submitted', 'deficiency', 'rejected'));
CREATE INDEX IF NOT EXISTS idx_claim_items_status_bridge ON public.claim_items(status);
CREATE INDEX IF NOT EXISTS idx_filing_requests_expected_commission ON public.filing_requests(expected_commission);
