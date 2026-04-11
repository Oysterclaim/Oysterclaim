-- Step 7: Day 2 aggressive discovery (purchase timeline -> claim matching engine).

begin;

alter table public.claim_catalog
  add column if not exists purchase_start_date date null,
  add column if not exists purchase_end_date date null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'claim_catalog_purchase_window_check'
  ) then
    alter table public.claim_catalog
      add constraint claim_catalog_purchase_window_check
      check (
        purchase_start_date is null
        or purchase_end_date is null
        or purchase_start_date <= purchase_end_date
      );
  end if;
end;
$$;

create index if not exists idx_claim_catalog_purchase_start
  on public.claim_catalog (purchase_start_date);

create index if not exists idx_claim_catalog_purchase_end
  on public.claim_catalog (purchase_end_date);

alter table public.user_purchase_events
  add column if not exists inferred_country_code text null,
  add column if not exists inferred_region_code text null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_purchase_events_inferred_country_code_check'
  ) then
    alter table public.user_purchase_events
      add constraint user_purchase_events_inferred_country_code_check
      check (
        inferred_country_code is null
        or inferred_country_code ~ '^[A-Z]{2}$'
      );
  end if;
end;
$$;

create index if not exists idx_user_purchase_events_user_country_region
  on public.user_purchase_events (user_id, inferred_country_code, inferred_region_code, purchase_date desc);

