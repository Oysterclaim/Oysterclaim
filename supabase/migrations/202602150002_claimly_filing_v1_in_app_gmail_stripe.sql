-- Claimly Filing v1: In-app submit adapters + Gmail monitoring + Stripe 48h collection.
-- Designed to be re-runnable and additive to the Step 1 filing schema.

-- Extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;
-- 1) Claim submit adapters (allowlist source of truth)
CREATE TABLE IF NOT EXISTS public.claim_submit_adapters (
  claim_id TEXT PRIMARY KEY,
  action_url TEXT NOT NULL,
  method TEXT NOT NULL DEFAULT 'post',
  encoding TEXT NOT NULL DEFAULT 'form',
  field_map JSONB NOT NULL DEFAULT '{}'::jsonb,
  static_fields JSONB NOT NULL DEFAULT '{}'::jsonb,
  submit_verified BOOLEAN NOT NULL DEFAULT FALSE,
  verified_at TIMESTAMPTZ,
  verified_by TEXT,
  trusted_sender_domains TEXT[] NOT NULL DEFAULT '{}'::text[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);
ALTER TABLE public.claim_submit_adapters
  DROP CONSTRAINT IF EXISTS claim_submit_adapters_method_check;
ALTER TABLE public.claim_submit_adapters
  ADD CONSTRAINT claim_submit_adapters_method_check
  CHECK (method IN ('post', 'get'));
ALTER TABLE public.claim_submit_adapters
  DROP CONSTRAINT IF EXISTS claim_submit_adapters_encoding_check;
ALTER TABLE public.claim_submit_adapters
  ADD CONSTRAINT claim_submit_adapters_encoding_check
  CHECK (encoding IN ('form'));
CREATE INDEX IF NOT EXISTS idx_claim_submit_adapters_verified ON public.claim_submit_adapters(submit_verified);
-- Reuse updated_at trigger if it exists; otherwise create it (Step 1 migration defines it).
CREATE OR REPLACE FUNCTION public.claimly_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_claim_submit_adapters_updated_at ON public.claim_submit_adapters;
CREATE TRIGGER trg_claim_submit_adapters_updated_at
BEFORE UPDATE ON public.claim_submit_adapters
FOR EACH ROW
EXECUTE FUNCTION public.claimly_set_updated_at();
-- 2) Submission attempts (evidence that the browser dispatched the POST)
CREATE TABLE IF NOT EXISTS public.submission_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  filing_request_id UUID NOT NULL REFERENCES public.filing_requests(id) ON DELETE CASCADE,
  claim_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'started',
  error TEXT,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);
ALTER TABLE public.submission_attempts
  DROP CONSTRAINT IF EXISTS submission_attempts_status_check;
ALTER TABLE public.submission_attempts
  ADD CONSTRAINT submission_attempts_status_check
  CHECK (status IN ('started', 'sent', 'failed'));
CREATE INDEX IF NOT EXISTS idx_submission_attempts_filing_request_id ON public.submission_attempts(filing_request_id);
CREATE INDEX IF NOT EXISTS idx_submission_attempts_claim_id ON public.submission_attempts(claim_id);
CREATE INDEX IF NOT EXISTS idx_submission_attempts_created_at ON public.submission_attempts(created_at DESC);
DROP TRIGGER IF EXISTS trg_submission_attempts_updated_at ON public.submission_attempts;
CREATE TRIGGER trg_submission_attempts_updated_at
BEFORE UPDATE ON public.submission_attempts
FOR EACH ROW
EXECUTE FUNCTION public.claimly_set_updated_at();
-- 3) Mailbox connections (Gmail OAuth)
-- NOTE: In the full model this should be auth.users.id. In this repo today we associate `user_id`
-- to the filing_request.id that initiated the connection, so everything remains keyed and auditable
-- without requiring full app auth in v1.
CREATE TABLE IF NOT EXISTS public.mailbox_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID,
  provider TEXT NOT NULL DEFAULT 'google',
  email TEXT,
  refresh_token_encrypted TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  last_scan_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);
ALTER TABLE public.mailbox_connections
  DROP CONSTRAINT IF EXISTS mailbox_connections_user_provider_unique;
ALTER TABLE public.mailbox_connections
  ADD CONSTRAINT mailbox_connections_user_provider_unique
  UNIQUE (user_id, provider);
ALTER TABLE public.mailbox_connections
  DROP CONSTRAINT IF EXISTS mailbox_connections_provider_check;
ALTER TABLE public.mailbox_connections
  ADD CONSTRAINT mailbox_connections_provider_check
  CHECK (provider IN ('google'));
ALTER TABLE public.mailbox_connections
  DROP CONSTRAINT IF EXISTS mailbox_connections_status_check;
ALTER TABLE public.mailbox_connections
  ADD CONSTRAINT mailbox_connections_status_check
  CHECK (status IN ('active', 'revoked'));
CREATE INDEX IF NOT EXISTS idx_mailbox_connections_user_id ON public.mailbox_connections(user_id);
CREATE INDEX IF NOT EXISTS idx_mailbox_connections_email ON public.mailbox_connections(email);
CREATE INDEX IF NOT EXISTS idx_mailbox_connections_status ON public.mailbox_connections(status);
DROP TRIGGER IF EXISTS trg_mailbox_connections_updated_at ON public.mailbox_connections;
CREATE TRIGGER trg_mailbox_connections_updated_at
BEFORE UPDATE ON public.mailbox_connections
FOR EACH ROW
EXECUTE FUNCTION public.claimly_set_updated_at();
-- 4) Email events (normalized)
CREATE TABLE IF NOT EXISTS public.email_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID,
  provider_message_id TEXT,
  from_domain TEXT,
  subject TEXT,
  received_at TIMESTAMPTZ,
  raw_excerpt TEXT,
  parsed JSONB NOT NULL DEFAULT '{}'::jsonb,
  confidence INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);
