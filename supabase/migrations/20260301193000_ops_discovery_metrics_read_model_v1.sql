-- Day 7: Discovery instrumentation read models for beta validation.

BEGIN;

CREATE OR REPLACE VIEW public.ops_discovery_daily_v1 AS
SELECT
  DATE_TRUNC('day', e.created_at)::DATE AS day,
  COALESCE(NULLIF(e.properties->>'platform', ''), 'unknown') AS platform,
  COALESCE(NULLIF(e.properties->>'app_version', ''), 'unknown') AS app_version,
  COUNT(*) FILTER (WHERE e.event_name = 'discovery_candidates_loaded')::BIGINT AS discovery_snapshots,
  COUNT(*) FILTER (WHERE e.event_name = 'discovery_first_match_ready')::BIGINT AS first_match_ready_events,
  COUNT(*) FILTER (WHERE e.event_name = 'discovery_candidates_load_failed')::BIGINT AS discovery_load_failed,
  COUNT(*) FILTER (WHERE e.event_name = 'discovery_file_all_confirmed_tapped')::BIGINT AS file_all_tapped,
  COUNT(*) FILTER (WHERE e.event_name = 'discovery_file_all_confirmed_started')::BIGINT AS file_all_started,
  COUNT(*) FILTER (WHERE e.event_name = 'discovery_file_all_confirmed_blocked_payment')::BIGINT AS file_all_blocked_payment,
  COUNT(*) FILTER (WHERE e.event_name = 'discovery_feedback_reported')::BIGINT AS feedback_reported,
  COUNT(*) FILTER (WHERE e.event_name = 'queue_add_succeeded' AND e.properties->>'source' = 'discovery_card')::BIGINT
    AS queue_add_from_discovery_succeeded,
  COUNT(*) FILTER (WHERE e.event_name = 'queue_add_failed' AND e.properties->>'source' = 'discovery_card')::BIGINT
    AS queue_add_from_discovery_failed,
  ROUND(
    AVG(NULLIF(e.properties->>'elapsed_ms', '')::NUMERIC) FILTER (
      WHERE e.event_name IN ('discovery_candidates_loaded', 'discovery_first_match_ready')
        AND COALESCE(NULLIF(e.properties->>'elapsed_ms', ''), '') <> ''
    ),
    2
  ) AS avg_elapsed_ms,
  COALESCE(
    ROUND(
      (COUNT(*) FILTER (WHERE e.event_name = 'discovery_file_all_confirmed_started'))::NUMERIC
      / NULLIF((COUNT(*) FILTER (WHERE e.event_name = 'discovery_file_all_confirmed_tapped'))::NUMERIC, 0),
      5
    ),
    0
  ) AS file_all_start_rate,
  COALESCE(
    ROUND(
      (COUNT(*) FILTER (WHERE e.event_name = 'queue_add_succeeded' AND e.properties->>'source' = 'discovery_card'))::NUMERIC
      / NULLIF(
          (COUNT(*) FILTER (
            WHERE e.event_name IN ('queue_add_succeeded', 'queue_add_failed')
              AND e.properties->>'source' = 'discovery_card'
          ))::NUMERIC,
          0
        ),
      5
    ),
    0
  ) AS queue_add_from_discovery_success_rate
FROM public.app_events e
WHERE e.event_name IN (
  'discovery_candidates_loaded',
  'discovery_first_match_ready',
  'discovery_candidates_load_failed',
  'discovery_file_all_confirmed_tapped',
  'discovery_file_all_confirmed_started',
  'discovery_file_all_confirmed_blocked_payment',
  'discovery_feedback_reported',
  'queue_add_succeeded',
  'queue_add_failed'
)
GROUP BY 1, 2, 3;

COMMENT ON VIEW public.ops_discovery_daily_v1
  IS 'Daily aggressive-discovery beta validation KPIs from app_events.';

CREATE OR REPLACE VIEW public.ops_discovery_feedback_daily_v1 AS
SELECT
  DATE_TRUNC('day', e.created_at)::DATE AS day,
  COALESCE(NULLIF(e.properties->>'claim_id', ''), 'unknown') AS claim_id,
  COALESCE(NULLIF(e.properties->>'tier', ''), 'unknown') AS tier,
  COUNT(*)::BIGINT AS feedback_count
FROM public.app_events e
WHERE e.event_name = 'discovery_feedback_reported'
GROUP BY 1, 2, 3;

COMMENT ON VIEW public.ops_discovery_feedback_daily_v1
  IS 'Daily mismatch feedback counts by claim/tier for discovery calibration.';

COMMIT;
