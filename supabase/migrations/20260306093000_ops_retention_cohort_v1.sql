-- App-level cohort retention read model (session-id proxy).
-- Tracks D1/D2/D7 retention from app_events.

BEGIN;

CREATE OR REPLACE VIEW public.ops_app_session_retention_cohort_daily_v1 AS
WITH first_event AS (
  SELECT DISTINCT ON (e.session_id)
    e.session_id,
    DATE_TRUNC('day', e.created_at)::DATE AS cohort_day,
    COALESCE(NULLIF(e.properties->>'platform', ''), 'unknown') AS platform,
    COALESCE(NULLIF(e.properties->>'app_version', ''), 'unknown') AS app_version
  FROM public.app_events e
  WHERE e.session_id IS NOT NULL
    AND e.session_id <> ''
  ORDER BY e.session_id, e.created_at ASC
),
activity_days AS (
  SELECT
    e.session_id,
    DATE_TRUNC('day', e.created_at)::DATE AS active_day
  FROM public.app_events e
  WHERE e.session_id IS NOT NULL
    AND e.session_id <> ''
  GROUP BY e.session_id, DATE_TRUNC('day', e.created_at)::DATE
),
session_retention AS (
  SELECT
    f.session_id,
    f.cohort_day,
    f.platform,
    f.app_version,
    MAX(CASE WHEN a.active_day = f.cohort_day + 1 THEN 1 ELSE 0 END) AS retained_d1,
    MAX(CASE WHEN a.active_day = f.cohort_day + 2 THEN 1 ELSE 0 END) AS retained_d2,
    MAX(CASE WHEN a.active_day = f.cohort_day + 7 THEN 1 ELSE 0 END) AS retained_d7
  FROM first_event f
  LEFT JOIN activity_days a
    ON a.session_id = f.session_id
  GROUP BY f.session_id, f.cohort_day, f.platform, f.app_version
)
SELECT
  s.cohort_day,
  s.platform,
  s.app_version,
  COUNT(*)::BIGINT AS cohort_size,
  SUM(s.retained_d1)::BIGINT AS day1_retained,
  SUM(s.retained_d2)::BIGINT AS day2_retained,
  SUM(s.retained_d7)::BIGINT AS day7_retained,
  COALESCE(
    ROUND(SUM(s.retained_d1)::NUMERIC / NULLIF(COUNT(*)::NUMERIC, 0), 5),
    0
  ) AS day1_retention_rate,
  COALESCE(
    ROUND(SUM(s.retained_d2)::NUMERIC / NULLIF(COUNT(*)::NUMERIC, 0), 5),
    0
  ) AS day2_retention_rate,
  COALESCE(
    ROUND(SUM(s.retained_d7)::NUMERIC / NULLIF(COUNT(*)::NUMERIC, 0), 5),
    0
  ) AS day7_retention_rate
FROM session_retention s
GROUP BY s.cohort_day, s.platform, s.app_version;

COMMENT ON VIEW public.ops_app_session_retention_cohort_daily_v1 IS
  'Daily app session-id cohort retention (D1/D2/D7) from app_events.';

CREATE OR REPLACE VIEW public.ops_app_session_retention_summary_v1 AS
SELECT
  COALESCE(SUM(cohort_size) FILTER (WHERE cohort_day <= CURRENT_DATE - 2), 0)::BIGINT AS matured_d2_cohort_size,
  COALESCE(SUM(day2_retained) FILTER (WHERE cohort_day <= CURRENT_DATE - 2), 0)::BIGINT AS matured_d2_retained,
  COALESCE(
    ROUND(
      (SUM(day2_retained) FILTER (WHERE cohort_day <= CURRENT_DATE - 2))::NUMERIC
      / NULLIF((SUM(cohort_size) FILTER (WHERE cohort_day <= CURRENT_DATE - 2))::NUMERIC, 0),
      5
    ),
    0
  ) AS blended_day2_retention_rate,
  COALESCE(SUM(cohort_size) FILTER (WHERE cohort_day <= CURRENT_DATE - 7), 0)::BIGINT AS matured_d7_cohort_size,
  COALESCE(SUM(day7_retained) FILTER (WHERE cohort_day <= CURRENT_DATE - 7), 0)::BIGINT AS matured_d7_retained,
  COALESCE(
    ROUND(
      (SUM(day7_retained) FILTER (WHERE cohort_day <= CURRENT_DATE - 7))::NUMERIC
      / NULLIF((SUM(cohort_size) FILTER (WHERE cohort_day <= CURRENT_DATE - 7))::NUMERIC, 0),
      5
    ),
    0
  ) AS blended_day7_retention_rate
FROM public.ops_app_session_retention_cohort_daily_v1;

COMMENT ON VIEW public.ops_app_session_retention_summary_v1 IS
  'Blended D2/D7 retention across fully matured cohorts.';

COMMIT;
