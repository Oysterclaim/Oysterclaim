begin;

create table if not exists public.claim_entities (
  entity_key text primary key,
  display_name text not null,
  entity_type text not null default 'brand_service'
    check (entity_type in ('brand_service', 'legal_entity', 'incident', 'umbrella_brand')),
  primary_domain text null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.claim_entity_aliases (
  id uuid primary key default gen_random_uuid(),
  entity_key text not null references public.claim_entities(entity_key) on delete cascade,
  alias_type text not null
    check (alias_type in ('brand', 'domain', 'hibp_name', 'legal_entity', 'courtlistener_party', 'keyword')),
  alias_value text not null,
  quality_score numeric(5,4) not null default 0.5 check (quality_score >= 0 and quality_score <= 1),
  source text not null default 'manual',
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint claim_entity_aliases_unique unique (entity_key, alias_type, alias_value)
);

create table if not exists public.claim_entity_claim_links (
  entity_key text not null references public.claim_entities(entity_key) on delete cascade,
  claim_id text not null references public.claim_catalog(claim_id) on delete cascade,
  link_type text not null default 'primary'
    check (link_type in ('primary', 'secondary', 'watchlist', 'historical')),
  confidence_score numeric(5,4) not null default 0.75 check (confidence_score >= 0 and confidence_score <= 1),
  source text not null default 'seed',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  primary key (entity_key, claim_id)
);

create table if not exists public.user_discovery_emails (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  email_normalized text not null,
  is_primary boolean not null default false,
  is_verified boolean not null default false,
  status text not null default 'active'
    check (status in ('active', 'removed')),
  source text not null default 'manual'
    check (source in ('onboarding', 'manual', 'gmail', 'imported')),
  first_seen_at timestamptz not null default timezone('utc', now()),
  last_scanned_at timestamptz null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint user_discovery_emails_unique unique (user_id, email_normalized)
);

create table if not exists public.user_claim_candidate_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  claim_id text not null references public.claim_catalog(claim_id) on delete cascade,
  candidate_source_type text null,
  candidate_reason_code text null,
  action_type text not null
    check (action_type in (
      'removed_from_your_claims',
      'opened_but_not_added',
      'opened_and_added',
      'marked_already_filed',
      'marked_not_relevant',
      'dismissed_notification'
    )),
  action_context jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_claim_entity_aliases_entity
  on public.claim_entity_aliases (entity_key, alias_type, is_active);

create index if not exists idx_claim_entity_aliases_value
  on public.claim_entity_aliases (lower(alias_value));

create index if not exists idx_claim_entity_claim_links_claim
  on public.claim_entity_claim_links (claim_id, link_type);

create index if not exists idx_user_discovery_emails_user_status
  on public.user_discovery_emails (user_id, status, is_primary desc, created_at desc);

create index if not exists idx_user_claim_candidate_feedback_user_claim
  on public.user_claim_candidate_feedback (user_id, claim_id, created_at desc);

create or replace function public.touch_discovery_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

drop trigger if exists trg_claim_entities_updated_at on public.claim_entities;
create trigger trg_claim_entities_updated_at
before update on public.claim_entities
for each row execute function public.touch_discovery_updated_at();

drop trigger if exists trg_claim_entity_aliases_updated_at on public.claim_entity_aliases;
create trigger trg_claim_entity_aliases_updated_at
before update on public.claim_entity_aliases
for each row execute function public.touch_discovery_updated_at();

drop trigger if exists trg_claim_entity_claim_links_updated_at on public.claim_entity_claim_links;
create trigger trg_claim_entity_claim_links_updated_at
before update on public.claim_entity_claim_links
for each row execute function public.touch_discovery_updated_at();

drop trigger if exists trg_user_discovery_emails_updated_at on public.user_discovery_emails;
create trigger trg_user_discovery_emails_updated_at
before update on public.user_discovery_emails
for each row execute function public.touch_discovery_updated_at();

alter table public.claim_discovery_signals
  add column if not exists entity_key text references public.claim_entities(entity_key) on delete set null,
  add column if not exists source_email text null,
  add column if not exists observed_at timestamptz null,
  add column if not exists event_date date null,
  add column if not exists last_revalidated_at timestamptz null,
  add column if not exists staleness_status text not null default 'fresh',
  add column if not exists decay_multiplier numeric(5,4) not null default 1.0;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'claim_discovery_signals_staleness_status_check'
  ) then
    alter table public.claim_discovery_signals
      add constraint claim_discovery_signals_staleness_status_check
      check (staleness_status in ('fresh', 'aging', 'stale', 'archived'));
  end if;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'claim_discovery_signals_decay_multiplier_check'
  ) then
    alter table public.claim_discovery_signals
      add constraint claim_discovery_signals_decay_multiplier_check
      check (decay_multiplier >= 0 and decay_multiplier <= 1);
  end if;
