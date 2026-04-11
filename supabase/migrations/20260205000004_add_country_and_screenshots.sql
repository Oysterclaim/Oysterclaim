-- Adds country tracking to filing_requests and screenshot evidence fields to claim_items.
-- Feb 4, 2026

-- Filing requests: store the quiz country so we can validate address formats and segment automation.
ALTER TABLE public.filing_requests
  ADD COLUMN IF NOT EXISTS country_code TEXT;
COMMENT ON COLUMN public.filing_requests.country_code IS 'User country context for this filing request (US or CA).';
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'filing_requests_country_code_check'
  ) THEN
    ALTER TABLE public.filing_requests
      ADD CONSTRAINT filing_requests_country_code_check
      CHECK (country_code IS NULL OR country_code IN ('US', 'CA'));
  END IF;
END $$;
-- Claim items: store a screenshot from browser automation (if available).
ALTER TABLE public.claim_items
  ADD COLUMN IF NOT EXISTS auto_submit_screenshot_path TEXT;
ALTER TABLE public.claim_items
  ADD COLUMN IF NOT EXISTS auto_submit_screenshot_url TEXT;
COMMENT ON COLUMN public.claim_items.auto_submit_screenshot_path IS 'Supabase Storage path for the latest browser-automation screenshot (private bucket).';
COMMENT ON COLUMN public.claim_items.auto_submit_screenshot_url IS 'Signed URL (may expire) for the latest browser-automation screenshot.';
