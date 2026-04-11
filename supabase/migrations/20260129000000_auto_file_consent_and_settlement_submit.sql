-- Auto-file: consent to submit on behalf + per-settlement submit URL for server-side filing

-- Filing requests: user authorizes us to submit claims on their behalf
ALTER TABLE public.filing_requests
  ADD COLUMN IF NOT EXISTS authorize_submit_on_behalf BOOLEAN DEFAULT false;
COMMENT ON COLUMN public.filing_requests.authorize_submit_on_behalf IS 'User consented to Claimly submitting claim forms on their behalf using the information they provided.';
-- Settlements: optional URL we POST to for auto-filing (when set, we can submit the form server-side)
ALTER TABLE public.settlements
  ADD COLUMN IF NOT EXISTS claim_submit_url TEXT,
  ADD COLUMN IF NOT EXISTS claim_form_method TEXT DEFAULT 'post';
COMMENT ON COLUMN public.settlements.claim_submit_url IS 'Official claim form POST URL for auto-filing. When set, we submit the claim server-side with user data.';
COMMENT ON COLUMN public.settlements.claim_form_method IS 'HTTP method for claim submission: post (default) or get.';