end;
$$;

update public.claim_discovery_signals
set
  observed_at = coalesce(observed_at, last_seen_at, created_at),
  last_revalidated_at = coalesce(last_revalidated_at, last_seen_at, created_at),
  event_date = coalesce(
    event_date,
    nullif(metadata ->> 'breach_date', '')::date
  )
where observed_at is null
   or last_revalidated_at is null
   or event_date is null;

alter table public.user_claim_candidates
  add column if not exists source_types jsonb not null default '[]'::jsonb,
  add column if not exists evidence_tier text not null default 'T1_weak_inference',
  add column if not exists is_hidden_in_your_claims boolean not null default false,
  add column if not exists is_hidden_in_browse boolean not null default false,
  add column if not exists hidden_at timestamptz null,
  add column if not exists source_emails jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'user_claim_candidates_evidence_tier_check'
  ) then
    alter table public.user_claim_candidates
      add constraint user_claim_candidates_evidence_tier_check
      check (evidence_tier in ('T0_unbacked', 'T1_weak_inference', 'T2_source_matched', 'T3_multi_source'));
  end if;
end;
$$;

create or replace function public.claim_discovery_signal_decay_multiplier(
  p_signal_type text,
  p_event_date date,
  p_observed_at timestamptz,
  p_expires_at timestamptz
)
returns numeric
language plpgsql
stable
as $$
declare
  v_age_days integer;
  v_anchor_date date;
begin
  if p_expires_at is not null and p_expires_at <= timezone('utc', now()) then
    return 0.10;
  end if;

  v_anchor_date := coalesce(p_event_date, p_observed_at::date, current_date);
  v_age_days := greatest(0, current_date - v_anchor_date);

  if p_signal_type in ('notice_email', 'receipt_email', 'payout_email', 'manual_upload') then
    if v_age_days <= 365 then
      return 1.00;
    elsif v_age_days <= 1095 then
      return 0.82;
    else
      return 0.58;
    end if;
  end if;

  if p_signal_type in ('transaction', 'lifecycle_email', 'deadline_email') then
    if v_age_days <= 365 then
      return 0.92;
    elsif v_age_days <= 1095 then
      return 0.68;
    else
      return 0.34;
    end if;
  end if;

  if v_age_days <= 365 then
    return 0.80;
  elsif v_age_days <= 1095 then
    return 0.52;
  else
    return 0.22;
  end if;
end;
$$;

create or replace function public.claim_discovery_signal_staleness_status(
  p_decay_multiplier numeric,
  p_expires_at timestamptz
)
returns text
language plpgsql
stable
as $$
begin
  if p_expires_at is not null and p_expires_at <= timezone('utc', now()) then
    return 'archived';
  elsif p_decay_multiplier >= 0.85 then
    return 'fresh';
  elsif p_decay_multiplier >= 0.45 then
    return 'aging';
  elsif p_decay_multiplier > 0.15 then
    return 'stale';
  end if;
  return 'archived';
end;
$$;

create or replace function public.refresh_claim_discovery_signal_state()
returns trigger
language plpgsql
as $$
begin
  new.observed_at := coalesce(new.observed_at, new.last_seen_at, new.created_at, timezone('utc', now()));
  new.last_revalidated_at := coalesce(new.last_revalidated_at, new.last_seen_at, new.created_at, timezone('utc', now()));
  new.decay_multiplier := public.claim_discovery_signal_decay_multiplier(
    new.signal_type,
    new.event_date,
    new.observed_at,
    new.expires_at
  );
  new.staleness_status := public.claim_discovery_signal_staleness_status(
    new.decay_multiplier,
    new.expires_at
  );
  return new;
end;
$$;

drop trigger if exists trg_claim_discovery_signal_state on public.claim_discovery_signals;
create trigger trg_claim_discovery_signal_state
before insert or update on public.claim_discovery_signals
for each row execute function public.refresh_claim_discovery_signal_state();

