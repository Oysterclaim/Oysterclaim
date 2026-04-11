-- Schedule gmail-sync-batch every 15 minutes.
-- This relies on pg_cron + pg_net availability in the Supabase project.

do $$
declare
  api_url text := current_setting('app.settings.api_external_url', true);
  service_role_key text := current_setting('app.settings.service_role_key', true);
  function_url text;
  existing_job_id bigint;
begin
  if coalesce(api_url, '') = '' then
    raise notice 'Skipping gmail sync cron schedule: app.settings.api_external_url is not set.';
    return;
  end if;

  if to_regnamespace('cron') is null or to_regnamespace('net') is null then
    raise notice 'Skipping gmail sync cron schedule: cron/net extension schema not available.';
    return;
  end if;

  function_url := rtrim(api_url, '/') || '/functions/v1/gmail-sync-batch';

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
      function_url,
      service_role_key,
      service_role_key
    )
  );
end
$$;
