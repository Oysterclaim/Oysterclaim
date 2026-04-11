create table if not exists public.oyster_support_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id text not null,
  amount_cents int not null,
  payment_intent_id text,
  charged_at timestamptz not null default now(),
  unique(user_id, request_id)
);

create index if not exists idx_oyster_support_payments_user_id
  on public.oyster_support_payments(user_id);

alter table public.oyster_support_payments enable row level security;

create policy "Users can manage own oyster_support_payments"
  on public.oyster_support_payments for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
