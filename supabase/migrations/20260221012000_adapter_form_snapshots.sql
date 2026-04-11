create table if not exists public.adapter_form_snapshots (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid null references auth.users(id) on delete set null,
  session_id text not null,
  claim_id text not null,
  adapter_version text not null,
  step_id text null,
  signature text not null,
  snapshot_kind text not null default 'structural',
  url text null,
  host text null,
  path text null,
  title text null,
  summary jsonb not null default '{}'::jsonb,
  payload jsonb not null default '{}'::jsonb
);

create index if not exists idx_adapter_form_snapshots_created_at
  on public.adapter_form_snapshots (created_at desc);

create index if not exists idx_adapter_form_snapshots_claim_version_created_at
  on public.adapter_form_snapshots (claim_id, adapter_version, created_at desc);

create index if not exists idx_adapter_form_snapshots_host_created_at
  on public.adapter_form_snapshots (host, created_at desc);

create index if not exists idx_adapter_form_snapshots_session_created_at
  on public.adapter_form_snapshots (session_id, created_at desc);

create index if not exists idx_adapter_form_snapshots_signature
  on public.adapter_form_snapshots (signature);

alter table public.adapter_form_snapshots enable row level security;

drop policy if exists "adapter_form_snapshots_insert_own" on public.adapter_form_snapshots;
create policy "adapter_form_snapshots_insert_own"
  on public.adapter_form_snapshots
  for insert
  to authenticated
  with check (user_id = auth.uid());
