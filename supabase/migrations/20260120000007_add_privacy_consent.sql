-- Privacy Policy Consent Tracking
-- Stores user consent to privacy policy for PIPEDA compliance

ALTER TABLE public.filing_requests
  ADD COLUMN IF NOT EXISTS privacy_policy_accepted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS privacy_policy_accepted_ip TEXT,
  ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS terms_accepted_ip TEXT;
-- Index for compliance queries
CREATE INDEX IF NOT EXISTS idx_filing_requests_privacy_consent 
ON public.filing_requests(privacy_policy_accepted_at) 
WHERE privacy_policy_accepted_at IS NOT NULL;
COMMENT ON COLUMN public.filing_requests.privacy_policy_accepted_at IS 'When user accepted privacy policy (PIPEDA compliance).';
COMMENT ON COLUMN public.filing_requests.privacy_policy_accepted_ip IS 'IP address when privacy policy was accepted (for compliance records).';
COMMENT ON COLUMN public.filing_requests.terms_accepted_at IS 'When user accepted terms of service.';
COMMENT ON COLUMN public.filing_requests.terms_accepted_ip IS 'IP address when terms were accepted (for compliance records).';
