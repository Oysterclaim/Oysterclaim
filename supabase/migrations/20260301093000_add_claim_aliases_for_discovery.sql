-- Dynamic aliases for claim discovery matching (Gmail + future discovery signals).

create table if not exists public.claim_aliases (
  id uuid primary key default gen_random_uuid(),
  claim_id text not null references public.claim_catalog(claim_id) on delete cascade,
  alias_type text not null check (alias_type in ('domain', 'keyword', 'brand', 'merchant')),
  alias_value text not null check (length(trim(alias_value)) > 0),
  quality_score numeric(5,4) not null default 1 check (quality_score >= 0 and quality_score <= 1),
  is_active boolean not null default true,
  source text not null default 'manual',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint claim_aliases_claim_type_value_unique unique (claim_id, alias_type, alias_value)
);

create index if not exists idx_claim_aliases_claim_id
  on public.claim_aliases (claim_id);

create index if not exists idx_claim_aliases_type_active
  on public.claim_aliases (alias_type, is_active);

create index if not exists idx_claim_aliases_value_lower
  on public.claim_aliases (lower(alias_value));

alter table public.claim_aliases enable row level security;

drop policy if exists "Admin read claim_aliases" on public.claim_aliases;
create policy "Admin read claim_aliases"
  on public.claim_aliases
  for select
  using (public.current_user_is_admin());

drop policy if exists "Admin write claim_aliases" on public.claim_aliases;
create policy "Admin write claim_aliases"
  on public.claim_aliases
  for all
  using (public.current_user_is_admin())
  with check (public.current_user_is_admin());

create or replace function public.touch_claim_aliases_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_claim_aliases_updated_at on public.claim_aliases;
create trigger trg_claim_aliases_updated_at
before update on public.claim_aliases
for each row execute function public.touch_claim_aliases_updated_at();

comment on table public.claim_aliases is 'DB-backed claim matching aliases for discovery (domains, keywords, brands, merchants).';
comment on column public.claim_aliases.quality_score is 'Signal strength (0-1) used by discovery scoring.';
comment on column public.claim_aliases.source is 'Origin of alias row: manual, seed:official_claim_url, seed:brand, etc.';

-- Seed domains from official claim URLs so discovery has immediate dynamic coverage.
insert into public.claim_aliases (claim_id, alias_type, alias_value, source)
select
  c.claim_id,
  'domain',
  trim(trailing '/' from regexp_replace(regexp_replace(lower(c.official_claim_url), '^https?://', ''), '/.*$', '')),
  'seed:official_claim_url'
from public.claim_catalog c
where coalesce(trim(c.official_claim_url), '') <> ''
on conflict (claim_id, alias_type, alias_value) do nothing;

-- Seed brand aliases from claim catalog display names.
insert into public.claim_aliases (claim_id, alias_type, alias_value, source)
select
  c.claim_id,
  'brand',
  lower(trim(c.brand)),
  'seed:brand'
from public.claim_catalog c
where coalesce(trim(c.brand), '') <> ''
on conflict (claim_id, alias_type, alias_value) do nothing;
