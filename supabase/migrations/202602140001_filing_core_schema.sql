-- Claimly Step 1: filing core schema + consent/audit fields.
-- This migration is designed to be re-runnable.
--
-- IMPORTANT:
-- - The RLS policies at the bottom are intentionally permissive for early-stage wiring.
-- - Replace them with auth-bound admin/user policies before production launch.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
-- Filing request lifecycle table
CREATE TABLE IF NOT EXISTS public.filing_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tracking_token TEXT NOT NULL UNIQUE,

  user_email TEXT NOT NULL,
  user_name TEXT NOT NULL,
  user_phone TEXT,
  user_address JSONB NOT NULL DEFAULT '{}'::jsonb,

  settlement_ids TEXT[] NOT NULL DEFAULT '{}'::text[],

  estimated_payout NUMERIC(10,2) NOT NULL DEFAULT 0,
  commission_rate NUMERIC(5,4) NOT NULL DEFAULT 0.20,
  expected_commission NUMERIC(10,2) NOT NULL DEFAULT 0,
  actual_payout NUMERIC(10,2),
  actual_commission NUMERIC(10,2),

  status TEXT NOT NULL DEFAULT 'ready_for_user_submission',
  consent_fee_accepted BOOLEAN NOT NULL DEFAULT FALSE,
  consent_monitoring_accepted BOOLEAN NOT NULL DEFAULT FALSE,
  consent_non_law_firm_accepted BOOLEAN NOT NULL DEFAULT FALSE,
  authorize_submit_on_behalf BOOLEAN NOT NULL DEFAULT FALSE,
  consent_accepted_at TIMESTAMPTZ,

  notes TEXT,
  audit_log JSONB NOT NULL DEFAULT '[]'::jsonb,

  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);
ALTER TABLE public.filing_requests
  DROP CONSTRAINT IF EXISTS filing_requests_status_check;
ALTER TABLE public.filing_requests
  ADD CONSTRAINT filing_requests_status_check
  CHECK (length(trim(status)) > 0);
ALTER TABLE public.filing_requests
  DROP CONSTRAINT IF EXISTS filing_requests_commission_rate_check;
ALTER TABLE public.filing_requests
  ADD CONSTRAINT filing_requests_commission_rate_check
  CHECK (commission_rate > 0 AND commission_rate <= 1);
CREATE INDEX IF NOT EXISTS idx_filing_requests_tracking_token ON public.filing_requests(tracking_token);
CREATE INDEX IF NOT EXISTS idx_filing_requests_status ON public.filing_requests(status);
CREATE INDEX IF NOT EXISTS idx_filing_requests_created_at ON public.filing_requests(created_at DESC);
COMMENT ON TABLE public.filing_requests IS 'Claim-level lifecycle records for Claimly filing operations.';
COMMENT ON COLUMN public.filing_requests.audit_log IS 'Append-only JSONB event list for request-level audit trail.';
-- Per-settlement claim item table
CREATE TABLE IF NOT EXISTS public.claim_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  filing_request_id UUID NOT NULL REFERENCES public.filing_requests(id) ON DELETE CASCADE,

  settlement_id TEXT NOT NULL,
  settlement_title TEXT NOT NULL,
  brand TEXT,

  estimated_payout NUMERIC(10,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  submitted_at TIMESTAMPTZ,
  deficiency_reason TEXT,

  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),

  UNIQUE(filing_request_id, settlement_id)
);
ALTER TABLE public.claim_items
  DROP CONSTRAINT IF EXISTS claim_items_status_check;
ALTER TABLE public.claim_items
  ADD CONSTRAINT claim_items_status_check
  CHECK (length(trim(status)) > 0);
CREATE INDEX IF NOT EXISTS idx_claim_items_filing_request_id ON public.claim_items(filing_request_id);
CREATE INDEX IF NOT EXISTS idx_claim_items_status ON public.claim_items(status);
CREATE INDEX IF NOT EXISTS idx_claim_items_submitted_at ON public.claim_items(submitted_at DESC);
COMMENT ON TABLE public.claim_items IS 'Per-settlement filing item status for each filing request.';
-- Updated-at trigger
CREATE OR REPLACE FUNCTION public.claimly_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_filing_requests_updated_at ON public.filing_requests;
CREATE TRIGGER trg_filing_requests_updated_at
BEFORE UPDATE ON public.filing_requests
FOR EACH ROW
EXECUTE FUNCTION public.claimly_set_updated_at();
DROP TRIGGER IF EXISTS trg_claim_items_updated_at ON public.claim_items;
CREATE TRIGGER trg_claim_items_updated_at
BEFORE UPDATE ON public.claim_items
FOR EACH ROW
EXECUTE FUNCTION public.claimly_set_updated_at();
-- Audit helper for server-side ops (optional)
CREATE OR REPLACE FUNCTION public.append_filing_audit_event(
  p_tracking_token TEXT,
  p_event TEXT,
  p_actor TEXT DEFAULT 'system',
  p_meta JSONB DEFAULT '{}'::jsonb
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_entry JSONB;
BEGIN
  v_entry := jsonb_build_object(
    'at', timezone('utc', now()),
    'event', p_event,
    'actor', p_actor,
    'meta', coalesce(p_meta, '{}'::jsonb)
  );

  UPDATE public.filing_requests
  SET audit_log = coalesce(audit_log, '[]'::jsonb) || jsonb_build_array(v_entry),
      updated_at = timezone('utc', now())
  WHERE tracking_token = upper(trim(p_tracking_token));
END;
$$;
COMMENT ON FUNCTION public.append_filing_audit_event(TEXT, TEXT, TEXT, JSONB)
  IS 'Appends structured audit events to filing_requests.audit_log by tracking token.';
-- RLS: permissive dev bootstrap (tighten before production)
ALTER TABLE public.filing_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.claim_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "dev filing_requests read" ON public.filing_requests;
DROP POLICY IF EXISTS "dev filing_requests insert" ON public.filing_requests;
DROP POLICY IF EXISTS "dev filing_requests update" ON public.filing_requests;
CREATE POLICY "dev filing_requests read"
  ON public.filing_requests
  FOR SELECT
  USING (true);
CREATE POLICY "dev filing_requests insert"
  ON public.filing_requests
  FOR INSERT
  WITH CHECK (true);
CREATE POLICY "dev filing_requests update"
  ON public.filing_requests
  FOR UPDATE
  USING (true)
  WITH CHECK (true);
DROP POLICY IF EXISTS "dev claim_items read" ON public.claim_items;
DROP POLICY IF EXISTS "dev claim_items insert" ON public.claim_items;
DROP POLICY IF EXISTS "dev claim_items update" ON public.claim_items;
CREATE POLICY "dev claim_items read"
  ON public.claim_items
  FOR SELECT
  USING (true);
CREATE POLICY "dev claim_items insert"
  ON public.claim_items
  FOR INSERT
  WITH CHECK (true);
CREATE POLICY "dev claim_items update"
  ON public.claim_items
  FOR UPDATE
  USING (true)
  WITH CHECK (true);
