BEGIN;

ALTER TABLE public.app_events
  ADD COLUMN IF NOT EXISTS posthog_sync_status TEXT,
  ADD COLUMN IF NOT EXISTS posthog_sync_attempts INTEGER,
  ADD COLUMN IF NOT EXISTS posthog_last_attempt_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS posthog_synced_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS posthog_last_error TEXT;

UPDATE public.app_events
SET
  posthog_sync_status = COALESCE(posthog_sync_status, 'pending'),
  posthog_sync_attempts = COALESCE(posthog_sync_attempts, 0)
WHERE posthog_sync_status IS NULL
   OR posthog_sync_attempts IS NULL;

ALTER TABLE public.app_events
  ALTER COLUMN posthog_sync_status SET DEFAULT 'pending',
  ALTER COLUMN posthog_sync_status SET NOT NULL,
  ALTER COLUMN posthog_sync_attempts SET DEFAULT 0,
  ALTER COLUMN posthog_sync_attempts SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'app_events_posthog_sync_status_check'
      AND conrelid = 'public.app_events'::regclass
  ) THEN
    ALTER TABLE public.app_events
      ADD CONSTRAINT app_events_posthog_sync_status_check
      CHECK (posthog_sync_status IN ('pending', 'processing', 'sent', 'failed', 'skipped'));
  END IF;
END
$$;

-- Do not replay historical analytics into PostHog when this relay is first enabled.
UPDATE public.app_events
SET
  posthog_sync_status = 'sent',
  posthog_synced_at = COALESCE(posthog_synced_at, created_at),
  posthog_last_error = NULL
WHERE posthog_sync_status = 'pending'
  AND posthog_sync_attempts = 0
  AND posthog_synced_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_app_events_posthog_sync_status_created_at
  ON public.app_events (posthog_sync_status, created_at)
  WHERE posthog_sync_status IN ('pending', 'failed');

CREATE OR REPLACE FUNCTION public.claim_posthog_app_events_batch(p_limit INTEGER DEFAULT 100)
RETURNS TABLE (
  id UUID,
  created_at TIMESTAMPTZ,
  session_id TEXT,
  event_name TEXT,
  path TEXT,
  properties JSONB
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  WITH candidates AS (
    SELECT e.id
    FROM public.app_events e
    WHERE e.posthog_sync_status IN ('pending', 'failed')
      AND e.posthog_sync_attempts < 8
      AND (
        e.posthog_last_attempt_at IS NULL
        OR e.posthog_sync_status = 'pending'
        OR e.posthog_last_attempt_at < NOW() - INTERVAL '15 minutes'
      )
    ORDER BY e.created_at ASC
    FOR UPDATE SKIP LOCKED
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 100), 1), 500)
  )
  UPDATE public.app_events e
  SET
    posthog_sync_status = 'processing',
    posthog_last_attempt_at = NOW(),
    posthog_sync_attempts = COALESCE(e.posthog_sync_attempts, 0) + 1,
    posthog_last_error = NULL
  FROM candidates
  WHERE e.id = candidates.id
  RETURNING e.id, e.created_at, e.session_id, e.event_name, e.path, e.properties;
$$;

COMMENT ON FUNCTION public.claim_posthog_app_events_batch(INTEGER)
  IS 'Atomically claims a batch of pending app_events rows for server-side PostHog forwarding.';

REVOKE ALL ON FUNCTION public.claim_posthog_app_events_batch(INTEGER) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.claim_posthog_app_events_batch(INTEGER) FROM anon;
REVOKE ALL ON FUNCTION public.claim_posthog_app_events_batch(INTEGER) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.claim_posthog_app_events_batch(INTEGER) TO service_role;

DO $$
DECLARE
  api_url TEXT := current_setting('app.settings.api_external_url', true);
  project_ref TEXT := current_setting('app.settings.project_ref', true);
  service_role_key TEXT := current_setting('app.settings.service_role_key', true);
  function_url TEXT;
  existing_job_id BIGINT;
BEGIN
  IF to_regnamespace('cron') IS NULL OR to_regnamespace('net') IS NULL THEN
    RAISE NOTICE 'Skipping PostHog relay cron schedule: cron/net schema not available.';
    RETURN;
  END IF;

  IF COALESCE(service_role_key, '') = '' THEN
    RAISE NOTICE 'Skipping PostHog relay cron schedule: app.settings.service_role_key is not configured.';
    RETURN;
  END IF;

  function_url := CASE
    WHEN COALESCE(api_url, '') <> '' THEN
      RTRIM(api_url, '/') || '/functions/v1/relay-app-events-posthog'
    WHEN COALESCE(project_ref, '') <> '' THEN
      'https://' || project_ref || '.supabase.co/functions/v1/relay-app-events-posthog'
    ELSE
      'https://nfgefnekyebjinpohqqt.supabase.co/functions/v1/relay-app-events-posthog'
  END;

  FOR existing_job_id IN
    SELECT jobid
    FROM cron.job
    WHERE jobname = 'relay-app-events-posthog-5m'
  LOOP
    PERFORM cron.unschedule(existing_job_id);
  END LOOP;

  PERFORM cron.schedule(
    'relay-app-events-posthog-5m',
    '*/5 * * * *',
    format(
      $sql$
      select net.http_post(
        url := %L,
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || %L
        ),
        body := %L::jsonb
      ) as request_id;
      $sql$,
      function_url,
      service_role_key,
      '{"source":"pg_cron","limit":200}'
    )
  );
END
$$;

COMMIT;
