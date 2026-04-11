begin;

update public.hibp_settlement_backfill_queue
set
  status = 'no_active_settlement',
  notes = 'Pass 1 research outcome on 2026-03-14: prior Step1B sweep found no active court-approved consumer claim form. Keep as historical breach evidence only unless new settlement/admin source appears.',
  updated_at = timezone('utc', now())
where lower(trim(hibp_name)) in ('apollo', 'canva', 'deezer', 'wattpad')
  and coalesce(lower(trim(hibp_domain)), '') in ('apollo.io', 'canva.com', 'deezer.com', 'wattpad.com');

update public.hibp_settlement_backfill_queue
set
  status = 'researching',
  notes = 'Pass 1 research outcome on 2026-03-14: keep in active research. Needs direct settlement-path verification or entity-expansion work from HIBP debug queue.',
  updated_at = timezone('utc', now())
where lower(trim(hibp_name)) in (
  'questionpro',
  'trello',
  'zacks2024',
  'instagram',
  'underarmour',
  'eye4fraud',
  'wired',
  'twitter',
  'twitter200m'
);

commit;
