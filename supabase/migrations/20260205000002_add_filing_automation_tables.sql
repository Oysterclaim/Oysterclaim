-- Filing Automation Tables
-- Tracks which settlements support automation and filing attempts

-- Settlement filing methods - tracks automation capabilities per settlement
CREATE TABLE IF NOT EXISTS public.settlement_filing_methods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  settlement_id UUID NOT NULL REFERENCES public.settlements(id) ON DELETE CASCADE,
  filing_method TEXT NOT NULL, -- 'url_params', 'playwright', 'api', 'manual'
  form_url TEXT,
  field_mappings JSONB DEFAULT '{}'::jsonb, -- Maps customer fields to form fields
  confirmation_selector TEXT, -- CSS selector for success message
  last_tested_at TIMESTAMP,
  success_rate DECIMAL(5,2) DEFAULT 0, -- Track reliability (0-100)
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(settlement_id)
);
-- Filing attempts - tracks each attempt to file a claim
CREATE TABLE IF NOT EXISTS public.filing_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  filing_request_id UUID NOT NULL REFERENCES public.filing_requests(id) ON DELETE CASCADE,
  settlement_id UUID NOT NULL REFERENCES public.settlements(id) ON DELETE CASCADE,
  method TEXT NOT NULL, -- 'url_params', 'playwright', 'api', 'manual'
  status TEXT NOT NULL DEFAULT 'pending', -- 'pending', 'success', 'failed', 'manual_fallback'
  confirmation_number TEXT,
  error_message TEXT,
  attempted_at TIMESTAMP DEFAULT NOW(),
  completed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);
-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_filing_attempts_request ON public.filing_attempts(filing_request_id);
CREATE INDEX IF NOT EXISTS idx_filing_attempts_settlement ON public.filing_attempts(settlement_id);
CREATE INDEX IF NOT EXISTS idx_filing_attempts_status ON public.filing_attempts(status);
CREATE INDEX IF NOT EXISTS idx_settlement_filing_methods_settlement ON public.settlement_filing_methods(settlement_id);
-- RLS Policies
ALTER TABLE public.settlement_filing_methods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.filing_attempts ENABLE ROW LEVEL SECURITY;
-- IMPORTANT (PROD): do NOT allow public reads.
-- Admin UI uses authenticated Supabase session; enforce admin-only access.

-- Drop old policies if they exist (re-runnable migration safety)
DROP POLICY IF EXISTS "Allow public read on settlement_filing_methods" ON public.settlement_filing_methods;
DROP POLICY IF EXISTS "Allow admin write on settlement_filing_methods" ON public.settlement_filing_methods;
DROP POLICY IF EXISTS "Allow public read on filing_attempts" ON public.filing_attempts;
DROP POLICY IF EXISTS "Allow admin write on filing_attempts" ON public.filing_attempts;
-- Drop policies created by this migration (if it was partially applied before)
DROP POLICY IF EXISTS "Admin read settlement_filing_methods" ON public.settlement_filing_methods;
DROP POLICY IF EXISTS "Admin write settlement_filing_methods" ON public.settlement_filing_methods;
DROP POLICY IF EXISTS "Admin read filing_attempts" ON public.filing_attempts;
DROP POLICY IF EXISTS "Admin write filing_attempts" ON public.filing_attempts;
-- Admin-only read/write on settlement_filing_methods
CREATE POLICY "Admin read settlement_filing_methods"
  ON public.settlement_filing_methods
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );
CREATE POLICY "Admin write settlement_filing_methods"
  ON public.settlement_filing_methods
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );
-- Admin-only read/write on filing_attempts
CREATE POLICY "Admin read filing_attempts"
  ON public.filing_attempts
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );
CREATE POLICY "Admin write filing_attempts"
  ON public.filing_attempts
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );
-- Comments
COMMENT ON TABLE public.settlement_filing_methods IS 'Tracks automation capabilities for each settlement';
COMMENT ON TABLE public.filing_attempts IS 'Tracks each attempt to file a claim for a settlement';
