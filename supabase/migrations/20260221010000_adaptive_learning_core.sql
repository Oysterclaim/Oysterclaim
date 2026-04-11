-- Claimly Adaptive Learning System - Core Schema
-- Creates telemetry, aggregation, patch/release, and incident tables.

BEGIN;

CREATE TABLE IF NOT EXISTS public.adapter_runtime_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  session_id TEXT NOT NULL,
  claim_id TEXT NOT NULL,
  adapter_version TEXT NOT NULL,
  event_name TEXT NOT NULL,
  step_id TEXT NULL,
  url TEXT NULL,
  host TEXT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  app_version TEXT NULL,
  platform TEXT NULL,
  market_country TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_adapter_runtime_events_created_at
  ON public.adapter_runtime_events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_adapter_runtime_events_claim_version_created
  ON public.adapter_runtime_events (claim_id, adapter_version, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_adapter_runtime_events_event_created
  ON public.adapter_runtime_events (event_name, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_adapter_runtime_events_session_created
  ON public.adapter_runtime_events (session_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_adapter_runtime_events_host_created
  ON public.adapter_runtime_events (host, created_at DESC);

ALTER TABLE public.adapter_runtime_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users insert own adapter_runtime_events" ON public.adapter_runtime_events;
CREATE POLICY "Users insert own adapter_runtime_events"
  ON public.adapter_runtime_events
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

COMMENT ON TABLE public.adapter_runtime_events IS 'Per-session WebView runtime telemetry used for adaptive learning.';
COMMENT ON COLUMN public.adapter_runtime_events.payload IS 'Sanitized metadata only. No sensitive field values.';

CREATE TABLE IF NOT EXISTS public.adapter_field_stats (
  claim_id TEXT NOT NULL,
  adapter_version TEXT NOT NULL,
  host TEXT NOT NULL DEFAULT '',
  step_id TEXT NOT NULL DEFAULT '',
  field_key TEXT NOT NULL DEFAULT '',
  selector TEXT NOT NULL DEFAULT '',
  samples_total INTEGER NOT NULL DEFAULT 0,
  target_found_count INTEGER NOT NULL DEFAULT 0,
  value_applied_count INTEGER NOT NULL DEFAULT 0,
  value_rejected_count INTEGER NOT NULL DEFAULT 0,
  fallback_applied_count INTEGER NOT NULL DEFAULT 0,
  already_present_count INTEGER NOT NULL DEFAULT 0,
  submit_attested_sessions INTEGER NOT NULL DEFAULT 0,
  last_success_at TIMESTAMPTZ NULL,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  selector_rank_suggested INTEGER NULL,
  confidence_score NUMERIC(6,5) NULL,
  PRIMARY KEY (claim_id, adapter_version, host, step_id, field_key, selector)
);

ALTER TABLE public.adapter_field_stats ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.adapter_field_stats IS 'Aggregated selector-level performance stats for each adapter field.';

CREATE TABLE IF NOT EXISTS public.adapter_health_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  claim_id TEXT NOT NULL,
  adapter_version TEXT NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  window_end TIMESTAMPTZ NOT NULL,
  score NUMERIC(5,2) NOT NULL,
  step_detection_rate NUMERIC(6,5) NOT NULL,
  required_prefill_hit_rate NUMERIC(6,5) NOT NULL,
  submit_attestation_rate NUMERIC(6,5) NOT NULL,
  browser_fallback_rate NUMERIC(6,5) NOT NULL,
  allowlist_block_rate NUMERIC(6,5) NOT NULL,
  sample_sessions INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_adapter_health_snapshots_claim_version_created
  ON public.adapter_health_snapshots (claim_id, adapter_version, created_at DESC);

ALTER TABLE public.adapter_health_snapshots ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.adapter_health_snapshots IS 'Rolling health score snapshots for each adapter version.';

CREATE TABLE IF NOT EXISTS public.adapter_candidate_patches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  claim_id TEXT NOT NULL,
  base_adapter_version TEXT NOT NULL,
  patch_type TEXT NOT NULL,
  patch_payload JSONB NOT NULL,
  confidence NUMERIC(6,5) NOT NULL,
  expected_uplift NUMERIC(6,5) NULL,
  impact_scope JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending',
  reviewed_by UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ NULL,
  review_notes TEXT NULL,
  CONSTRAINT adapter_candidate_patches_status_check
    CHECK (status IN ('pending', 'approved', 'rejected', 'applied'))
);

CREATE INDEX IF NOT EXISTS idx_adapter_candidate_patches_claim_status
  ON public.adapter_candidate_patches (claim_id, status, created_at DESC);

ALTER TABLE public.adapter_candidate_patches ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.adapter_candidate_patches IS 'Machine-suggested adapter changes pending human review.';

CREATE TABLE IF NOT EXISTS public.adapter_release_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  claim_id TEXT NOT NULL,
  adapter_version TEXT NOT NULL,
  release_stage TEXT NOT NULL,
  rollout_percent INTEGER NOT NULL DEFAULT 0,
  change_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  triggered_by TEXT NULL,
  CONSTRAINT adapter_release_history_stage_check
    CHECK (release_stage IN ('draft', 'qa', 'canary', 'live', 'rolled_back')),
  CONSTRAINT adapter_release_history_rollout_percent_check
    CHECK (rollout_percent >= 0 AND rollout_percent <= 100)
);

CREATE INDEX IF NOT EXISTS idx_adapter_release_history_claim_created
  ON public.adapter_release_history (claim_id, created_at DESC);

ALTER TABLE public.adapter_release_history ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.adapter_release_history IS 'Governed release lifecycle for adapter versions.';

CREATE TABLE IF NOT EXISTS public.adapter_incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  claim_id TEXT NOT NULL,
  adapter_version TEXT NOT NULL,
  severity TEXT NOT NULL,
  reason TEXT NOT NULL,
  metric_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'open',
  resolved_at TIMESTAMPTZ NULL,
  CONSTRAINT adapter_incidents_severity_check
    CHECK (severity IN ('warning', 'critical')),
  CONSTRAINT adapter_incidents_status_check
    CHECK (status IN ('open', 'acknowledged', 'resolved'))
);