create or replace function public.ingest_user_purchase_matches(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_upserted integer := 0;
begin
  if p_user_id is null then
    raise exception 'p_user_id is required';
  end if;

  if auth.uid() is not null and auth.uid() <> p_user_id and not public.current_user_is_admin() then
    raise exception 'forbidden';
  end if;

  with purchase_base as (
    select
      p.user_id,
      p.gmail_message_id as source_ref,
      p.gmail_thread_id,
      p.message_date,
      p.purchase_date,
      coalesce(p.purchase_date::date, p.message_date::date) as effective_purchase_date,
      lower(coalesce(trim(p.merchant_domain), trim(p.from_domain), '')) as merchant_domain_norm,
      lower(coalesce(trim(p.merchant_name), '')) as merchant_name_norm,
      lower(
        trim(
          coalesce(p.merchant_name, '') || ' ' ||
          coalesce(p.merchant_domain, '') || ' ' ||
          coalesce(p.from_domain, '') || ' ' ||
          coalesce(p.evidence::text, '')
        )
      ) as evidence_text_norm,
      upper(coalesce(nullif(trim(p.inferred_country_code), ''), 'US')) as inferred_country_code_norm,
      upper(coalesce(nullif(trim(p.inferred_region_code), ''), '')) as inferred_region_code_norm,
      p.order_id,
      p.amount_cents,
      p.currency,
      p.confidence as receipt_confidence,
      p.evidence,
      p.raw_metadata
    from public.user_purchase_events p
    where p.user_id = p_user_id
      and p.confidence >= 0.55
  ),
  active_claims as (
    select
      c.claim_id,
      upper(c.country_code) as claim_country_code,
      c.eligible_regions,
      c.purchase_start_date,
      c.purchase_end_date
    from public.claim_catalog c
    where c.status in ('open', 'closing')
      and (c.deadline_date is null or c.deadline_date >= current_date)
  ),
  aliases as (
    select
      a.claim_id,
      a.alias_type,
      lower(trim(a.alias_value)) as alias_value_norm,
      coalesce(a.quality_score, 1.0)::numeric(5,4) as alias_quality
    from public.claim_aliases a
    where a.is_active = true
      and coalesce(trim(a.alias_value), '') <> ''
  ),
  candidate_hits as (
    select
      pb.user_id,
      ac.claim_id,
      pb.source_ref,
      pb.gmail_thread_id,
      pb.message_date,
      pb.purchase_date,
      pb.effective_purchase_date,
      pb.merchant_domain_norm,
      pb.merchant_name_norm,
      pb.inferred_country_code_norm,
      pb.inferred_region_code_norm,
      pb.order_id,
      pb.amount_cents,
      pb.currency,
      pb.receipt_confidence,
      pb.evidence,
      pb.raw_metadata,
      ac.claim_country_code,
      ac.eligible_regions,
      ac.purchase_start_date,
      ac.purchase_end_date,
      a.alias_type,
      a.alias_value_norm,
      a.alias_quality,
      case
        when a.alias_type = 'domain'
          and pb.merchant_domain_norm <> ''
          and (
            pb.merchant_domain_norm = a.alias_value_norm
            or pb.merchant_domain_norm like ('%.' || a.alias_value_norm)
          ) then true
        when a.alias_type <> 'domain'
          and length(a.alias_value_norm) >= 3
          and pb.evidence_text_norm like ('%' || a.alias_value_norm || '%') then true
        else false
      end as alias_matched
    from purchase_base pb
    join active_claims ac
      on ac.claim_country_code = pb.inferred_country_code_norm
    join aliases a
      on a.claim_id = ac.claim_id
  ),
  prechecked as (
    select
      h.*,
      (h.purchase_start_date is not null or h.purchase_end_date is not null) as has_purchase_window,
      case
        when h.purchase_start_date is null and h.purchase_end_date is null then true
        when h.effective_purchase_date is null then true
        else
          (h.purchase_start_date is null or h.effective_purchase_date >= h.purchase_start_date)
          and (h.purchase_end_date is null or h.effective_purchase_date <= h.purchase_end_date)
      end as date_window_ok,
      case
        when coalesce(array_length(h.eligible_regions, 1), 0) = 0 then 'not_applicable'
        when h.inferred_region_code_norm = '' then 'unverified'
        when h.inferred_region_code_norm = any(h.eligible_regions) then 'match'
        else 'mismatch'
      end as region_status
    from candidate_hits h
    where h.alias_matched = true
  ),
  scored as (
    select
      p.*,
      least(
        0.9999::numeric,
        greatest(
          0.30::numeric,
          round(
            (
              (coalesce(p.receipt_confidence, 0)::numeric * 0.68)
              + (coalesce(p.alias_quality, 0.50)::numeric * 0.22)
              + case p.alias_type
                  when 'domain' then 0.14
                  when 'merchant' then 0.09
                  when 'brand' then 0.06
                  else 0.04
                end
              + case
                  when p.has_purchase_window = false then 0.00
                  when p.effective_purchase_date is null then -0.05
                  when p.date_window_ok then 0.06
                  else -0.25
                end
              + case p.region_status
                  when 'match' then 0.04
                  when 'unverified' then -0.10
                  when 'mismatch' then -0.30
                  else 0.00
                end
            ),
            4
          )
        )
      )::numeric(5,4) as signal_strength
    from prechecked p
    where p.date_window_ok = true
      and p.region_status <> 'mismatch'
  ),
  ranked as (
    select
      s.*,
      row_number() over (
        partition by s.user_id, s.claim_id, s.source_ref
        order by s.signal_strength desc, s.alias_quality desc, s.alias_type
      ) as rn
    from scored s
  ),
  prepared as (
    select
      r.user_id,
      r.claim_id,
      'receipt_email'::text as signal_type,
      r.signal_strength,
      r.source_ref,
      jsonb_build_object(
        'event_type', 'receipt_email',
        'event_subtype', 'purchase_match_v1',
        'confidence', r.signal_strength,
        'purchase_confidence', r.receipt_confidence,
        'alias_type', r.alias_type,
        'alias_value', r.alias_value_norm,
        'alias_quality', r.alias_quality,
        'from_domain', nullif(r.merchant_domain_norm, ''),
        'merchant_name', nullif(r.merchant_name_norm, ''),
        'purchase_date', r.purchase_date,
        'message_date', r.message_date,
        'purchase_window_start', r.purchase_start_date,
        'purchase_window_end', r.purchase_end_date,
        'date_window_status',
          case
            when r.has_purchase_window = false then 'not_applicable'
            when r.effective_purchase_date is null then 'unverified'
            else 'match'
          end,
        'country_status', 'match',
        'region_status', r.region_status
      ) as reason,
      jsonb_build_object(
        'matcher_source', 'purchase_match_v1',
        'gmail_thread_id', r.gmail_thread_id,
        'merchant_domain', nullif(r.merchant_domain_norm, ''),
        'merchant_name', nullif(r.merchant_name_norm, ''),
        'inferred_country_code', r.inferred_country_code_norm,
        'inferred_region_code', nullif(r.inferred_region_code_norm, ''),
        'order_id', r.order_id,
        'amount_cents', r.amount_cents,
        'currency', r.currency,
        'evidence', r.evidence,
        'raw_metadata', r.raw_metadata
      ) as metadata,
      timezone('utc', now()) as last_seen_at
    from ranked r
    where r.rn = 1
  )
  insert into public.claim_discovery_signals (
    user_id,
    claim_id,
    signal_type,
    signal_strength,
    source_ref,
    reason,
    metadata,
    last_seen_at
  )
  select
    p.user_id,
    p.claim_id,
    p.signal_type,
    p.signal_strength,
    p.source_ref,
    p.reason,
    p.metadata,
    p.last_seen_at
  from prepared p
  on conflict (user_id, claim_id, signal_type, source_ref) do update
    set
      signal_strength = greatest(public.claim_discovery_signals.signal_strength, excluded.signal_strength),
      reason = excluded.reason,
      metadata = excluded.metadata,
      last_seen_at = excluded.last_seen_at;

  get diagnostics v_upserted = row_count;

  return jsonb_build_object(
    'user_id', p_user_id,
    'signals_upserted', coalesce(v_upserted, 0)
  );
end;
$$;

grant execute on function public.ingest_user_purchase_matches(uuid) to authenticated;
grant execute on function public.ingest_user_purchase_matches(uuid) to service_role;

comment on function public.ingest_user_purchase_matches(uuid) is
  'Matches receipt-derived purchase events to active claims using alias/domain/date/region prechecks and writes receipt_email discovery signals.';

commit;
