-- Filing Requests Table
-- Tracks commission-based filing requests with Stripe authorization

CREATE TABLE IF NOT EXISTS public.filing_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_email TEXT NOT NULL,
  settlement_ids UUID[] NOT NULL,
  
  -- Financial
  estimated_payout DECIMAL(10,2),
  commission_amount DECIMAL(10,2),
  commission_rate DECIMAL(3,2) DEFAULT 0.30,
  
  -- Stripe
  stripe_session_id TEXT,
  stripe_customer_id TEXT,
  stripe_payment_method_id TEXT,
  stripe_payment_intent_id TEXT,
  
  -- Status tracking
  status TEXT DEFAULT 'pending_authorization' CHECK (status IN (
    'pending_authorization',  -- User started checkout but hasn't authorized
    'authorized',            -- Card authorized, waiting for settlement payout
    'filing_in_progress',    -- We're actively filing the claims
    'claims_filed',          -- All claims submitted
    'settlement_received',   -- User confirmed they got paid
    'charged',               -- Commission collected
    'refunded',              -- Refunded (settlement didn't pay)
    'cancelled',             -- User cancelled
    'disputed'               -- User disputed the charge
  )),
  
  -- Claim tracking
  claims_filed_at TIMESTAMPTZ,
  settlement_received_at TIMESTAMPTZ,
  actual_payout DECIMAL(10,2),
  actual_commission DECIMAL(10,2),
  
  -- Auto-charge tracking
  auto_charge_date DATE, -- Date to auto-charge if no response
  charge_reminder_sent BOOLEAN DEFAULT FALSE,
  
  -- Metadata
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_filing_requests_email ON public.filing_requests(user_email);
CREATE INDEX IF NOT EXISTS idx_filing_requests_status ON public.filing_requests(status);
CREATE INDEX IF NOT EXISTS idx_filing_requests_stripe_session ON public.filing_requests(stripe_session_id);
CREATE INDEX IF NOT EXISTS idx_filing_requests_auto_charge ON public.filing_requests(auto_charge_date) 
  WHERE status = 'claims_filed' AND auto_charge_date IS NOT NULL;
-- RLS Policies
ALTER TABLE public.filing_requests ENABLE ROW LEVEL SECURITY;
-- Service role can do everything
CREATE POLICY "Service role full access on filing_requests" ON public.filing_requests
  FOR ALL USING (auth.role() = 'service_role');
-- Users can view their own requests (if we add auth later)
CREATE POLICY "Users can view own filing requests" ON public.filing_requests
  FOR SELECT USING (auth.jwt() ->> 'email' = user_email);
-- Trigger to update updated_at
CREATE OR REPLACE FUNCTION update_filing_requests_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS filing_requests_updated_at ON public.filing_requests;
CREATE TRIGGER filing_requests_updated_at
  BEFORE UPDATE ON public.filing_requests
  FOR EACH ROW
  EXECUTE FUNCTION update_filing_requests_updated_at();
-- Comments
COMMENT ON TABLE public.filing_requests IS 'Tracks claim filing requests with commission-based payment model';
COMMENT ON COLUMN public.filing_requests.auto_charge_date IS 'Date to automatically charge if user hasn''t confirmed settlement receipt';
