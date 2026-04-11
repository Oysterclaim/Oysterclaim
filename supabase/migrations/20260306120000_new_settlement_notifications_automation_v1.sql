-- New settlement notifications automation v1
-- 1) Queue notifications automatically when claim_catalog rows become open/closing.
-- 2) Dispatch pending outbox rows on cron.

BEGIN;

CREATE OR REPLACE FUNCTION public.claim_catalog_queue_new_settlement_notifications_v1()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF coalesce(NEW.status, '') IN ('open', 'closing') THEN
      PERFORM public.queue_new_settlement_notifications_v1(
        NEW.claim_id,
        'claim_catalog_insert'
      );
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF coalesce(NEW.status, '') IN ('open', 'closing')
       AND coalesce(OLD.status, '') NOT IN ('open', 'closing') THEN
      PERFORM public.queue_new_settlement_notifications_v1(
        NEW.claim_id,
        'claim_catalog_status_reopen'
      );
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.claim_catalog_queue_new_settlement_notifications_v1() IS
  'Queues new-settlement notifications when claims are inserted open/closing or transition back to open/closing.';

DROP TRIGGER IF EXISTS trg_claim_catalog_queue_new_settlement_notifications_v1 ON public.claim_catalog;
CREATE TRIGGER trg_claim_catalog_queue_new_settlement_notifications_v1
AFTER INSERT OR UPDATE OF status
ON public.claim_catalog
FOR EACH ROW
EXECUTE FUNCTION public.claim_catalog_queue_new_settlement_notifications_v1();

CREATE OR REPLACE FUNCTION public.backfill_new_settlement_notifications_v1(p_limit INT DEFAULT 100)
RETURNS TABLE (
  claim_id TEXT,
  queued_count BIGINT,
  eligible_count BIGINT,
  skipped_count BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN
    SELECT c.claim_id
    FROM public.claim_catalog c
    WHERE c.status IN ('open', 'closing')
    ORDER BY coalesce(c.updated_at, c.created_at) DESC
    LIMIT GREATEST(1, LEAST(coalesce(p_limit, 100), 500))
  LOOP
    RETURN QUERY
    SELECT
      rec.claim_id,
      q.queued_count,
      q.eligible_count,
      q.skipped_count
    FROM public.queue_new_settlement_notifications_v1(
      rec.claim_id,
      'backfill_manual'
    ) q;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.backfill_new_settlement_notifications_v1(INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.backfill_new_settlement_notifications_v1(INT) TO service_role;

DO $$
DECLARE
  api_url TEXT := current_setting('app.settings.api_external_url', true);
  project_ref TEXT := current_setting('app.settings.project_ref', true);
  service_role_key TEXT := current_setting('app.settings.service_role_key', true);
  function_url TEXT;
  existing_job_id BIGINT;
BEGIN
  IF to_regnamespace('cron') IS NULL OR to_regnamespace('net') IS NULL THEN
    RAISE NOTICE 'Skipping new settlement notification dispatch cron schedule: cron/net schema not available.';
    RETURN;
  END IF;

  function_url := CASE
    WHEN COALESCE(api_url, '') <> '' THEN
      RTRIM(api_url, '/') || '/functions/v1/new-settlement-notifications'
    WHEN COALESCE(project_ref, '') <> '' THEN
      'https://' || project_ref || '.supabase.co/functions/v1/new-settlement-notifications'
    ELSE
      'https://nfgefnekyebjinpohqqt.supabase.co/functions/v1/new-settlement-notifications'
  END;

  FOR existing_job_id IN
    SELECT jobid
    FROM cron.job
    WHERE jobname = 'new-settlement-notifications-dispatch-5m'
  LOOP
    PERFORM cron.unschedule(existing_job_id);
  END LOOP;

  PERFORM cron.schedule(
    'new-settlement-notifications-dispatch-5m',
    '*/5 * * * *',
    format(
      $sql$
      select net.http_post(
        url := %L,
        headers := case
          when coalesce(%L, '') <> '' then
            jsonb_build_object(
              'Content-Type', 'application/json',
              'Authorization', 'Bearer ' || %L
            )
          else
            '{"Content-Type":"application/json"}'::jsonb
        end,
        body := '{"action":"dispatch","limit":100}'::jsonb
      ) as request_id;
      $sql$,
      function_url,
      service_role_key,
      service_role_key
    )
  );
END
$$;

COMMIT;
