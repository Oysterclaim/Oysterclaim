-- Ops metrics read model v1
-- Step 2 of private metrics portal plan: query-friendly KPI views + admin-only RPC.

BEGIN;

-- Helper used by ops dashboard RPCs.
CREATE OR REPLACE FUNCTION public.current_user_is_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN FALSE;
  END IF;

  IF to_regclass('public.user_roles') IS NULL THEN
    RETURN FALSE;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role = 'admin'
  );
END;
$$;

COMMENT ON FUNCTION public.current_user_is_admin()
  IS 'Returns true when the current authenticated user has admin role.';

-- Ensure admin read access to the telemetry tables used by ops read models.
DO $$
BEGIN
  IF to_regclass('public.adapter_runtime_events') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Admin read adapter_runtime_events" ON public.adapter_runtime_events';
    EXECUTE '
      CREATE POLICY "Admin read adapter_runtime_events"
      ON public.adapter_runtime_events
      FOR SELECT
      TO authenticated
      USING (public.current_user_is_admin())
    ';
  END IF;

  IF to_regclass('public.user_claim_submissions') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Admin read user_claim_submissions" ON public.user_claim_submissions';
    EXECUTE '
      CREATE POLICY "Admin read user_claim_submissions"
      ON public.user_claim_submissions
      FOR SELECT
      TO authenticated
      USING (public.current_user_is_admin())
    ';
  END IF;
END $$;

-- Session-level runner rollup used by multiple dashboard queries.
CREATE OR REPLACE VIEW public.ops_runner_session_rollup_v1 AS
SELECT
  e.session_id,
  MIN(e.created_at) AS session_started_at,
  MAX(e.created_at) AS session_ended_at,
  MAX(e.claim_id) AS claim_id,
  MAX(COALESCE(NULLIF(e.platform, ''), 'unknown')) AS platform,
  MAX(COALESCE(NULLIF(e.app_version, ''), 'unknown')) AS app_version,
  BOOL_OR(e.event_name = 'submit_attested') AS has_submit_attested,
  BOOL_OR(e.event_name = 'allowlist_blocked') AS has_allowlist_blocked,
  BOOL_OR(e.event_name = 'opened_in_external_browser') AS has_browser_handoff,
  BOOL_OR(e.event_name = 'run_error') AS has_run_error
FROM public.adapter_runtime_events e
GROUP BY e.session_id;

COMMENT ON VIEW public.ops_runner_session_rollup_v1
  IS 'Runner session rollup from adapter_runtime_events for dashboard analytics.';

-- Daily runner metrics by claim/platform/app version.
CREATE OR REPLACE VIEW public.ops_runner_kpi_daily_v1 AS
SELECT
  DATE_TRUNC('day', r.session_started_at)::DATE AS day,
  r.claim_id,
  r.platform,
  r.app_version,
  COUNT(*)::BIGINT AS runner_sessions_started,
  COUNT(*) FILTER (WHERE r.has_submit_attested)::BIGINT AS submit_attested_sessions,
  COUNT(*) FILTER (WHERE r.has_allowlist_blocked)::BIGINT AS allowlist_blocked_sessions,
  COUNT(*) FILTER (WHERE r.has_browser_handoff)::BIGINT AS browser_handoff_sessions,
  COUNT(*) FILTER (WHERE r.has_run_error)::BIGINT AS run_error_sessions,
  COALESCE(
    ROUND(
      (COUNT(*) FILTER (WHERE r.has_submit_attested))::NUMERIC / NULLIF(COUNT(*)::NUMERIC, 0),
      5
    ),
    0
  ) AS submit_attestation_rate,
  COALESCE(
    ROUND(
      (COUNT(*) FILTER (WHERE r.has_allowlist_blocked))::NUMERIC / NULLIF(COUNT(*)::NUMERIC, 0),
      5
    ),
    0
  ) AS allowlist_block_rate,
  COALESCE(
    ROUND(
      (COUNT(*) FILTER (WHERE r.has_browser_handoff))::NUMERIC / NULLIF(COUNT(*)::NUMERIC, 0),
      5
    ),
    0
  ) AS browser_handoff_rate,
  COALESCE(
    ROUND(
      (COUNT(*) FILTER (WHERE r.has_run_error))::NUMERIC / NULLIF(COUNT(*)::NUMERIC, 0),
      5
    ),
    0
  ) AS run_error_rate
