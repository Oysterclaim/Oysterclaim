create table if not exists public.user_account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  email text null,
  source text not null default 'app' check (source in ('app', 'web')),
  external_url text null,
  status text not null default 'requested' check (status in ('requested', 'opened_external_flow', 'completed', 'dismissed')),
  created_at timestamptz not null default now()
);

create index if not exists idx_user_account_deletion_requests_user_id
  on public.user_account_deletion_requests(user_id, created_at desc);

alter table public.user_account_deletion_requests enable row level security;

drop policy if exists "Users read own account deletion requests" on public.user_account_deletion_requests;
create policy "Users read own account deletion requests"
  on public.user_account_deletion_requests
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users write own account deletion requests" on public.user_account_deletion_requests;
create policy "Users write own account deletion requests"
  on public.user_account_deletion_requests
  for insert
  with check (auth.uid() = user_id);

do $$
begin
  if exists (
    select 1
    from pg_proc
    where proname = 'has_role'
      and pg_function_is_visible(oid)
  ) then
    execute '
      create policy "Admin read feedback submissions"
      on public.user_feedback_submissions
      for select
      using (public.has_role(auth.uid(), ''admin''))';
  end if;
exception
  when duplicate_object then
    null;
end $$;

do $$
begin
  if exists (
    select 1
    from pg_proc
    where proname = 'has_role'
      and pg_function_is_visible(oid)
  ) then
    execute '
      create policy "Admin read account deletion requests"
      on public.user_account_deletion_requests
      for select
      using (public.has_role(auth.uid(), ''admin''))';
  end if;
exception
  when duplicate_object then
    null;
end $$;

create or replace view public.ops_user_support_inbox_v1 as
select
  'feedback'::text as item_type,
  f.id,
  f.user_id,
  f.email,
  f.kind as category,
  f.message as body,
  null::text as source,
  null::text as status,
  f.created_at
from public.user_feedback_submissions f
union all
select
  'delete_account_request'::text as item_type,
  d.id,
  d.user_id,
  d.email,
  'delete_account'::text as category,
  null::text as body,
  d.source,
  d.status,
  d.created_at
from public.user_account_deletion_requests d;

comment on table public.user_account_deletion_requests is
  'User-initiated account deletion requests from app or web entry points.';

comment on view public.ops_user_support_inbox_v1 is
  'Private support inbox combining user feedback and account deletion requests for ops review.';
