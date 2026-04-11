-- Adaptive learning aggregation schedules.
-- Requires pg_cron schema in the project.

DO $do$
DECLARE
  existing_job_id BIGINT;
BEGIN
  IF to_regnamespace('cron') IS NULL THEN
    RAISE NOTICE 'Skipping adaptive learning cron schedule: cron schema is not available.';
    RETURN;
  END IF;

  FOR existing_job_id IN
    SELECT jobid FROM cron.job WHERE jobname = 'adapter-field-stats-15m'
  LOOP
    PERFORM cron.unschedule(existing_job_id);
  END LOOP;

  FOR existing_job_id IN
    SELECT jobid FROM cron.job WHERE jobname = 'adapter-health-snapshots-hourly'
  LOOP
    PERFORM cron.unschedule(existing_job_id);
  END LOOP;

  PERFORM cron.schedule(
    'adapter-field-stats-15m',
    '*/15 * * * *',
    $$SELECT public.refresh_adapter_field_stats(INTERVAL '72 hours');$$
  );

  PERFORM cron.schedule(
    'adapter-health-snapshots-hourly',
    '5 * * * *',
    $$SELECT public.refresh_adapter_health_snapshots(INTERVAL '24 hours');$$
  );
END
$do$;
