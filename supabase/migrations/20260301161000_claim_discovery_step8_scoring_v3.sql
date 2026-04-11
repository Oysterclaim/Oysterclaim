-- Step 8: Day 3 aggressive discovery (confidence scoring v3).

begin;

create or replace function public.claim_discovery_score_tier_v3(
  p_score numeric,
  p_strong_signal_count integer,
  p_high_trust_signal_count integer,
  p_evidence_type_count integer,
  p_contradiction_count integer,
  p_denial_signal_count integer
)
returns text
language plpgsql
immutable
as $$
begin
  -- Any hard contradiction blocks confirmed.
  if coalesce(p_contradiction_count, 0) > 0 or coalesce(p_denial_signal_count, 0) > 0 then
    if p_score >= 0.75
       and coalesce(p_contradiction_count, 0) <= 1
       and coalesce(p_denial_signal_count, 0) = 0
       and coalesce(p_high_trust_signal_count, 0) >= 1 then
      return 'likely';
    elsif p_score >= 0.45 then
      return 'watchlist';
    end if;
    return null;
  end if;

  if p_score >= 0.92
     and coalesce(p_strong_signal_count, 0) >= 2
     and coalesce(p_high_trust_signal_count, 0) >= 1
     and coalesce(p_evidence_type_count, 0) >= 2 then
    return 'confirmed';
  elsif p_score >= 0.68
     and (coalesce(p_strong_signal_count, 0) >= 1 or coalesce(p_high_trust_signal_count, 0) >= 1) then
    return 'likely';
  elsif p_score >= 0.42 then
    return 'watchlist';
  end if;

  return null;
end;
$$;

create or replace function public.claim_discovery_confidence_band(
  p_score numeric,
  p_tier text
)
returns text
language plpgsql
immutable
as $$
begin
  if coalesce(p_tier, '') = 'confirmed' then
    return 'high';
  elsif p_score >= 0.78 then
    return 'strong';
  elsif p_score >= 0.62 then
    return 'medium';
  elsif p_score >= 0.42 then
    return 'low';
  end if;
  return 'none';
end;
$$;

