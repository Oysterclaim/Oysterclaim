-- Step 6: Day 1 aggressive discovery foundation (receipt -> purchase timeline).

begin;

create table if not exists public.user_purchase_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  gmail_message_id text not null check (length(trim(gmail_message_id)) > 0),
  gmail_thread_id text,
  message_date timestamptz null,
  purchase_date timestamptz null,
  from_email text,
  from_domain text,
  merchant_name text,
  merchant_domain text,
  order_id text,
  amount_cents integer check (amount_cents is null or amount_cents >= 0),
  currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  confidence numeric(5,4) not null default 0 check (confidence >= 0 and confidence <= 1),
  source_type text not null default 'receipt_email' check (source_type in ('receipt_email')),
  evidence jsonb not null default '{}'::jsonb,
  raw_metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint user_purchase_events_user_message_unique unique (user_id, gmail_message_id)
);

create index if not exists idx_user_purchase_events_user_purchase_date
  on public.user_purchase_events (user_id, purchase_date desc);

create index if not exists idx_user_purchase_events_user_merchant_date
  on public.user_purchase_events (user_id, merchant_domain, purchase_date desc);

create index if not exists idx_user_purchase_events_user_confidence
  on public.user_purchase_events (user_id, confidence desc);

alter table public.user_purchase_events enable row level security;

drop policy if exists "Users read own user_purchase_events" on public.user_purchase_events;
create policy "Users read own user_purchase_events"
  on public.user_purchase_events
  for select
  to authenticated
  using (auth.uid() = user_id);

drop trigger if exists trg_user_purchase_events_updated_at on public.user_purchase_events;
create trigger trg_user_purchase_events_updated_at
before update on public.user_purchase_events
for each row
execute function public.set_updated_at_timestamp();

comment on table public.user_purchase_events is
  'Receipt-derived purchase timeline events used for claim discovery matching.';
comment on column public.user_purchase_events.evidence is
  'Structured extraction evidence (receipt keywords, product hints, parser reasons).';

commit;
