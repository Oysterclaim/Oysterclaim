begin;

create or replace function public.map_claim_brand_alias_to_brand_key_v1(alias_value text)
returns text
language plpgsql
immutable
as $$
declare
  key text := public.normalize_brand_key_v1(alias_value);
begin
  if key = '' then return ''; end if;

  if key like '%amazon%' then return 'amazon'; end if;
  if key like '%target%' then return 'target'; end if;
  if key like '%doordash%' or key = 'door_dash' then return 'doordash'; end if;
  if key like '%dollar_general%' then return 'dollar_general'; end if;
  if key like '%michael_kors%' then return 'michael_kors'; end if;
  if key like '%panda_express%' then return 'panda_express'; end if;
  if key like '%capital_one%' then return 'capital_one'; end if;
  if key like '%wells_fargo%' then return 'wells_fargo'; end if;

  if key like '%visa%' or key like '%mastercard%' or key like '%master_card%' or key like '%discover%'
     or key like '%american_express%' or key = 'amex' then
    return 'visa_mastercard_discover';
  end if;

  if key like '%robinhood%' then return 'robinhood'; end if;
  if key like '%kaiser%' then return 'kaiser_permanente'; end if;
  if key like '%balance_of_nature%' then return 'balance_of_nature'; end if;
  if key like '%toyota%' then return 'toyota'; end if;
  if key like '%ford%' then return 'ford'; end if;
  if key like '%hyundai%' or key like '%kia%' then return 'hyundai_kia'; end if;
  if key like '%nissan%' then return 'nissan'; end if;
  if key like '%google_play%' or key = 'google' then return 'google_play'; end if;
  if key like '%facebook%' or key = 'meta' then return 'facebook'; end if;
  if key like '%tinder%' then return 'tinder'; end if;
  if key like '%siriusxm%' or key like '%sirius_xm%' then return 'siriusxm'; end if;
  if key like '%new_york_times%' or key = 'nyt' then return 'new_york_times'; end if;
  if key like '%los_angeles_times%' or key like '%la_times%' then return 'los_angeles_times'; end if;
  if key like '%justplay%' or key = 'just_play' then return 'justplay'; end if;
  if key like '%at_t%' or key = 'att' then return 'att'; end if;
  if key like '%comcast%' or key like '%xfinity%' then return 'comcast'; end if;
  if key like '%flo%' then return 'flo'; end if;
  if key like '%crunchyroll%' then return 'crunchyroll'; end if;
  if key like '%starbucks%' then return 'starbucks'; end if;

  return key;
end;
$$;

create or replace function public.queue_new_settlement_notifications_v1(
  p_claim_id text,
  p_trigger text default 'manual'
)
returns table (
  queued_count bigint,
  eligible_count bigint,
  skipped_count bigint
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_claim_title text;
  v_claim_amount_label text;
  v_claim_brand text;
  v_claim_status text;
  v_queued bigint := 0;
  v_eligible bigint := 0;
begin
  select c.title, c.amount_label, c.brand, c.status
  into v_claim_title, v_claim_amount_label, v_claim_brand, v_claim_status
  from public.claim_catalog c
  where c.claim_id = p_claim_id;

  if v_claim_title is null then
    return query select 0::bigint, 0::bigint, 0::bigint;
    return;
  end if;

  if coalesce(v_claim_status, '') not in ('open', 'closing') then
    return query select 0::bigint, 0::bigint, 0::bigint;
    return;
  end if;

  with claim_brand_keys as (
    select distinct public.map_claim_brand_alias_to_brand_key_v1(ca.alias_value) as brand_key
    from public.claim_aliases ca
    where ca.claim_id = p_claim_id
      and ca.alias_type = 'brand'
      and ca.is_active = true
    union
    select public.map_claim_brand_alias_to_brand_key_v1(v_claim_brand)
  ),
  eligible_brand_pref_users as (
    select distinct ubp.user_id
    from public.user_brand_preferences ubp
    join claim_brand_keys cbk
      on cbk.brand_key = public.normalize_brand_key_v1(ubp.brand_key)
    join public.user_push_subscriptions ups
      on ups.user_id = ubp.user_id
     and ups.status = 'active'
    left join public.user_notification_preferences unp
      on unp.user_id = ubp.user_id
    where coalesce(unp.new_settlement_enabled, true) = true
  ),
  eligible_watch_users as (
    select distinct uwi.user_id
    from public.user_watch_items uwi
    join public.user_push_subscriptions ups
      on ups.user_id = uwi.user_id
     and ups.status = 'active'
    left join public.user_notification_preferences unp
      on unp.user_id = uwi.user_id
    where coalesce(unp.new_settlement_enabled, true) = true
      and coalesce(uwi.status, 'watching') <> 'dismissed'
      and (
        uwi.related_claim_id = p_claim_id
        or exists (
          select 1
          from public.claim_entity_claim_links cecl
          where cecl.claim_id = p_claim_id
            and cecl.entity_key = uwi.entity_key
        )
        or exists (
          select 1
          from public.claim_entity_claim_links cecl
          join public.claim_entity_aliases cea
            on cea.entity_key = cecl.entity_key
           and cea.is_active = true
          where cecl.claim_id = p_claim_id
            and (
              (cea.alias_type = 'domain' and lower(coalesce(uwi.breach_domain, '')) = lower(cea.alias_value))
              or (
                cea.alias_type in ('hibp_name', 'brand', 'keyword')
                and lower(coalesce(uwi.breach_name, '')) = lower(cea.alias_value)
              )
            )
        )
        or exists (
          select 1
          from claim_brand_keys cbk
          where cbk.brand_key = public.map_claim_brand_alias_to_brand_key_v1(uwi.breach_name)
             or cbk.brand_key = public.map_claim_brand_alias_to_brand_key_v1(
               split_part(regexp_replace(lower(coalesce(uwi.breach_domain, '')), '^www\.', ''), '.', 1)
             )
        )
      )
  ),
  eligible_users as (
    select user_id from eligible_brand_pref_users
    union
    select user_id from eligible_watch_users
  ),
  inserted as (
    insert into public.settlement_notification_outbox (
      notification_type,
      user_id,
      claim_id,
      dedupe_key,
      title,
      body,
      deep_link,
      payload
    )
    select
      'new_settlement',
      eu.user_id,
      p_claim_id,
      concat('new_settlement:', eu.user_id::text, ':', p_claim_id),
      concat('New settlement: ', v_claim_title),
      case
        when coalesce(v_claim_amount_label, '') <> '' then concat('You may qualify. ', v_claim_amount_label)
        else 'You may qualify.'
      end,
      concat('claimly://claim/', p_claim_id),
      jsonb_build_object(
        'claim_id', p_claim_id,
        'trigger', coalesce(nullif(trim(p_trigger), ''), 'manual'),
        'brand', v_claim_brand,
        'title', v_claim_title,
        'amount_label', v_claim_amount_label
      )
    from eligible_users eu
    on conflict (dedupe_key) do nothing
    returning user_id
  )
  select
    (select count(*)::bigint from inserted),
    (select count(*)::bigint from eligible_users)
  into v_queued, v_eligible;

  return query
  select
    v_queued,
    v_eligible,
    greatest(v_eligible - v_queued, 0);
end;
$$;

revoke all on function public.queue_new_settlement_notifications_v1(text, text) from public;
grant execute on function public.queue_new_settlement_notifications_v1(text, text) to service_role;

commit;
