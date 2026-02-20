-- Stripe payment backend: store customer id per user and track fee charges (idempotency).

create table if not exists public.stripe_customers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  stripe_customer_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_stripe_customers_user_id on public.stripe_customers(user_id);

-- One row per claim per user when we've charged the fee (idempotency).
create table if not exists public.claim_fee_charges (
  id uuid primary key default gen_random_uuid(),
  claim_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  amount_cents int not null,
  charged_at timestamptz not null default now(),
  unique(claim_id, user_id)
);

create index if not exists idx_claim_fee_charges_claim_user on public.claim_fee_charges(claim_id, user_id);

-- RLS: users can only read/write their own row in stripe_customers and claim_fee_charges.
alter table public.stripe_customers enable row level security;
alter table public.claim_fee_charges enable row level security;

create policy "Users can manage own stripe_customers"
  on public.stripe_customers for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can manage own claim_fee_charges"
  on public.claim_fee_charges for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Service role (used by Edge Functions) bypasses RLS, so no policy needed for backend.
