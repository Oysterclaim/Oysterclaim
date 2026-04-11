-- Gmail-derived claim ID / PIN extraction ledger (OAuth-dependent enrichment).
-- Stores user-scoped claim secrets found in settlement emails so the app can
-- import them into on-device vault and reduce notice-ID friction.

begin;

create table if not exists public.gmail_extracted_claim_secrets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  claim_id text not null references public.claim_catalog(claim_id) on delete cascade,
  gmail_message_id text not null check (length(trim(gmail_message_id)) > 0),
  gmail_thread_id text null,
  message_date timestamptz null,
  secret_type text not null check (secret_type in ('claim_id', 'pin')),
  secret_value text not null check (length(trim(secret_value)) between 4 and 64),
  display_hint text not null check (length(trim(display_hint)) > 0),
  confidence numeric(5,4) not null check (confidence >= 0 and confidence <= 1),
  source text not null default 'gmail_sync_v1',
  evidence jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  last_seen_at timestamptz not null default timezone('utc', now()),
  constraint gmail_extracted_claim_secrets_unique_value
    unique (user_id, claim_id, secret_type, secret_value)
);

create index if not exists idx_gmail_extracted_claim_secrets_user_seen
  on public.gmail_extracted_claim_secrets(user_id, last_seen_at desc);

create index if not exists idx_gmail_extracted_claim_secrets_claim
  on public.gmail_extracted_claim_secrets(user_id, claim_id, secret_type);

alter table public.gmail_extracted_claim_secrets enable row level security;

drop policy if exists "Users read own gmail_extracted_claim_secrets" on public.gmail_extracted_claim_secrets;
create policy "Users read own gmail_extracted_claim_secrets"
  on public.gmail_extracted_claim_secrets
  for select
  to authenticated
  using (auth.uid() = user_id);

comment on table public.gmail_extracted_claim_secrets is
  'User-scoped claim ID/PIN values extracted from Gmail notices for local vault import.';

comment on column public.gmail_extracted_claim_secrets.secret_value is
  'Plaintext extracted token; app imports into SecureStore and only displays display_hint.';

commit;
