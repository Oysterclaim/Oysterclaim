-- Step 2: Discovery signal ledger + tiered user claim candidates.

begin;

create table if not exists public.claim_discovery_signals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  claim_id text not null references public.claim_catalog(claim_id) on delete cascade,
  signal_type text not null check (
    signal_type in (
      'notice_email',
      'lifecycle_email',
      'payout_email',
      'deadline_email',
      'receipt_email',
      'transaction',
      'manual_upload',
      'profile_match'
    )
  ),
  signal_strength numeric(5,4) not null check (signal_strength >= 0 and signal_strength <= 1),
  source_ref text not null check (length(trim(source_ref)) > 0),
  reason jsonb not null default '{}'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  last_seen_at timestamptz not null default timezone('utc', now()),
  expires_at timestamptz null,
  constraint claim_discovery_signals_unique_source unique (user_id, claim_id, signal_type, source_ref)
);

create index if not exists idx_claim_discovery_signals_user_created
  on public.claim_discovery_signals (user_id, created_at desc);

create index if not exists idx_claim_discovery_signals_user_claim
  on public.claim_discovery_signals (user_id, claim_id, last_seen_at desc);

create index if not exists idx_claim_discovery_signals_type_strength
  on public.claim_discovery_signals (signal_type, signal_strength desc);

alter table public.claim_discovery_signals enable row level security;

drop policy if exists "Users read own claim_discovery_signals" on public.claim_discovery_signals;
create policy "Users read own claim_discovery_signals"
  on public.claim_discovery_signals
  for select
  to authenticated
  using (auth.uid() = user_id);

create table if not exists public.user_claim_candidates (
  user_id uuid not null references auth.users(id) on delete cascade,
  claim_id text not null references public.claim_catalog(claim_id) on delete cascade,
  eligibility_score numeric(5,4) not null check (eligibility_score >= 0 and eligibility_score <= 1),
  tier text not null check (tier in ('confirmed', 'likely', 'watchlist')),
  reasons jsonb not null default '{}'::jsonb,
  signal_summary jsonb not null default '{}'::jsonb,
  first_scored_at timestamptz not null default timezone('utc', now()),
  last_evaluated_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  primary key (user_id, claim_id)
);

create index if not exists idx_user_claim_candidates_user_tier_score
  on public.user_claim_candidates (user_id, tier, eligibility_score desc);

create index if not exists idx_user_claim_candidates_last_eval
  on public.user_claim_candidates (last_evaluated_at desc);

alter table public.user_claim_candidates enable row level security;

drop policy if exists "Users read own user_claim_candidates" on public.user_claim_candidates;
create policy "Users read own user_claim_candidates"
  on public.user_claim_candidates
  for select
  to authenticated
  using (auth.uid() = user_id);

create or replace function public.touch_user_claim_candidates_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

drop trigger if exists trg_user_claim_candidates_updated_at on public.user_claim_candidates;
create trigger trg_user_claim_candidates_updated_at
before update on public.user_claim_candidates
for each row
execute function public.touch_user_claim_candidates_updated_at();

create or replace function public.claim_discovery_score_tier(
  p_score numeric,
  p_strong_signal_count integer
)
returns text
language plpgsql
immutable
as $$
begin
  if p_score >= 0.85 and (coalesce(p_strong_signal_count, 0) >= 1 or p_score >= 0.92) then
    return 'confirmed';
  elsif p_score >= 0.60 then
    return 'likely';
  elsif p_score >= 0.35 then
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
  with base as (
    select
      s.claim_id,
      count(*)::int as signal_count,
      count(*) filter (where s.signal_strength >= 0.8)::int as strong_signal_count,
      max(s.signal_strength)::numeric(5,4) as max_strength,
      sum(
        s.signal_strength * case s.signal_type
          when 'payout_email' then 1.20
          when 'notice_email' then 1.00
          when 'lifecycle_email' then 0.92
          when 'deadline_email' then 0.84
          when 'receipt_email' then 1.05
          when 'transaction' then 1.10
          when 'manual_upload' then 0.98
          when 'profile_match' then 0.55
          else 0.70
        end
      )::numeric as weighted_sum,
      jsonb_agg(
        jsonb_build_object(
          'signal_type', s.signal_type,
          'signal_strength', s.signal_strength,
          'source_ref', s.source_ref,
          'reason', s.reason,
          'at', s.last_seen_at
        )
        order by s.signal_strength desc, s.last_seen_at desc
      ) as signal_reasons
    from public.claim_discovery_signals s
    join public.claim_catalog c
      on c.claim_id = s.claim_id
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
    group by s.claim_id
  ),
  scored as (
    select
      p_user_id as user_id,
      b.claim_id,
      least(
        0.9999::numeric,
        round((
          0.55 * greatest(coalesce(b.max_strength, 0::numeric), 0::numeric)
          + 0.35 * least(1.0::numeric, coalesce(b.weighted_sum, 0::numeric))
          + 0.10 * least(1.0::numeric, coalesce(b.signal_count, 0)::numeric / 3.0::numeric)
        ), 4)
      ) as eligibility_score,
      b.signal_count,
      b.strong_signal_count,
      coalesce(b.signal_reasons, '[]'::jsonb) as signal_reasons
    from base b
  )
  select
    s.user_id,
    s.claim_id,
    s.eligibility_score,
    public.claim_discovery_score_tier(s.eligibility_score, s.strong_signal_count) as tier,
    jsonb_build_object(
      'reason_version', 1,
      'signal_count', s.signal_count,
      'strong_signal_count', s.strong_signal_count,
      'top_signals',
        coalesce(
          (
            select jsonb_agg(sig.value)
            from (
              select value
              from jsonb_array_elements(s.signal_reasons)
              limit 6
            ) sig
          ),
          '[]'::jsonb
        )
    ) as reasons,
    jsonb_build_object(
      'signal_count', s.signal_count,
      'strong_signal_count', s.strong_signal_count
    ) as signal_summary,
    timezone('utc', now()) as now_ts
  from scored s
  where s.eligibility_score >= 0.35;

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

grant execute on function public.recompute_user_claim_candidates(uuid) to authenticated;
grant execute on function public.recompute_user_claim_candidates(uuid) to service_role;

comment on table public.claim_discovery_signals is 'Per-user claim discovery signal ledger (emails, receipts, transactions, manual proof).';
comment on table public.user_claim_candidates is 'Tiered user claim candidates computed from discovery signals.';
comment on function public.recompute_user_claim_candidates(uuid) is 'Recomputes tiered discovery candidates for one user.';

commit;