CREATE INDEX IF NOT EXISTS idx_adapter_incidents_claim_status_created
  ON public.adapter_incidents (claim_id, status, created_at DESC);

ALTER TABLE public.adapter_incidents ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.adapter_incidents IS 'Operational incidents raised by adaptive guardrails.';

-- Admin read/write policies if role table exists (keeps migration re-runnable across environments).
DO $$
BEGIN
  IF to_regclass('public.user_roles') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Admin read adapter_field_stats" ON public.adapter_field_stats';
    EXECUTE 'DROP POLICY IF EXISTS "Admin write adapter_field_stats" ON public.adapter_field_stats';
    EXECUTE 'DROP POLICY IF EXISTS "Admin read adapter_health_snapshots" ON public.adapter_health_snapshots';
    EXECUTE 'DROP POLICY IF EXISTS "Admin write adapter_health_snapshots" ON public.adapter_health_snapshots';
    EXECUTE 'DROP POLICY IF EXISTS "Admin read adapter_candidate_patches" ON public.adapter_candidate_patches';
    EXECUTE 'DROP POLICY IF EXISTS "Admin write adapter_candidate_patches" ON public.adapter_candidate_patches';
    EXECUTE 'DROP POLICY IF EXISTS "Admin read adapter_release_history" ON public.adapter_release_history';
    EXECUTE 'DROP POLICY IF EXISTS "Admin write adapter_release_history" ON public.adapter_release_history';
    EXECUTE 'DROP POLICY IF EXISTS "Admin read adapter_incidents" ON public.adapter_incidents';
    EXECUTE 'DROP POLICY IF EXISTS "Admin write adapter_incidents" ON public.adapter_incidents';

    EXECUTE '
      CREATE POLICY "Admin read adapter_field_stats"
      ON public.adapter_field_stats
      FOR SELECT
      USING (
        EXISTS (
          SELECT 1 FROM public.user_roles
          WHERE user_id = auth.uid() AND role = ''admin''
        )
      )
    ';
    EXECUTE '
      CREATE POLICY "Admin write adapter_field_stats"
      ON public.adapter_field_stats
      FOR ALL
      USING (
        EXISTS (
          SELECT 1 FROM public.user_roles
          WHERE user_id = auth.uid() AND role = ''admin''
        )
      )
    ';

    EXECUTE '
      CREATE POLICY "Admin read adapter_health_snapshots"
      ON public.adapter_health_snapshots
      FOR SELECT
      USING (
        EXISTS (
          SELECT 1 FROM public.user_roles
          WHERE user_id = auth.uid() AND role = ''admin''
        )
      )
    ';
    EXECUTE '
      CREATE POLICY "Admin write adapter_health_snapshots"
      ON public.adapter_health_snapshots
      FOR ALL
      USING (
        EXISTS (
          SELECT 1 FROM public.user_roles
          WHERE user_id = auth.uid() AND role = ''admin''
        )
      )
    ';

    EXECUTE '
      CREATE POLICY "Admin read adapter_candidate_patches"
      ON public.adapter_candidate_patches
      FOR SELECT
      USING (
        EXISTS (
          SELECT 1 FROM public.user_roles
          WHERE user_id = auth.uid() AND role = ''admin''
        )
      )
    ';
    EXECUTE '
      CREATE POLICY "Admin write adapter_candidate_patches"
      ON public.adapter_candidate_patches
      FOR ALL
      USING (
        EXISTS (
          SELECT 1 FROM public.user_roles
          WHERE user_id = auth.uid() AND role = ''admin''
        )
      )
    ';

    EXECUTE '
      CREATE POLICY "Admin read adapter_release_history"
      ON public.adapter_release_history
      FOR SELECT
      USING (
        EXISTS (
          SELECT 1 FROM public.user_roles
          WHERE user_id = auth.uid() AND role = ''admin''
        )
      )
    ';
    EXECUTE '
      CREATE POLICY "Admin write adapter_release_history"
      ON public.adapter_release_history
      FOR ALL
      USING (
        EXISTS (
          SELECT 1 FROM public.user_roles
          WHERE user_id = auth.uid() AND role = ''admin''
        )
      )
    ';

    EXECUTE '
      CREATE POLICY "Admin read adapter_incidents"
      ON public.adapter_incidents
      FOR SELECT
      USING (
        EXISTS (
          SELECT 1 FROM public.user_roles
          WHERE user_id = auth.uid() AND role = ''admin''
        )
      )
    ';
    EXECUTE '
      CREATE POLICY "Admin write adapter_incidents"
      ON public.adapter_incidents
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

