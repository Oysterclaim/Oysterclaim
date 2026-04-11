-- Secure dashboard access and token-based OTP/session tables.
-- Replaces permissive filing/claim policies with server/admin-only access.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS public.auth_code_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tracking_token TEXT NOT NULL REFERENCES public.filing_requests(tracking_token) ON DELETE CASCADE,
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 6,
  consumed_at TIMESTAMPTZ,
  requested_ip INET,
  requested_user_agent TEXT,
  delivery_status TEXT NOT NULL DEFAULT 'sent',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);
CREATE INDEX IF NOT EXISTS idx_auth_code_challenges_token_email_created
  ON public.auth_code_challenges(tracking_token, email, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_auth_code_challenges_active
  ON public.auth_code_challenges(tracking_token, email, expires_at DESC)
  WHERE consumed_at IS NULL;
COMMENT ON TABLE public.auth_code_challenges
  IS 'Short-lived one-time code challenges for dashboard access verification.';
COMMENT ON COLUMN public.auth_code_challenges.code_hash
  IS 'SHA-256 hash of OTP bound to token+email+server secret.';
CREATE TABLE IF NOT EXISTS public.device_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tracking_token TEXT NOT NULL REFERENCES public.filing_requests(tracking_token) ON DELETE CASCADE,
  email TEXT NOT NULL,
  selector TEXT NOT NULL UNIQUE,
  secret_hash TEXT NOT NULL,
  remember_device BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_ip INET,
  created_user_agent TEXT,
  last_seen_at TIMESTAMPTZ,
  last_seen_ip INET,
  last_seen_user_agent TEXT,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);
CREATE INDEX IF NOT EXISTS idx_device_sessions_selector ON public.device_sessions(selector);
CREATE INDEX IF NOT EXISTS idx_device_sessions_token_expires
  ON public.device_sessions(tracking_token, expires_at DESC)
  WHERE revoked_at IS NULL;
COMMENT ON TABLE public.device_sessions
  IS 'Opaque remember-device sessions keyed by selector+secret hash.';
ALTER TABLE public.auth_code_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.filing_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.claim_items ENABLE ROW LEVEL SECURITY;
-- Remove permissive development/public policies on filing_requests.
DROP POLICY IF EXISTS "Allow read by tracking token" ON public.filing_requests;
DROP POLICY IF EXISTS "dev filing_requests read" ON public.filing_requests;
DROP POLICY IF EXISTS "dev filing_requests insert" ON public.filing_requests;
DROP POLICY IF EXISTS "dev filing_requests update" ON public.filing_requests;
DROP POLICY IF EXISTS "Users can view own filing requests" ON public.filing_requests;
DROP POLICY IF EXISTS "Service role full access on filing_requests" ON public.filing_requests;
CREATE POLICY "service role full access on filing_requests"
  ON public.filing_requests
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_proc
    WHERE proname = 'has_role'
      AND pg_function_is_visible(oid)
  ) THEN
    EXECUTE '
      CREATE POLICY "admin read filing_requests"
      ON public.filing_requests
      FOR SELECT
      USING (public.has_role(auth.uid(), ''admin''))';
  END IF;
EXCEPTION
  WHEN duplicate_object THEN
    NULL;
END $$;
-- Remove permissive development/public policies on claim_items.
DROP POLICY IF EXISTS "dev claim_items read" ON public.claim_items;
DROP POLICY IF EXISTS "dev claim_items insert" ON public.claim_items;
DROP POLICY IF EXISTS "dev claim_items update" ON public.claim_items;
DROP POLICY IF EXISTS "Users can view claim items for their filing requests" ON public.claim_items;
DROP POLICY IF EXISTS "Users can insert claim items for their filing requests" ON public.claim_items;
DROP POLICY IF EXISTS "Users can update their own claim items" ON public.claim_items;
CREATE POLICY "service role full access on claim_items"
  ON public.claim_items
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_proc
    WHERE proname = 'has_role'
      AND pg_function_is_visible(oid)
  ) THEN
    EXECUTE '
      CREATE POLICY "admin read claim_items"
      ON public.claim_items
      FOR SELECT
      USING (public.has_role(auth.uid(), ''admin''))';
  END IF;
EXCEPTION
  WHEN duplicate_object THEN
    NULL;
END $$;
-- OTP/session tables are server-managed only.
DROP POLICY IF EXISTS "service role full access on auth_code_challenges" ON public.auth_code_challenges;
CREATE POLICY "service role full access on auth_code_challenges"
  ON public.auth_code_challenges
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');
DROP POLICY IF EXISTS "service role full access on device_sessions" ON public.device_sessions;
CREATE POLICY "service role full access on device_sessions"
  ON public.device_sessions
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');
