-- Ultimate automation: only POST when we have a verified form action URL.
-- Stops non-2xx from POSTing to landing pages (info_url) that aren't form endpoints.
-- See docs/ULTIMATE_FORM_AUTOMATION.md.

-- Settlements: verified submit URL + content type
ALTER TABLE public.settlements
  ADD COLUMN IF NOT EXISTS claim_submit_verified BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS claim_form_content_type TEXT DEFAULT 'form'
    CHECK (claim_form_content_type IN ('form', 'json'));
COMMENT ON COLUMN public.settlements.claim_submit_verified IS 'True only when claim_submit_url is the actual form action (discovered or manually set). When false, auto-file skips POST and sends pre-filled link only.';
COMMENT ON COLUMN public.settlements.claim_form_content_type IS 'Body type for POST: form (application/x-www-form-urlencoded) or json.';
-- Claim items: store last auto-submit result for debugging
ALTER TABLE public.claim_items
  ADD COLUMN IF NOT EXISTS auto_submit_response_code INT,
  ADD COLUMN IF NOT EXISTS auto_submit_response_snippet TEXT;
COMMENT ON COLUMN public.claim_items.auto_submit_response_code IS 'HTTP status from last auto-file POST attempt (for debugging).';
COMMENT ON COLUMN public.claim_items.auto_submit_response_snippet IS 'First ~500 chars of response body from last auto-file POST (for debugging).';
-- Do not POST to URLs we never verified (e.g. info_url used as submit URL)
UPDATE public.settlements
SET claim_submit_verified = false
WHERE claim_submit_url IS NOT NULL;
