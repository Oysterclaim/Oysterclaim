create table if not exists public.user_feedback_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  email text null,
  kind text not null check (kind in ('feedback', 'bug', 'idea')),
  message text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_user_feedback_submissions_user_id
  on public.user_feedback_submissions(user_id, created_at desc);

alter table public.user_feedback_submissions enable row level security;

drop policy if exists "Users read own feedback submissions" on public.user_feedback_submissions;
create policy "Users read own feedback submissions"
  on public.user_feedback_submissions
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users write own feedback submissions" on public.user_feedback_submissions;
create policy "Users write own feedback submissions"
  on public.user_feedback_submissions
  for insert
  with check (auth.uid() = user_id);
