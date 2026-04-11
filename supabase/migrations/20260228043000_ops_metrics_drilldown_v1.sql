-- Ops metrics drilldown v1
-- Step 5 of private metrics portal plan: claim-level detail rows + CSV-friendly output.

BEGIN;

CREATE OR REPLACE FUNCTION public.ops_kpi_drilldown_v1(
  p_window INTERVAL DEFAULT INTERVAL '7 days',
  p_claim_id TEXT DEFAULT NULL,
  p_platform TEXT DEFAULT NULL,
  p_app_version TEXT DEFAULT NULL,
  p_event_group TEXT DEFAULT NULL
)
RETURNS TABLE (
  claim_id TEXT,
  event_group TEXT,
  error_type TEXT,
  host TEXT,
  app_version TEXT,
  sessions_affected BIGINT,
  events_count BIGINT,
  last_seen_at TIMESTAMPTZ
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
  WITH normalized AS (
    SELECT
      e.claim_id,
      CASE
        WHEN e.event_name = 'run_error' THEN 'run_error'
        WHEN e.event_name = 'allowlist_blocked' THEN 'allowlist_blocked'
        WHEN e.event_name = 'opened_in_external_browser' THEN 'browser_handoff'
        ELSE 'other'
      END AS event_group,
      CASE
        WHEN e.event_name = 'run_error' THEN COALESCE(NULLIF(e.payload->>'source', ''), 'run_error')
        WHEN e.event_name = 'allowlist_blocked' THEN COALESCE(NULLIF(e.payload->>'reason', ''), 'allowlist_blocked')
        WHEN e.event_name = 'opened_in_external_browser' THEN COALESCE(NULLIF(e.payload->>'source', ''), 'opened_in_external_browser')
        ELSE e.event_name
      END AS error_type,
      COALESCE(NULLIF(e.host, ''), COALESCE(NULLIF(e.payload->>'host', ''), 'unknown')) AS host,
      COALESCE(NULLIF(e.app_version, ''), 'unknown') AS app_version,
      e.platform,
      e.session_id,
      e.created_at
    FROM public.adapter_runtime_events e
    WHERE e.created_at >= NOW() - p_window
      AND e.event_name IN ('run_error', 'allowlist_blocked', 'opened_in_external_browser')
      AND (p_claim_id IS NULL OR e.claim_id = p_claim_id)
      AND (p_platform IS NULL OR COALESCE(NULLIF(e.platform, ''), 'unknown') = p_platform)
      AND (p_app_version IS NULL OR COALESCE(NULLIF(e.app_version, ''), 'unknown') = p_app_version)
  )
  SELECT
    n.claim_id,
    n.event_group,
    n.error_type,
    n.host,
    n.app_version,
    COUNT(DISTINCT n.session_id)::BIGINT AS sessions_affected,
    COUNT(*)::BIGINT AS events_count,
    MAX(n.created_at) AS last_seen_at
  FROM normalized n
  WHERE (p_event_group IS NULL OR n.event_group = p_event_group)
  GROUP BY n.claim_id, n.event_group, n.error_type, n.host, n.app_version
  ORDER BY sessions_affected DESC, events_count DESC, last_seen_at DESC
  LIMIT 300;
END;
$$;

COMMENT ON FUNCTION public.ops_kpi_drilldown_v1(INTERVAL, TEXT, TEXT, TEXT, TEXT)
  IS 'Admin-only claim-level KPI drilldown rows (error type, host, app version) for ops dashboard.';

GRANT EXECUTE ON FUNCTION public.ops_kpi_drilldown_v1(INTERVAL, TEXT, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.ops_kpi_drilldown_v1(INTERVAL, TEXT, TEXT, TEXT, TEXT) TO service_role;

COMMIT;
