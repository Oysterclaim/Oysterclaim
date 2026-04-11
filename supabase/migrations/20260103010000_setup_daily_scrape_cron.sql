-- Set up daily cron job to run auto-scrape function
-- This runs every day at 2 AM UTC (adjust timezone as needed)

-- First, ensure pg_cron extension is enabled (should already be done)
CREATE EXTENSION IF NOT EXISTS pg_cron;
-- Schedule daily scrape job
-- Runs at 2:00 AM UTC daily
-- Adjust the time by changing '0 2 * * *' (minute hour day month weekday)
-- Example: '0 6 * * *' = 6 AM UTC, '0 2 * * 1' = 2 AM every Monday

SELECT cron.schedule(
  'daily-settlement-scrape',
  '0 2 * * *', -- 2 AM UTC daily
  $$
  SELECT
    net.http_post(
      url := current_setting('app.settings.supabase_url') || '/functions/v1/auto-scrape',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || current_setting('app.settings.service_role_key')
      ),
      body := '{}'::jsonb
    ) AS request_id;
  $$
);
-- Alternative: If the above doesn't work due to settings, use direct HTTP call
-- You'll need to replace YOUR_PROJECT_URL and YOUR_SERVICE_ROLE_KEY
-- Uncomment and update this if the above doesn't work:

/*
SELECT cron.schedule(
  'daily-settlement-scrape',
  '0 2 * * *',
  $$
  SELECT
    net.http_post(
      url := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/auto-scrape',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer YOUR_SERVICE_ROLE_KEY'
      ),
      body := '{}'::jsonb
    ) AS request_id;
  $$
);
*/

-- View scheduled jobs
-- SELECT * FROM cron.job;

-- To manually trigger the scrape (for testing):
-- SELECT net.http_post(
--   url := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/auto-scrape',
--   headers := jsonb_build_object(
--     'Content-Type', 'application/json',
--     'Authorization', 'Bearer YOUR_SERVICE_ROLE_KEY'
--   ),
--   body := '{}'::jsonb
-- );;
