-- Step 9: Day 4 aggressive discovery (state unclaimed property integration).

begin;

create table if not exists public.unclaimed_property_sources (
  state_code text primary key check (state_code ~ '^[A-Z]{2}$'),
  state_name text not null,
  search_url text not null check (search_url ~ '^https?://'),
  provider text not null default 'manual_portal',
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.unclaimed_property_search_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  state_code text not null references public.unclaimed_property_sources(state_code),
  requested_name text not null check (length(trim(requested_name)) > 0),
  requested_city text null,
  status text not null default 'running'
    check (status in ('running', 'completed', 'manual_review_required', 'failed')),
  provider text not null default 'proxy_or_manual',
  manual_search_url text null check (manual_search_url is null or manual_search_url ~ '^https?://'),
  match_count integer not null default 0 check (match_count >= 0),
  summary jsonb not null default '{}'::jsonb,
  error_text text null,
  started_at timestamptz not null default timezone('utc', now()),
  completed_at timestamptz null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_unclaimed_property_search_runs_user_started
  on public.unclaimed_property_search_runs(user_id, started_at desc);

create index if not exists idx_unclaimed_property_search_runs_status_started
  on public.unclaimed_property_search_runs(status, started_at desc);

create table if not exists public.unclaimed_property_matches (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.unclaimed_property_search_runs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  state_code text not null references public.unclaimed_property_sources(state_code),
  owner_name text not null check (length(trim(owner_name)) > 0),
  holder_name text null,
  property_type text null,
  reported_city text null,
  amount_cents integer null check (amount_cents is null or amount_cents >= 0),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  source_ref text not null check (length(trim(source_ref)) > 0),
  source_url text null check (source_url is null or source_url ~ '^https?://'),
  confidence numeric(5,4) not null check (confidence >= 0 and confidence <= 1),
  confidence_band text not null check (confidence_band in ('high', 'medium', 'low')),
  review_status text not null default 'candidate'
    check (review_status in ('candidate', 'manual_review', 'confirmed', 'dismissed')),
  reason jsonb not null default '{}'::jsonb,
  raw_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint unclaimed_property_matches_unique_source unique (user_id, state_code, source_ref)
);

create index if not exists idx_unclaimed_property_matches_user_created
  on public.unclaimed_property_matches(user_id, created_at desc);

create index if not exists idx_unclaimed_property_matches_user_confidence
  on public.unclaimed_property_matches(user_id, confidence desc, created_at desc);

create index if not exists idx_unclaimed_property_matches_user_status
  on public.unclaimed_property_matches(user_id, review_status, created_at desc);

alter table public.unclaimed_property_sources enable row level security;
alter table public.unclaimed_property_search_runs enable row level security;
alter table public.unclaimed_property_matches enable row level security;

drop policy if exists "Public read unclaimed_property_sources" on public.unclaimed_property_sources;
create policy "Public read unclaimed_property_sources"
  on public.unclaimed_property_sources
  for select
  using (is_active = true);

drop policy if exists "Users read own unclaimed_property_search_runs" on public.unclaimed_property_search_runs;
create policy "Users read own unclaimed_property_search_runs"
  on public.unclaimed_property_search_runs
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Service role full unclaimed_property_search_runs" on public.unclaimed_property_search_runs;
create policy "Service role full unclaimed_property_search_runs"
  on public.unclaimed_property_search_runs
  for all
  to service_role
  using (true)
  with check (true);

drop policy if exists "Users read own unclaimed_property_matches" on public.unclaimed_property_matches;
create policy "Users read own unclaimed_property_matches"
  on public.unclaimed_property_matches
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users update own unclaimed_property_matches_review" on public.unclaimed_property_matches;
create policy "Users update own unclaimed_property_matches_review"
  on public.unclaimed_property_matches
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and review_status in ('candidate', 'manual_review', 'confirmed', 'dismissed')
  );

drop policy if exists "Service role full unclaimed_property_matches" on public.unclaimed_property_matches;
create policy "Service role full unclaimed_property_matches"
  on public.unclaimed_property_matches
  for all
  to service_role
  using (true)
  with check (true);

drop trigger if exists trg_unclaimed_property_sources_updated_at on public.unclaimed_property_sources;
create trigger trg_unclaimed_property_sources_updated_at
before update on public.unclaimed_property_sources
for each row execute function public.set_updated_at_timestamp();

drop trigger if exists trg_unclaimed_property_search_runs_updated_at on public.unclaimed_property_search_runs;
create trigger trg_unclaimed_property_search_runs_updated_at
before update on public.unclaimed_property_search_runs
for each row execute function public.set_updated_at_timestamp();

drop trigger if exists trg_unclaimed_property_matches_updated_at on public.unclaimed_property_matches;
create trigger trg_unclaimed_property_matches_updated_at
before update on public.unclaimed_property_matches
for each row execute function public.set_updated_at_timestamp();

insert into public.unclaimed_property_sources (state_code, state_name, search_url, provider, is_active)
values
  ('AL', 'Alabama', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('AK', 'Alaska', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('AZ', 'Arizona', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('AR', 'Arkansas', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('CA', 'California', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('CO', 'Colorado', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('CT', 'Connecticut', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('DE', 'Delaware', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('FL', 'Florida', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('GA', 'Georgia', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('HI', 'Hawaii', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('ID', 'Idaho', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('IL', 'Illinois', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('IN', 'Indiana', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('IA', 'Iowa', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('KS', 'Kansas', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('KY', 'Kentucky', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('LA', 'Louisiana', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('ME', 'Maine', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('MD', 'Maryland', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('MA', 'Massachusetts', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('MI', 'Michigan', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('MN', 'Minnesota', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('MS', 'Mississippi', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('MO', 'Missouri', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('MT', 'Montana', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('NE', 'Nebraska', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('NV', 'Nevada', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('NH', 'New Hampshire', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('NJ', 'New Jersey', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('NM', 'New Mexico', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('NY', 'New York', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('NC', 'North Carolina', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('ND', 'North Dakota', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('OH', 'Ohio', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('OK', 'Oklahoma', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('OR', 'Oregon', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('PA', 'Pennsylvania', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('RI', 'Rhode Island', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('SC', 'South Carolina', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('SD', 'South Dakota', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('TN', 'Tennessee', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('TX', 'Texas', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('UT', 'Utah', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('VT', 'Vermont', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('VA', 'Virginia', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('WA', 'Washington', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('WV', 'West Virginia', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('WI', 'Wisconsin', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('WY', 'Wyoming', 'https://www.missingmoney.com/app/search', 'missingmoney', true),
  ('DC', 'District of Columbia', 'https://www.missingmoney.com/app/search', 'missingmoney', true)
on conflict (state_code) do update
set
  state_name = excluded.state_name,
  search_url = excluded.search_url,
  provider = excluded.provider,
  is_active = excluded.is_active,
  updated_at = timezone('utc', now());

comment on table public.unclaimed_property_sources is
  'State-level unclaimed property search endpoints used by Day 4 discovery integration.';
comment on table public.unclaimed_property_search_runs is
  'Audit/log of user-initiated unclaimed property search runs.';
comment on table public.unclaimed_property_matches is
  'Confidence-scored unclaimed property candidate matches requiring user review where ambiguous.';

commit;
