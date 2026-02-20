-- Run this in Supabase SQL Editor to create the table for storing Gmail refresh tokens.
-- RLS: users can only insert/update/select their own row.

create table if not exists public.gmail_tokens (
  user_id uuid primary key references auth.users(id) on delete cascade,
  refresh_token text not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.gmail_tokens enable row level security;

create policy "Users can manage own gmail token"
  on public.gmail_tokens
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Optional: trigger to update updated_at
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists gmail_tokens_updated_at on public.gmail_tokens;
create trigger gmail_tokens_updated_at
  before update on public.gmail_tokens
  for each row execute function public.set_updated_at();