CREATE UNIQUE INDEX IF NOT EXISTS email_events_provider_message_id_unique
  ON public.email_events(provider_message_id)
  WHERE provider_message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_email_events_user_id ON public.email_events(user_id);
CREATE INDEX IF NOT EXISTS idx_email_events_received_at ON public.email_events(received_at DESC);
CREATE INDEX IF NOT EXISTS idx_email_events_from_domain ON public.email_events(from_domain);
-- 5) Extend filing_requests with Stripe + fee timing + payout evidence
ALTER TABLE public.filing_requests
  ADD COLUMN IF NOT EXISTS stripe_customer_id TEXT,
  ADD COLUMN IF NOT EXISTS stripe_payment_method_id TEXT,
  ADD COLUMN IF NOT EXISTS stripe_setup_session_id TEXT,
  ADD COLUMN IF NOT EXISTS stripe_setup_intent_id TEXT,
  ADD COLUMN IF NOT EXISTS stripe_setup_completed_at TIMESTAMPTZ,

  ADD COLUMN IF NOT EXISTS payout_detected_at TIMESTAMPTZ,

  ADD COLUMN IF NOT EXISTS fee_invoice_status TEXT NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS fee_invoice_amount NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS fee_invoice_created_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS fee_dispute_deadline_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS fee_disputed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS fee_stripe_payment_intent_id TEXT,
  ADD COLUMN IF NOT EXISTS fee_charged_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS fee_charge_failed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS fee_charge_last_error TEXT;
ALTER TABLE public.filing_requests
  DROP CONSTRAINT IF EXISTS filing_requests_fee_invoice_status_check;
ALTER TABLE public.filing_requests
  ADD CONSTRAINT filing_requests_fee_invoice_status_check
  CHECK (fee_invoice_status IN ('none', 'pending_48h', 'disputed', 'charging', 'charged', 'dunning', 'cancelled'));
CREATE INDEX IF NOT EXISTS idx_filing_requests_fee_invoice_status ON public.filing_requests(fee_invoice_status);
CREATE INDEX IF NOT EXISTS idx_filing_requests_fee_dispute_deadline_at ON public.filing_requests(fee_dispute_deadline_at);
CREATE INDEX IF NOT EXISTS idx_filing_requests_stripe_customer_id ON public.filing_requests(stripe_customer_id);
-- 6) Extend claim_items with in-app submission state + confirmation/payout evidence
ALTER TABLE public.claim_items
  ADD COLUMN IF NOT EXISTS submission_state TEXT NOT NULL DEFAULT 'not_started',
  ADD COLUMN IF NOT EXISTS submission_sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS confirmation_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payout_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payout_amount NUMERIC(10,2);
ALTER TABLE public.claim_items
  DROP CONSTRAINT IF EXISTS claim_items_submission_state_check;
ALTER TABLE public.claim_items
  ADD CONSTRAINT claim_items_submission_state_check
  CHECK (submission_state IN ('not_started', 'sent', 'confirmed', 'deficiency', 'rejected'));
CREATE INDEX IF NOT EXISTS idx_claim_items_submission_state ON public.claim_items(submission_state);
-- 7) RLS
-- Keep existing permissive dev policies for filing_requests/claim_items from Step 1 migration.
-- For new tables: default to locked down unless explicitly opened.

ALTER TABLE public.claim_submit_adapters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submission_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mailbox_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_events ENABLE ROW LEVEL SECURITY;
-- Allow anyone to SELECT verified adapters (allowlist only).
DROP POLICY IF EXISTS "public read verified claim_submit_adapters" ON public.claim_submit_adapters;
CREATE POLICY "public read verified claim_submit_adapters"
  ON public.claim_submit_adapters
  FOR SELECT
  USING (submit_verified = true);
-- Dev bootstrap: allow inserts/updates to adapters from the app while admin auth is not wired yet.
-- Tighten before production (admin-only).
DROP POLICY IF EXISTS "dev claim_submit_adapters write" ON public.claim_submit_adapters;
CREATE POLICY "dev claim_submit_adapters write"
  ON public.claim_submit_adapters
  FOR ALL
  USING (true)
  WITH CHECK (true);
-- No default policies for mailbox_connections/email_events/submission_attempts (service role / edge functions should write).
-- Dev bootstrap: allow app to write/read submission_attempts while auth/admin wiring is in progress.
DROP POLICY IF EXISTS "dev submission_attempts read" ON public.submission_attempts;
DROP POLICY IF EXISTS "dev submission_attempts insert" ON public.submission_attempts;
DROP POLICY IF EXISTS "dev submission_attempts update" ON public.submission_attempts;
CREATE POLICY "dev submission_attempts read"
  ON public.submission_attempts
  FOR SELECT
  USING (true);
CREATE POLICY "dev submission_attempts insert"
  ON public.submission_attempts
  FOR INSERT
  WITH CHECK (true);
CREATE POLICY "dev submission_attempts update"
  ON public.submission_attempts
  FOR UPDATE
  USING (true)
  WITH CHECK (true);
