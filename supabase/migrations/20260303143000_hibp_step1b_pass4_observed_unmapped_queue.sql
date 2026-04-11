-- Step 1B pass 4:
-- Add user-observed unmapped HIBP breaches (outside the top-30 seed cohort)
-- into the backfill queue so they are explicitly tracked for legal/research.

begin;

with observed_rows (
  hibp_name,
  hibp_domain,
  hibp_pwn_count,
  hibp_rank_by_pwn,
  status,
  candidate_claim_id,
  source_url,
  notes
) as (
  values
    (
      'DataTrollStealerLogs',
      null::text,
      109532219::bigint,
      1001::integer,
      'no_active_settlement',
      null::text,
      'https://haveibeenpwned.com/Breach/DataTrollStealerLogs',
      'Step1B pass4: observed in live debug scan (March 3, 2026). No active court-approved consumer filing path verified.'
    ),
    (
      'StealerLogsJan2025',
      null::text,
      71039833::bigint,
      1002::integer,
      'no_active_settlement',
      null::text,
      'https://haveibeenpwned.com/Breach/StealerLogsJan2025',
      'Step1B pass4: observed in live debug scan (March 3, 2026). No active court-approved consumer filing path verified.'
    ),
    (
      'TelegramStealerLogs',
      null::text,
      26105473::bigint,
      1003::integer,
      'no_active_settlement',
      null::text,
      'https://haveibeenpwned.com/Breach/TelegramStealerLogs',
      'Step1B pass4: observed in live debug scan (March 3, 2026). No active court-approved consumer filing path verified.'
    )
)
insert into public.hibp_settlement_backfill_queue (
  hibp_name,
  hibp_domain,
  hibp_pwn_count,
  hibp_rank_by_pwn,
  status,
  candidate_claim_id,
  source_url,
  notes
)
select
  o.hibp_name,
  o.hibp_domain,
  o.hibp_pwn_count,
  o.hibp_rank_by_pwn,
  o.status,
  o.candidate_claim_id,
  o.source_url,
  o.notes
from observed_rows o
on conflict (hibp_name, hibp_domain) do update
set
  hibp_pwn_count = greatest(public.hibp_settlement_backfill_queue.hibp_pwn_count, excluded.hibp_pwn_count),
  hibp_rank_by_pwn = case
    when public.hibp_settlement_backfill_queue.hibp_rank_by_pwn between 1 and 30
      then public.hibp_settlement_backfill_queue.hibp_rank_by_pwn
    else least(public.hibp_settlement_backfill_queue.hibp_rank_by_pwn, excluded.hibp_rank_by_pwn)
  end,
  status = case
    when public.hibp_settlement_backfill_queue.status in ('seeded_aliases', 'seeded_forms')
      then public.hibp_settlement_backfill_queue.status
    else excluded.status
  end,
  source_url = coalesce(public.hibp_settlement_backfill_queue.source_url, excluded.source_url),
  notes = coalesce(public.hibp_settlement_backfill_queue.notes, excluded.notes),
  updated_at = timezone('utc', now());

commit;
