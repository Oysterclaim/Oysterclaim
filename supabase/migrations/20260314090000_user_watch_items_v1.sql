begin;

create table if not exists public.user_watch_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  watch_key text not null,
  entity_key text null references public.claim_entities(entity_key) on delete set null,
  related_claim_id text null references public.claim_catalog(claim_id) on delete set null,
  source_type text not null
    check (source_type in ('hibp', 'databreach', 'courtlistener', 'gmail')),
  status text not null default 'watching'
    check (status in ('watching', 'researching', 'claim_opened', 'no_active_path', 'dismissed')),
  breach_name text not null,
  breach_domain text null,
  source_email text null,
  breach_date date null,
  note text null,
  metadata jsonb not null default '{}'::jsonb,
  first_seen_at timestamptz not null default timezone('utc', now()),
  last_checked_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint user_watch_items_unique unique (user_id, watch_key)
);

create index if not exists idx_user_watch_items_user_status
  on public.user_watch_items (user_id, status, updated_at desc);

drop trigger if exists trg_user_watch_items_updated_at on public.user_watch_items;
create trigger trg_user_watch_items_updated_at
before update on public.user_watch_items
for each row execute function public.touch_discovery_updated_at();

alter table public.user_watch_items enable row level security;

drop policy if exists "Users read own watch items" on public.user_watch_items;
create policy "Users read own watch items"
  on public.user_watch_items
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users write own watch items" on public.user_watch_items;
create policy "Users write own watch items"
  on public.user_watch_items
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

comment on table public.user_watch_items is
  'Personal monitoring items created from relevant breach or research evidence when no verified claim form is open yet.';

commit;
