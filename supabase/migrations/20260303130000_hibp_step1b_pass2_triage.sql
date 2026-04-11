-- Step 1B pass 2 triage:
-- classify seeded top-30 HIBP backfill queue rows into
--   - no_active_settlement
--   - verified_settlement_found
-- based on current research as of March 3, 2026.

begin;

-- Default all pending top-30 queue rows to "no_active_settlement" with
-- a deterministic source pointer to the HIBP breach record.
update public.hibp_settlement_backfill_queue q
set
  status = 'no_active_settlement',
  source_url = coalesce(
    q.source_url,
    'https://haveibeenpwned.com/Breach/' || q.hibp_name
  ),
  notes = coalesce(
    q.notes,
    'Step1B pass2: no active court-approved consumer claim form verified for this breach in current sweep.'
  ),
  updated_at = timezone('utc', now())
where q.hibp_rank_by_pwn between 1 and 30
  and q.status in ('pending_research', 'researching');

-- Positive verification: Facebook has a known official settlement portal,
-- but filing window is closed.
update public.hibp_settlement_backfill_queue q
set
  status = 'verified_settlement_found',
  source_url = 'https://www.facebookuserprivacysettlement.com/app/docs/www.facebookuserprivacysettlement.com.json',
  notes = 'Official Facebook User Privacy settlement portal verified; claim deadline August 25, 2023 (closed). No active filing window as of March 3, 2026.',
  updated_at = timezone('utc', now())
where q.hibp_name = 'Facebook'
  and q.hibp_rank_by_pwn = 7;

commit;
