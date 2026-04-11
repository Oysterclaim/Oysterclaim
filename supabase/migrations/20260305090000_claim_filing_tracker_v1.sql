-- Claim filing tracker views for closed beta operations.
-- Targets:
-- - Total claims filed across all users
-- - Claims per user
-- - Gmail connected yes/no
-- - Settlement name per claim

begin;

create or replace view public.ops_claim_filing_tracker_v1 as
with base as (
  select
    u.user_id,
    u.claim_id,
    coalesce(nullif(c.title, ''), u.claim_id) as settlement_name,
    u.status,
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
  b.last_submitted_at
from base b
join per_user p
  on p.user_id = b.user_id;

comment on view public.ops_claim_filing_tracker_v1 is
  'Per-claim filing tracker with settlement label, per-user filing count, and Gmail connected state.';

create or replace view public.ops_claim_filing_summary_v1 as
select
  count(*)::bigint as total_claims_filed,
  count(distinct user_id)::bigint as users_with_filed_claims,
  coalesce(
    round(
      count(*)::numeric / nullif(count(distinct user_id)::numeric, 0),
      2
    ),
    0
  )::numeric(10,2) as avg_claims_per_user,
  count(*) filter (where gmail_connected)::bigint as claims_from_gmail_connected_users,
  count(*) filter (where not gmail_connected)::bigint as claims_from_non_gmail_users
from public.ops_claim_filing_tracker_v1;

comment on view public.ops_claim_filing_summary_v1 is
  'Top-line filing KPI rollup for the closed beta dashboard.';

commit;