create or replace function public.recompute_user_claim_candidates(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_user_id is null then
    raise exception 'p_user_id is required';
  end if;

  if auth.uid() is not null and auth.uid() <> p_user_id then
    raise exception 'forbidden';
  end if;

  create temporary table if not exists _prepared_candidates (
    user_id uuid,
    claim_id text,
    eligibility_score numeric(5,4),
    tier text,
    reasons jsonb,
    signal_summary jsonb,
    now_ts timestamptz
  ) on commit drop;

  truncate table _prepared_candidates;

  with alias_domains as (
    select
      a.claim_id,
      array_agg(lower(trim(a.alias_value))) as domains
    from public.claim_aliases a
    where a.is_active = true
      and a.alias_type = 'domain'
      and coalesce(trim(a.alias_value), '') <> ''
    group by a.claim_id
  ),
  prepared_signals as (
    select
      s.*,
      coalesce(ad.domains, '{}'::text[]) as alias_domains,
      lower(coalesce(nullif(trim(s.reason->>'from_domain'), ''), '')) as from_domain_norm,
      lower(coalesce(s.reason->>'event_type', '')) as event_type_norm,
      lower(coalesce(s.reason->>'date_window_status', '')) as date_window_status_norm,
      lower(coalesce(s.reason->>'region_status', '')) as region_status_norm,
      lower(coalesce(s.reason->>'country_status', '')) as country_status_norm
    from public.claim_discovery_signals s
    join public.claim_catalog c
      on c.claim_id = s.claim_id
    left join alias_domains ad
      on ad.claim_id = s.claim_id
    where s.user_id = p_user_id
      and (s.expires_at is null or s.expires_at > timezone('utc', now()))
      and c.status in ('open', 'closing')
      and (c.deadline_date is null or c.deadline_date >= current_date)
      and not exists (
        select 1
        from public.user_claim_submissions u
        where u.user_id = s.user_id
          and u.claim_id = s.claim_id
          and u.status in ('paid', 'rejected')
      )
  ),
  scored_signals as (
    select
      ps.*,
      (
        coalesce(array_length(ps.alias_domains, 1), 0) > 0
        and ps.from_domain_norm <> ''
        and not exists (
          select 1
          from unnest(ps.alias_domains) as d(domain)
          where ps.from_domain_norm = d.domain
             or ps.from_domain_norm like ('%.' || d.domain)
        )
      ) as is_domain_contradiction,
      (ps.event_type_norm = 'claim_denied') as is_denial_contradiction,
      (ps.date_window_status_norm = 'mismatch') as is_date_contradiction,
      (ps.region_status_norm = 'mismatch') as is_region_contradiction,
      (ps.country_status_norm = 'mismatch') as is_country_contradiction,
      (
        ps.signal_strength
        * case ps.signal_type
            when 'payout_email' then 1.24
            when 'notice_email' then 1.00
            when 'lifecycle_email' then 0.88
            when 'deadline_email' then 0.80
            when 'receipt_email' then 1.10
            when 'transaction' then 1.14
            when 'manual_upload' then 1.03
            when 'profile_match' then 0.58
            else 0.70
          end
        * case
            when ps.event_type_norm = 'claim_denied' then 0.55
            when ps.event_type_norm = 'payout_detected' then 1.08
            when coalesce(ps.reason->>'event_subtype', '') = 'purchase_match_v1' then 1.06
            else 1.00
          end
        * case
            when ps.last_seen_at >= timezone('utc', now()) - interval '60 days' then 1.00
            else 0.94
          end
      )::numeric as weighted_signal
    from prepared_signals ps
  ),
  base as (
    select
      ss.claim_id,
      count(*)::int as signal_count,
      count(*) filter (where ss.signal_strength >= 0.8)::int as strong_signal_count,
      count(*) filter (
        where ss.signal_type in ('notice_email', 'payout_email', 'receipt_email', 'transaction')
          and ss.signal_strength >= 0.76
      )::int as high_trust_signal_count,
      count(distinct ss.signal_type)::int as evidence_type_count,
      count(*) filter (
        where ss.is_denial_contradiction
      )::int as denial_signal_count,
      count(*) filter (
        where ss.is_domain_contradiction
           or ss.is_denial_contradiction
           or ss.is_date_contradiction
           or ss.is_region_contradiction
           or ss.is_country_contradiction
      )::int as contradiction_count,
      count(*) filter (
        where ss.last_seen_at < timezone('utc', now()) - interval '120 days'
      )::int as stale_signal_count,
      max(ss.signal_strength)::numeric(5,4) as max_strength,
      sum(ss.weighted_signal)::numeric as weighted_sum,
      jsonb_agg(
        jsonb_build_object(
          'signal_type', ss.signal_type,
          'signal_strength', ss.signal_strength,
          'source_ref', ss.source_ref,
          'reason', ss.reason,
          'at', ss.last_seen_at,
          'weighted_signal', ss.weighted_signal,
          'is_contradiction',
            (ss.is_domain_contradiction or ss.is_denial_contradiction or ss.is_date_contradiction or ss.is_region_contradiction or ss.is_country_contradiction),
          'is_denial_contradiction', ss.is_denial_contradiction,
          'is_domain_contradiction', ss.is_domain_contradiction,
          'is_date_contradiction', ss.is_date_contradiction,
          'is_region_contradiction', ss.is_region_contradiction,
          'is_country_contradiction', ss.is_country_contradiction
        )
        order by ss.signal_strength desc, ss.last_seen_at desc
      ) as signal_reasons
    from scored_signals ss
    group by ss.claim_id
  ),
  scored as (
    select
      p_user_id as user_id,
      b.claim_id,
      greatest(
        0::numeric,
        least(
          0.9999::numeric,
          round(
            (
              0.42 * greatest(coalesce(b.max_strength, 0::numeric), 0::numeric)
              + 0.28 * least(1.0::numeric, coalesce(b.weighted_sum, 0::numeric))
              + 0.12 * least(1.0::numeric, coalesce(b.signal_count, 0)::numeric / 4.0::numeric)
              + 0.10 * least(1.0::numeric, coalesce(b.evidence_type_count, 0)::numeric / 3.0::numeric)
              + 0.12 * least(1.0::numeric, coalesce(b.high_trust_signal_count, 0)::numeric / 2.0::numeric)
              - 0.24 * least(1.0::numeric, coalesce(b.contradiction_count, 0)::numeric / 2.0::numeric)
              - 0.18 * least(1.0::numeric, coalesce(b.denial_signal_count, 0)::numeric)
              - 0.08 * least(1.0::numeric, coalesce(b.stale_signal_count, 0)::numeric / 2.0::numeric)
            ),
            4
          )
        )
      )::numeric(5,4) as eligibility_score,
      b.signal_count,
      b.strong_signal_count,
      b.high_trust_signal_count,
      b.evidence_type_count,
      b.contradiction_count,
      b.denial_signal_count,
      b.stale_signal_count,
      coalesce(b.signal_reasons, '[]'::jsonb) as signal_reasons
    from base b
  ),
  tiered as (
    select
      s.*,
      public.claim_discovery_score_tier_v3(
        s.eligibility_score,
        s.strong_signal_count,
        s.high_trust_signal_count,
        s.evidence_type_count,
        s.contradiction_count,
        s.denial_signal_count
      ) as tier
    from scored s
  )
  insert into _prepared_candidates (user_id, claim_id, eligibility_score, tier, reasons, signal_summary, now_ts)
  select
    t.user_id,
    t.claim_id,
    t.eligibility_score,
    t.tier,
    jsonb_build_object(
      'reason_version', 3,
      'confidence_band', public.claim_discovery_confidence_band(t.eligibility_score, t.tier),
      'signal_count', t.signal_count,
      'strong_signal_count', t.strong_signal_count,
      'high_trust_signal_count', t.high_trust_signal_count,
      'evidence_type_count', t.evidence_type_count,
      'contradiction_count', t.contradiction_count,
      'denial_signal_count', t.denial_signal_count,
      'stale_signal_count', t.stale_signal_count,
      'top_signals',
        coalesce(
          (
            select jsonb_agg(sig.value)
            from (
              select value
              from jsonb_array_elements(t.signal_reasons)
              limit 8
            ) sig
          ),
          '[]'::jsonb
        )
    ) as reasons,
    jsonb_build_object(
      'confidence_band', public.claim_discovery_confidence_band(t.eligibility_score, t.tier),
      'signal_count', t.signal_count,
      'strong_signal_count', t.strong_signal_count,
      'high_trust_signal_count', t.high_trust_signal_count,
      'evidence_type_count', t.evidence_type_count,
      'contradiction_count', t.contradiction_count,
      'stale_signal_count', t.stale_signal_count
    ) as signal_summary,
    timezone('utc', now()) as now_ts
  from tiered t
  where t.eligibility_score >= 0.42;

  insert into public.user_claim_candidates (
    user_id,
    claim_id,
    eligibility_score,
    tier,
    reasons,
    signal_summary,
    first_scored_at,
    last_evaluated_at
  )
  select
    p.user_id,
    p.claim_id,
    p.eligibility_score,
    p.tier,
    p.reasons,
    p.signal_summary,
    p.now_ts,
    p.now_ts
  from _prepared_candidates p
  where p.tier is not null
  on conflict (user_id, claim_id) do update
    set
      eligibility_score = excluded.eligibility_score,
      tier = excluded.tier,
      reasons = excluded.reasons,
      signal_summary = excluded.signal_summary,
      last_evaluated_at = excluded.last_evaluated_at;

  delete from public.user_claim_candidates c
  where c.user_id = p_user_id
    and not exists (
      select 1
      from _prepared_candidates p
      where p.user_id = c.user_id
        and p.claim_id = c.claim_id
        and p.tier is not null
    );
end;
$$;

grant execute on function public.claim_discovery_score_tier_v3(numeric, integer, integer, integer, integer, integer) to authenticated;
grant execute on function public.claim_discovery_score_tier_v3(numeric, integer, integer, integer, integer, integer) to service_role;

grant execute on function public.claim_discovery_confidence_band(numeric, text) to authenticated;
grant execute on function public.claim_discovery_confidence_band(numeric, text) to service_role;

comment on function public.claim_discovery_score_tier_v3(numeric, integer, integer, integer, integer, integer)
  is 'Tier mapping v3 with evidence diversity, high-trust gating, and contradiction-safe confirmed rules.';

comment on function public.claim_discovery_confidence_band(numeric, text)
  is 'Maps score+tier into explainable confidence bands for UI/support visibility.';

comment on function public.recompute_user_claim_candidates(uuid)
  is 'V3 multi-signal scoring with contradiction penalties, evidence diversity, and confidence bands.';

commit;