update public.claim_discovery_signals
set
  observed_at = coalesce(observed_at, last_seen_at, created_at),
  last_revalidated_at = coalesce(last_revalidated_at, last_seen_at, created_at),
  decay_multiplier = public.claim_discovery_signal_decay_multiplier(
    signal_type,
    event_date,
    coalesce(observed_at, last_seen_at, created_at),
    expires_at
  ),
  staleness_status = public.claim_discovery_signal_staleness_status(
    public.claim_discovery_signal_decay_multiplier(
      signal_type,
      event_date,
      coalesce(observed_at, last_seen_at, created_at),
      expires_at
    ),
    expires_at
  );

create or replace function public.claim_candidate_evidence_tier(
  p_tier text,
  p_signal_summary jsonb
)
returns text
language plpgsql
stable
as $$
declare
  v_strong_count integer := coalesce((p_signal_summary ->> 'strong_signal_count')::integer, 0);
  v_high_trust_count integer := coalesce((p_signal_summary ->> 'high_trust_signal_count')::integer, 0);
  v_evidence_type_count integer := coalesce((p_signal_summary ->> 'evidence_type_count')::integer, 0);
begin
  if p_tier = 'confirmed' and (v_high_trust_count >= 1 or (v_strong_count >= 2 and v_evidence_type_count >= 2)) then
    return 'T3_multi_source';
  elsif p_tier in ('confirmed', 'likely') then
    return 'T2_source_matched';
  elsif p_tier = 'watchlist' then
    return 'T1_weak_inference';
  end if;
  return 'T0_unbacked';
end;
$$;

create or replace function public.refresh_user_claim_candidate_state()
returns trigger
language plpgsql
as $$
begin
  new.evidence_tier := public.claim_candidate_evidence_tier(new.tier, new.signal_summary);
  if (new.is_hidden_in_your_claims or new.is_hidden_in_browse) then
    new.hidden_at := coalesce(new.hidden_at, timezone('utc', now()));
  else
    new.hidden_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_user_claim_candidate_state on public.user_claim_candidates;
create trigger trg_user_claim_candidate_state
before insert or update on public.user_claim_candidates
for each row execute function public.refresh_user_claim_candidate_state();

update public.user_claim_candidates
set evidence_tier = public.claim_candidate_evidence_tier(tier, signal_summary);

insert into public.claim_entities (entity_key, display_name, primary_domain, metadata)
select
  cc.claim_id as entity_key,
  cc.brand as display_name,
  nullif(
    regexp_replace(
      lower(coalesce(
        substring(cc.official_info_url from 'https?://([^/]+)'),
        substring(cc.official_claim_url from 'https?://([^/]+)')
      )),
      '^www\.',
      ''
    ),
    ''
  ) as primary_domain,
  jsonb_build_object(
    'seeded_from', 'claim_catalog',
    'claim_id', cc.claim_id
  )
from public.claim_catalog cc
on conflict (entity_key) do update
  set
    display_name = excluded.display_name,
    primary_domain = coalesce(public.claim_entities.primary_domain, excluded.primary_domain),
    metadata = public.claim_entities.metadata || excluded.metadata;

insert into public.claim_entity_claim_links (entity_key, claim_id, link_type, confidence_score, source)
select
  cc.claim_id as entity_key,
  cc.claim_id,
  'primary',
  0.95,
  'seed:claim_catalog'
from public.claim_catalog cc
on conflict (entity_key, claim_id) do update
  set
    confidence_score = greatest(public.claim_entity_claim_links.confidence_score, excluded.confidence_score),
    source = excluded.source;

insert into public.claim_entity_aliases (entity_key, alias_type, alias_value, quality_score, source, is_active)
select
  seeded.entity_key,
  seeded.alias_type,
  seeded.alias_value,
  seeded.quality_score,
  seeded.source,
  seeded.is_active
from (
  select
    ca.claim_id as entity_key,
    case
      when ca.alias_type in ('brand', 'domain', 'hibp_name', 'keyword') then ca.alias_type
      when ca.alias_type = 'merchant' then 'brand'
      else 'legal_entity'
    end as alias_type,
    ca.alias_value,
    max(coalesce(ca.quality_score, 0.5))::numeric(5,4) as quality_score,
    min(coalesce(ca.source, 'seed:claim_aliases')) as source,
    bool_or(coalesce(ca.is_active, true)) as is_active
  from public.claim_aliases ca
  where nullif(trim(ca.alias_value), '') is not null
  group by 1, 2, 3
) seeded
on conflict (entity_key, alias_type, alias_value) do update
  set
    quality_score = greatest(public.claim_entity_aliases.quality_score, excluded.quality_score),
    is_active = excluded.is_active,
    source = excluded.source;

