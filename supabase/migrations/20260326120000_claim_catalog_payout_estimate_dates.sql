-- Optional inclusive window for when class payouts typically land (My Claims prompt gate).
alter table public.claim_catalog
  add column if not exists payout_estimate_start_date date,
  add column if not exists payout_estimate_end_date date;

comment on column public.claim_catalog.payout_estimate_start_date is 'First calendar day users are typically paid (inclusive).';
comment on column public.claim_catalog.payout_estimate_end_date is 'Last calendar day in typical payout window (inclusive).';
