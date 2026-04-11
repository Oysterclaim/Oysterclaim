-- Add claim_email column to filing_requests
-- This is the Claimly email used on claim forms (e.g., claims+CLM-ABC123@claimly.com)
-- All settlement correspondence goes to this address, which we monitor.

ALTER TABLE public.filing_requests
  ADD COLUMN IF NOT EXISTS claim_email TEXT;
-- Index for looking up by claim email (used by inbound email webhook)
CREATE INDEX IF NOT EXISTS idx_filing_requests_claim_email
  ON public.filing_requests(claim_email)
  WHERE claim_email IS NOT NULL;
-- Function to generate claim email from tracking token
CREATE OR REPLACE FUNCTION generate_claim_email(p_tracking_token TEXT)
RETURNS TEXT AS $$
BEGIN
  -- Format: claims+CLM-XXXXXXXX@claimly.com
  RETURN 'claims+' || p_tracking_token || '@claimly.com';
END;
$$ LANGUAGE plpgsql IMMUTABLE;
-- Auto-set claim_email on insert/update (when tracking_token is set)
CREATE OR REPLACE FUNCTION set_claim_email()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.tracking_token IS NOT NULL AND NEW.claim_email IS NULL THEN
    NEW.claim_email := generate_claim_email(NEW.tracking_token);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trigger_set_claim_email ON public.filing_requests;
CREATE TRIGGER trigger_set_claim_email
  BEFORE INSERT OR UPDATE ON public.filing_requests
  FOR EACH ROW
  EXECUTE FUNCTION set_claim_email();
-- Backfill existing rows with tracking_token but no claim_email
UPDATE public.filing_requests
SET claim_email = generate_claim_email(tracking_token)
WHERE tracking_token IS NOT NULL AND claim_email IS NULL;
-- Add inbound_emails table to store raw emails for audit/debugging
CREATE TABLE IF NOT EXISTS public.inbound_emails (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_email TEXT NOT NULL,
  from_address TEXT,
  subject TEXT,
  body_text TEXT,
  body_html TEXT,
  received_at TIMESTAMPTZ DEFAULT NOW(),
  processed_at TIMESTAMPTZ,
  parsed_type TEXT, -- 'confirmation', 'info_request', 'payout_notice', 'unknown', 'no_token', 'filing_not_found'
  parsed_amount DECIMAL(10,2), -- Extracted payout amount if found
  filing_request_id UUID REFERENCES public.filing_requests(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_inbound_emails_claim_email ON public.inbound_emails(claim_email);
CREATE INDEX IF NOT EXISTS idx_inbound_emails_filing_request ON public.inbound_emails(filing_request_id);
CREATE INDEX IF NOT EXISTS idx_inbound_emails_created_at ON public.inbound_emails(created_at DESC);
-- RLS: Only service role can access inbound_emails
ALTER TABLE public.inbound_emails ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service role only on inbound_emails" ON public.inbound_emails
  FOR ALL USING (auth.role() = 'service_role');
-- Add columns to track payout detection
ALTER TABLE public.filing_requests
  ADD COLUMN IF NOT EXISTS actual_payout DECIMAL(10,2),
  ADD COLUMN IF NOT EXISTS settlement_received_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payout_notice_sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pre_charge_notice_sent_at TIMESTAMPTZ;
-- Add comments
COMMENT ON COLUMN public.filing_requests.claim_email IS 'Claimly email used on claim forms. All settlement correspondence comes here.';
COMMENT ON COLUMN public.filing_requests.actual_payout IS 'Settlement payout amount detected from settlement admin email.';
COMMENT ON COLUMN public.filing_requests.settlement_received_at IS 'Timestamp when we detected the settlement payout notice.';
COMMENT ON TABLE public.inbound_emails IS 'Raw inbound emails from settlement administrators. Parsed for status updates and payout detection.';