CREATE OR REPLACE FUNCTION public.refresh_adapter_field_stats(p_window INTERVAL DEFAULT INTERVAL '72 hours')
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rows INTEGER := 0;
BEGIN
  WITH event_base AS (
    SELECT
      e.claim_id,
      e.adapter_version,
      COALESCE(e.host, '') AS host,
      COALESCE(e.step_id, '') AS step_id,
      COALESCE(e.payload->>'field_key', '') AS field_key,
      COALESCE(e.payload->>'selector', '') AS selector,
      COUNT(*) AS samples_total,
      COUNT(*) FILTER (WHERE e.event_name = 'prefill_target_found') AS target_found_count,
      COUNT(*) FILTER (WHERE e.event_name = 'prefill_value_applied') AS value_applied_count,
      COUNT(*) FILTER (WHERE e.event_name = 'prefill_value_rejected') AS value_rejected_count,
      COUNT(*) FILTER (WHERE e.event_name = 'prefill_fallback_applied') AS fallback_applied_count,
      COUNT(*) FILTER (WHERE e.event_name = 'prefill_already_present') AS already_present_count,
      COUNT(DISTINCT e.session_id) FILTER (WHERE e.event_name = 'submit_attested') AS submit_attested_sessions,
      MAX(e.created_at) FILTER (WHERE e.event_name = 'prefill_value_applied') AS last_success_at,
      MAX(e.created_at) AS last_seen_at
    FROM public.adapter_runtime_events e
    WHERE e.created_at >= NOW() - p_window
      AND e.event_name IN (
        'prefill_target_found',
        'prefill_value_applied',
        'prefill_value_rejected',
        'prefill_fallback_applied',
        'prefill_already_present',
        'submit_attested'
      )
    GROUP BY
      e.claim_id,
      e.adapter_version,
      COALESCE(e.host, ''),
      COALESCE(e.step_id, ''),
      COALESCE(e.payload->>'field_key', ''),
      COALESCE(e.payload->>'selector', '')
  ),
  scored AS (
    SELECT
      b.*,
      CASE
        WHEN (b.value_applied_count + b.value_rejected_count) = 0 THEN 0.50000
        ELSE ROUND(((b.value_applied_count + 1)::NUMERIC / (b.value_applied_count + b.value_rejected_count + 2)::NUMERIC), 5)
      END AS confidence_score
    FROM event_base b
  ),
  ranked AS (
    SELECT
      s.*,
      ROW_NUMBER() OVER (
        PARTITION BY s.claim_id, s.adapter_version, s.host, s.step_id, s.field_key
        ORDER BY s.confidence_score DESC, s.value_applied_count DESC, s.selector ASC
      ) AS selector_rank_suggested
    FROM scored s
  )
  INSERT INTO public.adapter_field_stats (
    claim_id,
    adapter_version,
    host,
    step_id,
    field_key,
    selector,
    samples_total,
    target_found_count,
    value_applied_count,
    value_rejected_count,
    fallback_applied_count,
    already_present_count,
    submit_attested_sessions,
    last_success_at,
    last_seen_at,
    selector_rank_suggested,
    confidence_score
  )
  SELECT
    r.claim_id,
    r.adapter_version,
    r.host,
    r.step_id,
    r.field_key,
    r.selector,
    r.samples_total,
    r.target_found_count,
    r.value_applied_count,
    r.value_rejected_count,
    r.fallback_applied_count,
    r.already_present_count,
    r.submit_attested_sessions,
    r.last_success_at,
    r.last_seen_at,
    r.selector_rank_suggested,
    r.confidence_score
  FROM ranked r
  ON CONFLICT (claim_id, adapter_version, host, step_id, field_key, selector)
  DO UPDATE SET
    samples_total = EXCLUDED.samples_total,
    target_found_count = EXCLUDED.target_found_count,
    value_applied_count = EXCLUDED.value_applied_count,
    value_rejected_count = EXCLUDED.value_rejected_count,
    fallback_applied_count = EXCLUDED.fallback_applied_count,
    already_present_count = EXCLUDED.already_present_count,
    submit_attested_sessions = EXCLUDED.submit_attested_sessions,
    last_success_at = EXCLUDED.last_success_at,
    last_seen_at = EXCLUDED.last_seen_at,
    selector_rank_suggested = EXCLUDED.selector_rank_suggested,
    confidence_score = EXCLUDED.confidence_score;

  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows;
