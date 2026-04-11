# Claimly Operator Dashboard SQL Checklist
**Date:** March 5, 2026  
**Purpose:** One-page query set for weekly operating review.

Companion docs:
- `docs/CLAIMLY_REAL_PLAN_OBJECTIVE_2026-03-05.md`
- `docs/CLAIMLY_TODAY_VS_YESTERDAY_2026-03-04.md`

---

## 0) Pre-flight
Ensure migration applied:
- `supabase/migrations/20260305090000_claim_filing_tracker_v1.sql`
- `supabase/migrations/20260305100000_claim_filing_evidence_tier_v1.sql`
- `supabase/migrations/20260305103000_claim_filing_phase_exit_view_v1.sql`

Views expected:
- `public.ops_claim_filing_tracker_v1`
- `public.ops_claim_filing_summary_v1`
- `public.ops_claim_filing_phase_exit_v1`

---

## 1) Top-line snapshot
```sql
select *
from public.ops_claim_filing_summary_v1;
```

Use for:
- `total_claims_filed`
- users with filed claims
- average claims per user
- filed claims split by Gmail connected vs not

---

## 2) Per-user filing distribution
```sql
select
  user_id,
  claims_per_user,
  gmail_connected,
  max(last_submitted_at) as last_submitted_at
from public.ops_claim_filing_tracker_v1
group by user_id, claims_per_user, gmail_connected
order by claims_per_user desc, last_submitted_at desc
limit 200;
```

Use for:
- identifying heavy filers
- checking Gmail connection concentration

---

## 3) Settlement leaderboard
```sql
select
  claim_id,
  settlement_name,
  count(*)::bigint as filed_claims,
  count(distinct user_id)::bigint as unique_users
from public.ops_claim_filing_tracker_v1
group by claim_id, settlement_name
order by filed_claims desc, unique_users desc
limit 100;
```

Use for:
- top filing settlements
- per-settlement user spread

---

## 4) Gmail connected ratio over recent window
```sql
select
  date_trunc('day', last_submitted_at)::date as day,
  count(*)::bigint as filed_claims,
  count(*) filter (where gmail_connected)::bigint as gmail_connected_claims,
  round(
    (
      count(*) filter (where gmail_connected)::numeric
      / nullif(count(*)::numeric, 0)
    ),
    4
  ) as gmail_connected_share
from public.ops_claim_filing_tracker_v1
where last_submitted_at >= now() - interval '30 days'
group by 1
order by 1 desc;
```

Use for:
- trendline toward objective Gmail-connection thresholds

---

## 5) Claims per user percentiles (manual SQL calc pattern)
```sql
with per_user as (
  select user_id, max(claims_per_user) as claims_per_user
  from public.ops_claim_filing_tracker_v1
  group by user_id
)
select
  count(*)::bigint as users,
  round(avg(claims_per_user)::numeric, 2) as avg_claims_per_user,
  percentile_cont(0.50) within group (order by claims_per_user) as p50,
  percentile_cont(0.90) within group (order by claims_per_user) as p90
from per_user;
```

Use for:
- p50/p90 weekly operating review

---

## 6) Evidence tier distribution
```sql
select
  evidence_tier,
  count(*)::bigint as claims,
  round(count(*)::numeric / sum(count(*)) over (), 4) as share
from public.ops_claim_filing_tracker_v1
group by evidence_tier
order by evidence_tier;
```

Use for:
- phase-exit checks tied to `T1+` / `T2+` evidence thresholds

---

## 7) Weekly review checklist mapping
For each weekly review, export:
1. Top-line snapshot (`Section 1`)
2. Per-user distribution (`Section 2`)
3. Settlement leaderboard (`Section 3`)
4. Gmail connected trend (`Section 4`)
5. p50/p90 claims per user (`Section 5`)
6. Evidence tier distribution (`Section 6`)

---

## 8) Phase exit criteria check (one query)
```sql
select
  total_claims_filed,
  users_with_filed_claims,
  gmail_connected_user_share,
  t1_plus_share,
  t2_plus_share,
  phase1_exit_ready,
  phase2_exit_ready
from public.ops_claim_filing_phase_exit_v1;
```

Use for:
- direct pass/fail check against objective phase thresholds in one read

If any query fails, treat tracker readiness as broken and fix before strategy discussions.
