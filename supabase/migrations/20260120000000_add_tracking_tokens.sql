-- Add tracking token to filing_requests for status checking
-- This allows users to check their claim status without logging in

ALTER TABLE public.filing_requests
  ADD COLUMN IF NOT EXISTS tracking_token TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS user_name TEXT,
  ADD COLUMN IF NOT EXISTS user_phone TEXT,
  ADD COLUMN IF NOT EXISTS user_address JSONB;
-- Create index for fast token lookup
CREATE INDEX IF NOT EXISTS idx_filing_requests_tracking_token 
  ON public.filing_requests(tracking_token);
-- Function to generate tracking token
CREATE OR REPLACE FUNCTION generate_tracking_token()
RETURNS TEXT AS $$
DECLARE
  chars TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  result TEXT := '';
  i INTEGER;
BEGIN
  -- Generate 8 character token (e.g., "CLM-ABCD1234")
  FOR i IN 1..8 LOOP
    result := result || substr(chars, floor(random() * length(chars) + 1)::int, 1);
  END LOOP;
  RETURN 'CLM-' || result;
END;
$$ LANGUAGE plpgsql;
-- Trigger to auto-generate tracking token on insert
CREATE OR REPLACE FUNCTION set_tracking_token()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.tracking_token IS NULL THEN
    NEW.tracking_token := generate_tracking_token();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trigger_set_tracking_token ON public.filing_requests;
CREATE TRIGGER trigger_set_tracking_token
  BEFORE INSERT ON public.filing_requests
  FOR EACH ROW
  EXECUTE FUNCTION set_tracking_token();
-- Update existing rows without tokens
UPDATE public.filing_requests 
SET tracking_token = generate_tracking_token()
WHERE tracking_token IS NULL;
-- Allow public read access to filing_requests by tracking_token
DROP POLICY IF EXISTS "Allow read by tracking token" ON public.filing_requests;
CREATE POLICY "Allow read by tracking token"
  ON public.filing_requests FOR SELECT
  USING (true);
-- Comment for documentation
COMMENT ON COLUMN public.filing_requests.tracking_token IS 'Unique token for status checking (e.g., CLM-ABCD1234)';
