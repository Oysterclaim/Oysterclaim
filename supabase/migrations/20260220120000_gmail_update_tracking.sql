-- Gmail sync tracking tables for settlement and payout update events.

create table if not exists public.gmail_sync_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_scan_at timestamptz,
  last_success_at timestamptz,
  last_error text,
  last_error_at timestamptz,
  last_history_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.gmail_update_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  gmail_message_id text not null,
  gmail_thread_id text,
  message_date timestamptz,
  from_email text,
  from_domain text,
  subject text,
  snippet text,
  event_type text not null check (
    event_type in (
      'payout_detected',
      'claim_received',
      'claim_approved',
      'claim_denied',
      'deadline_reminder',
      'settlement_update',
      'unknown'
    )
  ),
  event_subtype text,
  claim_id text,
  confidence numeric(5,4) not null default 0 check (confidence >= 0 and confidence <= 1),
  is_read boolean not null default false,
  raw_metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create unique index if not exists idx_gmail_update_events_user_message
  on public.gmail_update_events(user_id, gmail_message_id);

create index if not exists idx_gmail_update_events_user_read_created
  on public.gmail_update_events(user_id, is_read, created_at desc);

create index if not exists idx_gmail_update_events_user_type_created
  on public.gmail_update_events(user_id, event_type, created_at desc);

alter table public.gmail_sync_state enable row level security;
alter table public.gmail_update_events enable row level security;

drop policy if exists "Users can read own gmail_sync_state" on public.gmail_sync_state;
create policy "Users can read own gmail_sync_state"
  on public.gmail_sync_state
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can update own gmail_sync_state" on public.gmail_sync_state;
create policy "Users can update own gmail_sync_state"
  on public.gmail_sync_state
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can read own gmail_update_events" on public.gmail_update_events;
create policy "Users can read own gmail_update_events"
  on public.gmail_update_events
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can update own gmail_update_events" on public.gmail_update_events;
create policy "Users can update own gmail_update_events"
  on public.gmail_update_events
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create or replace function public.set_updated_at_timestamp()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists gmail_sync_state_updated_at on public.gmail_sync_state;
create trigger gmail_sync_state_updated_at
  before update on public.gmail_sync_state
  for each row execute function public.set_updated_at_timestamp();