FROM public.ops_runner_session_rollup_v1 r
GROUP BY 1, 2, 3, 4;

COMMENT ON VIEW public.ops_runner_kpi_daily_v1
  IS 'Daily runner KPI metrics for dashboard trend charts.';

-- Daily queue-add reliability metrics.
CREATE OR REPLACE VIEW public.ops_queue_add_daily_v1 AS
SELECT
  DATE_TRUNC('day', e.created_at)::DATE AS day,
  COALESCE(NULLIF(e.properties->>'platform', ''), 'unknown') AS platform,
  COALESCE(NULLIF(e.properties->>'app_version', ''), 'unknown') AS app_version,
  COUNT(*) FILTER (WHERE e.event_name = 'queue_add_attempted')::BIGINT AS queue_add_attempted,
  COUNT(*) FILTER (WHERE e.event_name = 'queue_add_failed')::BIGINT AS queue_add_failed,
  COALESCE(
    ROUND(
      (COUNT(*) FILTER (WHERE e.event_name = 'queue_add_failed'))::NUMERIC /
      NULLIF((COUNT(*) FILTER (WHERE e.event_name = 'queue_add_attempted'))::NUMERIC, 0),
      5
    ),
    0
  ) AS queue_add_failure_rate
FROM public.app_events e
WHERE e.event_name IN ('queue_add_attempted', 'queue_add_failed')
GROUP BY 1, 2, 3;

COMMENT ON VIEW public.ops_queue_add_daily_v1
  IS 'Daily queue-add reliability metrics from app_events.';

-- Daily submitted-claims metric.
CREATE OR REPLACE VIEW public.ops_user_claim_submissions_daily_v1 AS
SELECT
  DATE_TRUNC('day', u.last_submitted_at)::DATE AS day,
  u.claim_id,
  COUNT(*)::BIGINT AS submitted_rows,
  COUNT(DISTINCT u.user_id)::BIGINT AS users_submitted
FROM public.user_claim_submissions u
GROUP BY 1, 2;

COMMENT ON VIEW public.ops_user_claim_submissions_daily_v1
  IS 'Daily submitted-claim counts for product ops tracking.';