drop view if exists public.user_claim_candidate_cards_v1;

create view public.user_claim_candidate_cards_v1 as
select
  c.user_id,
  c.claim_id,
  c.tier,
  c.eligibility_score,
  c.reasons,
  c.signal_summary,
  c.source_types,
  c.evidence_tier,
  c.is_hidden_in_your_claims,
  c.is_hidden_in_browse,
  c.source_emails,
  c.first_scored_at,
  c.last_evaluated_at,
  cc.brand,
  cc.title,
  cc.country_code,
  cc.eligible_regions,
  cc.status,
  cc.deadline_date,
  cc.amount_max_cents,
  cc.payout_estimate_cents,
  cc.proof_required,
  cc.official_info_url,
  cc.official_claim_url,
  cc.mode_default,
  cc.quiz_enabled,
  cc.visibility_mode,
  cc.claim_category,
  cc.discovery_priority
from public.user_claim_candidates c
join public.claim_catalog cc
  on cc.claim_id = c.claim_id;

grant select on public.user_claim_candidate_cards_v1 to authenticated;

alter table public.claim_entities enable row level security;
alter table public.claim_entity_aliases enable row level security;
alter table public.claim_entity_claim_links enable row level security;
alter table public.user_discovery_emails enable row level security;
alter table public.user_claim_candidate_feedback enable row level security;

drop policy if exists "Users read own discovery emails" on public.user_discovery_emails;
create policy "Users read own discovery emails"
  on public.user_discovery_emails
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users write own discovery emails" on public.user_discovery_emails;
create policy "Users write own discovery emails"
  on public.user_discovery_emails
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users read own candidate feedback" on public.user_claim_candidate_feedback;
create policy "Users read own candidate feedback"
  on public.user_claim_candidate_feedback
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users write own candidate feedback" on public.user_claim_candidate_feedback;
create policy "Users write own candidate feedback"
  on public.user_claim_candidate_feedback
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Admin read claim_entities" on public.claim_entities;
create policy "Admin read claim_entities"
  on public.claim_entities
  for select
  to authenticated
  using (public.current_user_is_admin());

drop policy if exists "Admin write claim_entities" on public.claim_entities;
create policy "Admin write claim_entities"
  on public.claim_entities
  for all
  to authenticated
  using (public.current_user_is_admin())
  with check (public.current_user_is_admin());

drop policy if exists "Admin read claim_entity_aliases" on public.claim_entity_aliases;
create policy "Admin read claim_entity_aliases"
  on public.claim_entity_aliases
  for select
  to authenticated
  using (public.current_user_is_admin());

drop policy if exists "Admin write claim_entity_aliases" on public.claim_entity_aliases;
create policy "Admin write claim_entity_aliases"
  on public.claim_entity_aliases
  for all
  to authenticated
  using (public.current_user_is_admin())
  with check (public.current_user_is_admin());

drop policy if exists "Admin read claim_entity_claim_links" on public.claim_entity_claim_links;
create policy "Admin read claim_entity_claim_links"
  on public.claim_entity_claim_links
  for select
  to authenticated
  using (public.current_user_is_admin());

drop policy if exists "Admin write claim_entity_claim_links" on public.claim_entity_claim_links;
create policy "Admin write claim_entity_claim_links"
  on public.claim_entity_claim_links
  for all
  to authenticated
  using (public.current_user_is_admin())
  with check (public.current_user_is_admin());

comment on table public.claim_entities is
  'Canonical discovery entities that unify HIBP incidents, CourtListener parties, and Claimly claims.';

comment on table public.claim_entity_aliases is
  'Source-typed aliases attached to canonical entities for exact and curated discovery matching.';

comment on table public.claim_entity_claim_links is
  'Normalized links from canonical entities to Claimly claim ids.';

comment on table public.user_discovery_emails is
  'User-managed discovery emails supporting multi-email breach and claim matching.';

comment on table public.user_claim_candidate_feedback is
  'User behavior feedback loop for candidate quality, relevance, and already-filed semantics.';

comment on column public.claim_discovery_signals.decay_multiplier is
  'Operational freshness multiplier used to reduce stale signal influence without losing audit history.';

comment on column public.user_claim_candidates.evidence_tier is
  'Discovery-layer evidence tier aligned with candidate confidence and future filing evidence quality.';

commit;
