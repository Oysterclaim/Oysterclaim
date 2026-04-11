-- Setup Cron Jobs for Data Quality Maintenance
-- Self-healing data system: automatic link validation and cleanup

-- Ensure extensions are enabled
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;
-- Remove existing jobs if they exist (to avoid duplicates)
DO $$
BEGIN
  -- pg_cron versions differ on whether unschedule(jobname) is supported.
  -- Use jobid to stay compatible.
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'validate-settlement-links') THEN
    PERFORM cron.unschedule((SELECT jobid FROM cron.job WHERE jobname = 'validate-settlement-links' LIMIT 1));
  END IF;

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cleanup-expired-settlements') THEN
    PERFORM cron.unschedule((SELECT jobid FROM cron.job WHERE jobname = 'cleanup-expired-settlements' LIMIT 1));
  END IF;
END $$;
-- Daily link health check (runs at 2 AM UTC daily)
-- Use SELECT directly (not inside DO block) to avoid function signature ambiguity
SELECT cron.schedule(
  'validate-settlement-links',
  '0 2 * * *',
  $$
  SELECT net.http_post(
    url := 'https://nfgefnekyebjinpohqqt.supabase.co/functions/v1/validate-links',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || current_setting('app.settings.service_role_key', true)
    ),
    body := '{}'::jsonb
  ) AS request_id;
  $$
);
-- Daily cleanup of expired settlements (runs at 3 AM UTC daily)
SELECT cron.schedule(
  'cleanup-expired-settlements',
  '0 3 * * *',
  $$
  SELECT net.http_post(
    url := 'https://nfgefnekyebjinpohqqt.supabase.co/functions/v1/cleanup-expired',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || current_setting('app.settings.service_role_key', true)
    ),
    body := '{}'::jsonb
  ) AS request_id;
  $$
);
-- Note: If app.settings.service_role_key is not set, you'll need to:
-- 1. Get your service role key from Supabase Dashboard > Settings > API
-- 2. Set it as a database setting:
--    ALTER DATABASE postgres SET app.settings.service_role_key = 'your-actual-key-here';
--
-- Or manually configure cron jobs via Supabase Dashboard > Database > Cron Jobs;