-- Admin-only KPI snapshot RPC used by the private metrics page.
CREATE OR REPLACE FUNCTION public.ops_kpi_snapshot_v1(
  p_window INTERVAL DEFAULT INTERVAL '7 days',
  p_claim_id TEXT DEFAULT NULL,
  p_platform TEXT DEFAULT NULL,
  p_app_version TEXT DEFAULT NULL
)
RETURNS TABLE (
  window_start TIMESTAMPTZ,
  window_end TIMESTAMPTZ,
  runner_sessions_started BIGINT,
  submit_attested_sessions BIGINT,
  submit_attestation_rate NUMERIC(6,5),
  allowlist_blocked_sessions BIGINT,
  allowlist_block_rate NUMERIC(6,5),
  browser_handoff_sessions BIGINT,
  browser_handoff_rate NUMERIC(6,5),
  run_error_sessions BIGINT,
  run_error_rate NUMERIC(6,5),
  user_submitted_claims BIGINT,
  queue_add_attempted BIGINT,
  queue_add_failed BIGINT,
  queue_add_failure_rate NUMERIC(6,5)
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.current_user_is_admin() THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  RETURN QUERY
  WITH runner AS (
    SELECT r.*
    FROM public.ops_runner_session_rollup_v1 r
    WHERE r.session_started_at >= NOW() - p_window
      AND (p_claim_id IS NULL OR r.claim_id = p_claim_id)
      AND (p_platform IS NULL OR r.platform = p_platform)
      AND (p_app_version IS NULL OR r.app_version = p_app_version)
  ),
  queue_add AS (
    SELECT
      COUNT(*) FILTER (WHERE e.event_name = 'queue_add_attempted')::BIGINT AS attempted,
      COUNT(*) FILTER (WHERE e.event_name = 'queue_add_failed')::BIGINT AS failed
    FROM public.app_events e
    WHERE e.created_at >= NOW() - p_window
      AND e.event_name IN ('queue_add_attempted', 'queue_add_failed')
      AND (p_platform IS NULL OR COALESCE(NULLIF(e.properties->>'platform', ''), 'unknown') = p_platform)
      AND (p_app_version IS NULL OR COALESCE(NULLIF(e.properties->>'app_version', ''), 'unknown') = p_app_version)
  ),
  submitted AS (
    SELECT COUNT(DISTINCT (u.user_id, u.claim_id))::BIGINT AS submitted_claims
    FROM public.user_claim_submissions u
    WHERE u.last_submitted_at >= NOW() - p_window
      AND (p_claim_id IS NULL OR u.claim_id = p_claim_id)
  )
  SELECT
    NOW() - p_window AS window_start,
    NOW() AS window_end,
    COUNT(*)::BIGINT AS runner_sessions_started,
    COUNT(*) FILTER (WHERE runner.has_submit_attested)::BIGINT AS submit_attested_sessions,
    COALESCE(
      ROUND(
        (COUNT(*) FILTER (WHERE runner.has_submit_attested))::NUMERIC / NULLIF(COUNT(*)::NUMERIC, 0),
        5
      ),
      0
    )::NUMERIC(6,5) AS submit_attestation_rate,
    COUNT(*) FILTER (WHERE runner.has_allowlist_blocked)::BIGINT AS allowlist_blocked_sessions,
    COALESCE(
      ROUND(
        (COUNT(*) FILTER (WHERE runner.has_allowlist_blocked))::NUMERIC / NULLIF(COUNT(*)::NUMERIC, 0),
        5
      ),
      0
    )::NUMERIC(6,5) AS allowlist_block_rate,
    COUNT(*) FILTER (WHERE runner.has_browser_handoff)::BIGINT AS browser_handoff_sessions,
    COALESCE(
      ROUND(
        (COUNT(*) FILTER (WHERE runner.has_browser_handoff))::NUMERIC / NULLIF(COUNT(*)::NUMERIC, 0),
        5
      ),
      0
    )::NUMERIC(6,5) AS browser_handoff_rate,
    COUNT(*) FILTER (WHERE runner.has_run_error)::BIGINT AS run_error_sessions,
    COALESCE(
      ROUND(
        (COUNT(*) FILTER (WHERE runner.has_run_error))::NUMERIC / NULLIF(COUNT(*)::NUMERIC, 0),
        5
      ),
      0
    )::NUMERIC(6,5) AS run_error_rate,
    (SELECT submitted_claims FROM submitted) AS user_submitted_claims,
    (SELECT attempted FROM queue_add) AS queue_add_attempted,
    (SELECT failed FROM queue_add) AS queue_add_failed,
    COALESCE(
      ROUND(
        (SELECT failed FROM queue_add)::NUMERIC / NULLIF((SELECT attempted FROM queue_add)::NUMERIC, 0),
        5
      ),
      0
    )::NUMERIC(6,5) AS queue_add_failure_rate
  FROM runner;
END;
$$;

COMMENT ON FUNCTION public.ops_kpi_snapshot_v1(INTERVAL, TEXT, TEXT, TEXT)
  IS 'Admin-only KPI snapshot for private metrics dashboard.';

GRANT EXECUTE ON FUNCTION public.ops_kpi_snapshot_v1(INTERVAL, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.ops_kpi_snapshot_v1(INTERVAL, TEXT, TEXT, TEXT) TO service_role;

COMMIT;

