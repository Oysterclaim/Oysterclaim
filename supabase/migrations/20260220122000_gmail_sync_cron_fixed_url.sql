-- Fallback cron registration when app.settings.api_external_url is unavailable.
-- Uses the linked project ref URL directly.

do $$
declare
  project_function_url text := 'https://nfgefnekyebjinpohqqt.supabase.co/functions/v1/gmail-sync-batch';
  service_role_key text := current_setting('app.settings.service_role_key', true);
  existing_job_id bigint;
begin
  if to_regnamespace('cron') is null or to_regnamespace('net') is null then
    raise notice 'Skipping gmail sync cron schedule fallback: cron/net schema not available.';
    return;
  end if;

  for existing_job_id in
    select jobid
    from cron.job
    where jobname = 'gmail-sync-batch-15m'
  loop
    perform cron.unschedule(existing_job_id);
  end loop;

  perform cron.schedule(
    'gmail-sync-batch-15m',
    '*/15 * * * *',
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
        body := '{}'::jsonb
      ) as request_id;
      $sql$,
      project_function_url,
      service_role_key,
      service_role_key
    )
  );
end
$$;
