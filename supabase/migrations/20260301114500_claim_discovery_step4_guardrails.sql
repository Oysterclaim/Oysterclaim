-- Step 4: Precision guardrails + contradiction-aware scoring for discovery candidates.

begin;

create or replace function public.claim_discovery_score_tier_v2(
  p_score numeric,
  p_strong_signal_count integer,
  p_high_trust_signal_count integer,
  p_contradiction_count integer,
  p_denial_signal_count integer
)
returns text
language plpgsql
immutable
as $$
begin
  -- Any contradiction blocks confirmed tier.
  if coalesce(p_contradiction_count, 0) > 0 or coalesce(p_denial_signal_count, 0) > 0 then
    if p_score >= 0.72 and coalesce(p_contradiction_count, 0) <= 1 then
      return 'likely';
    elsif p_score >= 0.45 then
      return 'watchlist';
    end if;
    return null;
  end if;

  -- Strict confirmed gate for precision.
  if p_score >= 0.90
     and coalesce(p_strong_signal_count, 0) >= 2
     and coalesce(p_high_trust_signal_count, 0) >= 1 then
    return 'confirmed';
  elsif p_score >= 0.62
    and (coalesce(p_strong_signal_count, 0) >= 1 or coalesce(p_high_trust_signal_count, 0) >= 1) then
    return 'likely';
  elsif p_score >= 0.40 then
    return 'watchlist';
  end if;

  return null;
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

  insert into _prepared_candidates (user_id, claim_id, eligibility_score, tier, reasons, signal_summary, now_ts)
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
      lower(coalesce(s.reason->>'event_type', '')) as event_type_norm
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
      (ps.event_type_norm = 'claim_denied') as is_denial_contradiction
    from prepared_signals ps
  ),
  base as (
    select
      ss.claim_id,
      count(*)::int as signal_count,
      count(*) filter (where ss.signal_strength >= 0.8)::int as strong_signal_count,
      count(*) filter (
        where ss.signal_type in ('notice_email', 'payout_email', 'receipt_email', 'transaction')
          and ss.signal_strength >= 0.75
      )::int as high_trust_signal_count,
      count(*) filter (where ss.is_denial_contradiction)::int as denial_signal_count,
      count(*) filter (where ss.is_domain_contradiction)::int as domain_contradiction_count,
      count(*) filter (where ss.is_denial_contradiction or ss.is_domain_contradiction)::int as contradiction_count,
      max(ss.signal_strength)::numeric(5,4) as max_strength,
      sum(
        ss.signal_strength * case ss.signal_type
          when 'payout_email' then 1.18
          when 'notice_email' then 1.00
          when 'lifecycle_email' then 0.90
          when 'deadline_email' then 0.82
          when 'receipt_email' then 1.06
          when 'transaction' then 1.12
          when 'manual_upload' then 0.98
          when 'profile_match' then 0.60
          else 0.72
        end
      )::numeric as weighted_sum,
      jsonb_agg(
        jsonb_build_object(
          'signal_type', ss.signal_type,
          'signal_strength', ss.signal_strength,
          'source_ref', ss.source_ref,
          'reason', ss.reason,
          'at', ss.last_seen_at,
          'is_contradiction', (ss.is_denial_contradiction or ss.is_domain_contradiction),
          'is_denial_contradiction', ss.is_denial_contradiction,
          'is_domain_contradiction', ss.is_domain_contradiction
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
              0.45 * greatest(coalesce(b.max_strength, 0::numeric), 0::numeric)
              + 0.30 * least(1.0::numeric, coalesce(b.weighted_sum, 0::numeric))
              + 0.12 * least(1.0::numeric, coalesce(b.signal_count, 0)::numeric / 3.0::numeric)
              + 0.13 * least(1.0::numeric, coalesce(b.high_trust_signal_count, 0)::numeric / 2.0::numeric)
              - 0.25 * least(1.0::numeric, coalesce(b.contradiction_count, 0)::numeric / 2.0::numeric)
              - 0.18 * least(1.0::numeric, coalesce(b.denial_signal_count, 0)::numeric)
            ),
            4
          )
        )
      )::numeric(5,4) as eligibility_score,
      b.signal_count,
      b.strong_signal_count,
      b.high_trust_signal_count,
      b.contradiction_count,
      b.denial_signal_count,
      b.domain_contradiction_count,
      coalesce(b.signal_reasons, '[]'::jsonb) as signal_reasons
    from base b
  )
  select
    s.user_id,
    s.claim_id,
    s.eligibility_score,
    public.claim_discovery_score_tier_v2(
      s.eligibility_score,
      s.strong_signal_count,
      s.high_trust_signal_count,
      s.contradiction_count,
      s.denial_signal_count
    ) as tier,
    jsonb_build_object(
      'reason_version', 2,
      'signal_count', s.signal_count,
      'strong_signal_count', s.strong_signal_count,
      'high_trust_signal_count', s.high_trust_signal_count,
      'contradiction_count', s.contradiction_count,
      'denial_signal_count', s.denial_signal_count,
      'domain_contradiction_count', s.domain_contradiction_count,
      'top_signals',
        coalesce(
          (
            select jsonb_agg(sig.value)
            from (
              select value
              from jsonb_array_elements(s.signal_reasons)
              limit 8
            ) sig
          ),
          '[]'::jsonb
        )
    ) as reasons,
    jsonb_build_object(
      'signal_count', s.signal_count,
      'strong_signal_count', s.strong_signal_count,
      'high_trust_signal_count', s.high_trust_signal_count,
      'contradiction_count', s.contradiction_count
    ) as signal_summary,
    timezone('utc', now()) as now_ts
  from scored s
  where s.eligibility_score >= 0.40;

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

grant execute on function public.claim_discovery_score_tier_v2(numeric, integer, integer, integer, integer) to authenticated;
grant execute on function public.claim_discovery_score_tier_v2(numeric, integer, integer, integer, integer) to service_role;

comment on function public.claim_discovery_score_tier_v2(numeric, integer, integer, integer, integer)
  is 'Strict tiering with contradiction gates to protect confirmed precision.';

commit;
