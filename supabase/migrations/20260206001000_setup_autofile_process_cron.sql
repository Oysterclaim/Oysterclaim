-- Setup Cron Job for Auto-file Queue Worker
-- Feb 5, 2026

-- Runs the queue worker periodically so user-authorized auto-submit actually executes.

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;
-- Remove existing job if it exists
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'process-autofile-queue') THEN
    PERFORM cron.unschedule((SELECT jobid FROM cron.job WHERE jobname = 'process-autofile-queue' LIMIT 1));
  END IF;
END $$;
-- Run every minute (small batch) to keep latency low.
SELECT cron.schedule(
  'process-autofile-queue',
  '* * * * *',
  $$
  SELECT net.http_post(
    url := 'https://nfgefnekyebjinpohqqt.supabase.co/functions/v1/auto-file-process',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || current_setting('app.settings.service_role_key', true)
    ),
    body := jsonb_build_object('limit', 3, 'job_type', 'auto_file_filing')
  ) AS request_id;
  $$
);
-- Note: if `app.settings.service_role_key` is not set, configure it:
-- ALTER DATABASE postgres SET app.settings.service_role_key = '<your service role key>';;
