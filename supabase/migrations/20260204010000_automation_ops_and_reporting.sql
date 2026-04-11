-- Automation Ops & Reporting
-- Feb 4, 2026

-- Ensure filing_attempts exists (some environments may not have applied earlier automation-table migrations).
CREATE TABLE IF NOT EXISTS public.filing_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  filing_request_id UUID NOT NULL REFERENCES public.filing_requests(id) ON DELETE CASCADE,
  settlement_id UUID NOT NULL REFERENCES public.settlements(id) ON DELETE CASCADE,
  method TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  confirmation_number TEXT,
  error_message TEXT,
  attempted_at TIMESTAMP DEFAULT NOW(),
  completed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_filing_attempts_request ON public.filing_attempts(filing_request_id);
CREATE INDEX IF NOT EXISTS idx_filing_attempts_settlement ON public.filing_attempts(settlement_id);
CREATE INDEX IF NOT EXISTS idx_filing_attempts_status ON public.filing_attempts(status);
ALTER TABLE public.filing_attempts ENABLE ROW LEVEL SECURITY;
-- If user_roles exists, enforce admin-only read/write on filing_attempts.
DO $$
BEGIN
  IF to_regclass('public.user_roles') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Admin read filing_attempts" ON public.filing_attempts';
    EXECUTE 'DROP POLICY IF EXISTS "Admin write filing_attempts" ON public.filing_attempts';

    EXECUTE '
      CREATE POLICY "Admin read filing_attempts"
        ON public.filing_attempts
        FOR SELECT
        USING (
          EXISTS (
            SELECT 1 FROM public.user_roles
            WHERE user_id = auth.uid() AND role = ''admin''
          )
        )
    ';

    EXECUTE '
      CREATE POLICY "Admin write filing_attempts"
        ON public.filing_attempts
        FOR ALL
        USING (
          EXISTS (
            SELECT 1 FROM public.user_roles
            WHERE user_id = auth.uid() AND role = ''admin''
          )
        )
    ';
  END IF;
END $$;
-- 1) Allow admins/users (with tracking token) to clear auto-file debug fields
--    so retries are easy to reason about.
CREATE OR REPLACE FUNCTION public.clear_claim_item_autofile_debug(
  p_tracking_token TEXT,
  p_claim_item_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_filing_request_id UUID;
BEGIN
  SELECT fr.id INTO v_filing_request_id
  FROM public.filing_requests fr
  WHERE fr.tracking_token = UPPER(p_tracking_token)
  LIMIT 1;

  IF v_filing_request_id IS NULL THEN
    RAISE EXCEPTION 'Invalid tracking token';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.claim_items ci
    WHERE ci.id = p_claim_item_id
      AND ci.filing_request_id = v_filing_request_id
  ) THEN
    RAISE EXCEPTION 'Claim item does not belong to this filing request';
  END IF;

  UPDATE public.claim_items
  SET
    auto_submit_response_code = NULL,
    auto_submit_response_snippet = NULL,
    auto_submit_screenshot_path = NULL,
    auto_submit_screenshot_url = NULL,
    updated_at = NOW()
  WHERE id = p_claim_item_id
    AND filing_request_id = v_filing_request_id;

  RETURN TRUE;
END;
$$;
GRANT EXECUTE ON FUNCTION public.clear_claim_item_autofile_debug(TEXT, UUID) TO anon, authenticated;
COMMENT ON FUNCTION public.clear_claim_item_autofile_debug IS 'Clears auto-file debug fields for a claim_item (token-scoped).';
-- 2) When a claim is submitted manually (user/admin), log it in filing_attempts
CREATE OR REPLACE FUNCTION public.insert_manual_filing_attempt(
  p_tracking_token TEXT,
  p_settlement_id UUID,
  p_note TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_filing_request_id UUID;
  v_attempt_id UUID;
BEGIN
  SELECT fr.id INTO v_filing_request_id
  FROM public.filing_requests fr
  WHERE fr.tracking_token = UPPER(p_tracking_token)
  LIMIT 1;

  IF v_filing_request_id IS NULL THEN
    RAISE EXCEPTION 'Invalid tracking token';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.filing_requests fr
    WHERE fr.id = v_filing_request_id
      AND p_settlement_id = ANY(fr.settlement_ids)
  ) THEN
    RAISE EXCEPTION 'Settlement is not part of this filing request';
  END IF;

  INSERT INTO public.filing_attempts (
    filing_request_id,
    settlement_id,
    method,
    status,
    error_message,
    attempted_at,
    completed_at
  )
  VALUES (
    v_filing_request_id,
    p_settlement_id,
    'manual',
    'success',
    p_note,
    NOW(),
    NOW()
  )
  RETURNING id INTO v_attempt_id;

  RETURN v_attempt_id;
END;
$$;
GRANT EXECUTE ON FUNCTION public.insert_manual_filing_attempt(TEXT, UUID, TEXT) TO anon, authenticated;
COMMENT ON FUNCTION public.insert_manual_filing_attempt IS 'Logs a manual filing_attempt (token-scoped) for auditability and reliability tracking.';
-- 3) Reporting view: latest attempt per settlement per filing request + rollup
CREATE OR REPLACE VIEW public.filing_request_latest_attempts AS
SELECT DISTINCT ON (fa.filing_request_id, fa.settlement_id)
  fa.filing_request_id,
  fa.settlement_id,
  fa.method,
  fa.status,
  fa.error_message,
  fa.attempted_at,
  fa.completed_at
FROM public.filing_attempts fa
ORDER BY fa.filing_request_id, fa.settlement_id, fa.attempted_at DESC;
CREATE OR REPLACE VIEW public.filing_request_automation_summary AS
SELECT
  fr.id AS filing_request_id,
  COUNT(*) FILTER (WHERE la.status = 'success') AS success_count,
  COUNT(*) FILTER (WHERE la.status = 'failed') AS failed_count,
  COUNT(*) FILTER (WHERE la.status = 'manual_fallback') AS manual_fallback_count,
  COUNT(*) FILTER (WHERE la.status = 'pending') AS pending_count,
  COUNT(*) AS total_attempted,
  MAX(la.attempted_at) AS last_attempted_at
FROM public.filing_requests fr
LEFT JOIN public.filing_request_latest_attempts la
  ON la.filing_request_id = fr.id
GROUP BY fr.id;
GRANT SELECT ON public.filing_request_latest_attempts TO authenticated;
GRANT SELECT ON public.filing_request_automation_summary TO authenticated;