END;
$$;

COMMENT ON FUNCTION public.refresh_adapter_field_stats(INTERVAL)
  IS 'Aggregates runtime telemetry into selector-level field stats.';

CREATE OR REPLACE FUNCTION public.refresh_adapter_health_snapshots(p_window INTERVAL DEFAULT INTERVAL '24 hours')
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rows INTEGER := 0;
BEGIN
  WITH session_rollup AS (
    SELECT
      e.claim_id,
      e.adapter_version,
      e.session_id,
      BOOL_OR(e.event_name = 'step_detected') AS has_step_detected,
      BOOL_OR(e.event_name = 'step_not_detected') AS has_step_not_detected,
      BOOL_OR(e.event_name = 'submit_attested') AS has_submit_attested,
      BOOL_OR(e.event_name = 'opened_in_external_browser') AS has_browser_fallback,
      BOOL_OR(e.event_name = 'allowlist_blocked') AS has_allowlist_block,
      COUNT(*) FILTER (WHERE e.event_name = 'prefill_value_applied') AS prefill_applied_count,
      COUNT(*) FILTER (
        WHERE e.event_name IN ('prefill_target_missing', 'prefill_value_rejected')
      ) AS prefill_failed_count
    FROM public.adapter_runtime_events e
    WHERE e.created_at >= NOW() - p_window
    GROUP BY e.claim_id, e.adapter_version, e.session_id
  ),
  aggregated AS (
    SELECT
      s.claim_id,
      s.adapter_version,
      COUNT(*) AS sample_sessions,
      AVG(CASE WHEN s.has_step_detected AND NOT s.has_step_not_detected THEN 1 ELSE 0 END)::NUMERIC(6,5) AS step_detection_rate,
      AVG(
        CASE
          WHEN (s.prefill_applied_count + s.prefill_failed_count) = 0 THEN 0.5
          ELSE s.prefill_applied_count::NUMERIC / NULLIF((s.prefill_applied_count + s.prefill_failed_count), 0)::NUMERIC
        END
      )::NUMERIC(6,5) AS required_prefill_hit_rate,
      AVG(CASE WHEN s.has_submit_attested THEN 1 ELSE 0 END)::NUMERIC(6,5) AS submit_attestation_rate,
      AVG(CASE WHEN s.has_browser_fallback THEN 1 ELSE 0 END)::NUMERIC(6,5) AS browser_fallback_rate,
      AVG(CASE WHEN s.has_allowlist_block THEN 1 ELSE 0 END)::NUMERIC(6,5) AS allowlist_block_rate
    FROM session_rollup s
    GROUP BY s.claim_id, s.adapter_version
  )
  INSERT INTO public.adapter_health_snapshots (
    claim_id,
    adapter_version,
    window_start,
    window_end,
    score,
    step_detection_rate,
    required_prefill_hit_rate,
    submit_attestation_rate,
    browser_fallback_rate,
    allowlist_block_rate,
    sample_sessions
  )
  SELECT
    a.claim_id,
    a.adapter_version,
    NOW() - p_window,
    NOW(),
    ROUND(
      (
        100 * (
          0.30 * COALESCE(a.step_detection_rate, 0) +
          0.30 * COALESCE(a.required_prefill_hit_rate, 0) +
          0.20 * COALESCE(a.submit_attestation_rate, 0) +
          0.10 * (1 - COALESCE(a.allowlist_block_rate, 0)) +
          0.10 * (1 - COALESCE(a.browser_fallback_rate, 0))
        )
      )::NUMERIC,
      2
    ) AS score,
    COALESCE(a.step_detection_rate, 0),
    COALESCE(a.required_prefill_hit_rate, 0),
    COALESCE(a.submit_attestation_rate, 0),
    COALESCE(a.browser_fallback_rate, 0),
    COALESCE(a.allowlist_block_rate, 0),
    a.sample_sessions
  FROM aggregated a;

  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows;
END;
$$;

COMMENT ON FUNCTION public.refresh_adapter_health_snapshots(INTERVAL)
  IS 'Creates rolling adapter health snapshots from session telemetry.';

GRANT EXECUTE ON FUNCTION public.refresh_adapter_field_stats(INTERVAL) TO service_role;
GRANT EXECUTE ON FUNCTION public.refresh_adapter_health_snapshots(INTERVAL) TO service_role;

COMMIT;

