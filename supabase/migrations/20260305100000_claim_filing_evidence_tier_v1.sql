-- Add evidence-tier tagging for filed claims and expose it in filing tracker view.
-- This makes phase criteria like T1+/T2+ measurable from day one.

begin;

alter table public.user_claim_submissions
  add column if not exists evidence_tier text not null default 'T0_attested';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_claim_submissions_evidence_tier_check'
  ) then
    alter table public.user_claim_submissions
      add constraint user_claim_submissions_evidence_tier_check
      check (evidence_tier in ('T0_attested', 'T1_notice_secret', 'T2_gmail_receipt', 'T3_gmail_notice_plus_receipt'));
  end if;
end;
$$;

create index if not exists idx_user_claim_submissions_evidence_tier
  on public.user_claim_submissions (evidence_tier);

create or replace view public.ops_claim_filing_tracker_v1 as
with base as (
  select
    u.user_id,
    u.claim_id,
    coalesce(nullif(c.title, ''), u.claim_id) as settlement_name,
    u.status,
    u.evidence_tier,
    exists (
      select 1
      from public.gmail_tokens g
      where g.user_id = u.user_id
    ) as gmail_connected,
    u.first_submitted_at,
    u.last_submitted_at
  from public.user_claim_submissions u
  left join public.claim_catalog c
    on c.claim_id = u.claim_id
),
per_user as (
  select
    user_id,
    count(*)::bigint as claims_per_user
  from base
  group by user_id
)
select
  b.user_id,
  b.claim_id,
  b.settlement_name,
  b.status,
  b.gmail_connected,
  p.claims_per_user,
  count(*) over ()::bigint as total_claims_filed,
  b.first_submitted_at,
  b.last_submitted_at,
  b.evidence_tier
from base b
join per_user p
  on p.user_id = b.user_id;

comment on column public.user_claim_submissions.evidence_tier is
  'Evidence quality tier for this filed claim: T0/T1/T2/T3.';

commit;
