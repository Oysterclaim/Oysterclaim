alter table public.user_feedback_submissions
  alter column user_id drop not null;

comment on column public.user_feedback_submissions.user_id is
  'Nullable because app feedback can be submitted before Supabase anonymous auth is available.';
