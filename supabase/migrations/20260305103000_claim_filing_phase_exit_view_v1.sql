-- Phase-exit readiness rollup for objective operating plan.
-- One-row view so weekly review can check T1+/T2+ and gate thresholds in one query.

begin;

create or replace view public.ops_claim_filing_phase_exit_v1 as
with base as (
  select
    user_id,
    gmail_connected,
    evidence_tier
  from public.ops_claim_filing_tracker_v1
),
per_user as (
  select
    user_id,
    bool_or(gmail_connected) as gmail_connected_user
  from base
  group by user_id
),
agg as (
  select
    count(*)::bigint as total_claims_filed,
    count(distinct b.user_id)::bigint as users_with_filed_claims,
    count(*) filter (where b.evidence_tier in (
      'T1_notice_secret',
      'T2_gmail_receipt',
      'T3_gmail_notice_plus_receipt'
    ))::bigint as t1_plus_claims,
    count(*) filter (where b.evidence_tier in (
      'T2_gmail_receipt',
      'T3_gmail_notice_plus_receipt'
    ))::bigint as t2_plus_claims,
    count(*) filter (where b.evidence_tier = 'T3_gmail_notice_plus_receipt')::bigint as t3_claims,
    count(*) filter (where b.gmail_connected)::bigint as claims_from_gmail_connected_users
  from base b
),
agg_users as (
  select
    count(*)::bigint as gmail_connected_users
  from per_user
  where gmail_connected_user
)
select
  a.total_claims_filed,
  a.users_with_filed_claims,
  au.gmail_connected_users,
  a.claims_from_gmail_connected_users,
  a.t1_plus_claims,
  a.t2_plus_claims,
  a.t3_claims,
  coalesce(
    round(a.t1_plus_claims::numeric / nullif(a.total_claims_filed::numeric, 0), 4),
    0
  ) as t1_plus_share,
  coalesce(
    round(a.t2_plus_claims::numeric / nullif(a.total_claims_filed::numeric, 0), 4),
    0
  ) as t2_plus_share,
  coalesce(
    round(a.claims_from_gmail_connected_users::numeric / nullif(a.total_claims_filed::numeric, 0), 4),
    0
  ) as gmail_connected_claim_share,
  coalesce(
    round(au.gmail_connected_users::numeric / nullif(a.users_with_filed_claims::numeric, 0), 4),
    0
  ) as gmail_connected_user_share,
  (
    a.total_claims_filed >= 250
    and a.users_with_filed_claims >= 75
    and coalesce(round(au.gmail_connected_users::numeric / nullif(a.users_with_filed_claims::numeric, 0), 4), 0) >= 0.35
    and coalesce(round(a.t1_plus_claims::numeric / nullif(a.total_claims_filed::numeric, 0), 4), 0) >= 0.50
  ) as phase1_exit_ready,
  (
    a.total_claims_filed >= 500
    and coalesce(round(au.gmail_connected_users::numeric / nullif(a.users_with_filed_claims::numeric, 0), 4), 0) >= 0.50
    and coalesce(round(a.t1_plus_claims::numeric / nullif(a.total_claims_filed::numeric, 0), 4), 0) >= 0.65
    and coalesce(round(a.t2_plus_claims::numeric / nullif(a.total_claims_filed::numeric, 0), 4), 0) >= 0.35
  ) as phase2_exit_ready
from agg a
cross join agg_users au;

comment on view public.ops_claim_filing_phase_exit_v1 is
  'One-row phase-exit readiness rollup (T1+/T2+ share + Gmail/user thresholds) for weekly ops checks.';

commit;
