-- HIBP phase-1 manual alias seeding.
-- Goals:
-- 1) add explicit hibp_name alias support for exact breach-name matching.
-- 2) seed first high-confidence brand/domain aliases for HIBP->claim mapping.
-- 3) reduce obvious noisy keyword aliases generated from generic title tokens.

begin;

alter table public.claim_aliases
  drop constraint if exists claim_aliases_alias_type_check;

alter table public.claim_aliases
  add constraint claim_aliases_alias_type_check
  check (alias_type in ('domain', 'keyword', 'brand', 'merchant', 'hibp_name'));

with seed_aliases(claim_id, alias_type, alias_value, quality_score, source) as (
  values
    -- Verified current HIBP names/domains seen in public breach corpus.
    ('robinhood-order-flow', 'hibp_name', 'robinhood', 0.98, 'seed:hibp_phase1_manual_2026_03_03'),
    ('robinhood-order-flow', 'domain', 'robinhood.com', 0.98, 'seed:hibp_phase1_manual_2026_03_03'),
    ('robinhood-order-flow-8bb59ae1', 'hibp_name', 'robinhood', 0.98, 'seed:hibp_phase1_manual_2026_03_03'),
    ('robinhood-order-flow-8bb59ae1', 'domain', 'robinhood.com', 0.98, 'seed:hibp_phase1_manual_2026_03_03'),
    ('doordash-california-driver-restitution-3f4c2c91', 'hibp_name', 'doordash', 0.96, 'seed:hibp_phase1_manual_2026_03_03'),
    ('doordash-california-driver-restitution-3f4c2c91', 'domain', 'doordash.com', 0.96, 'seed:hibp_phase1_manual_2026_03_03'),
    ('doordash-california-driver-restitution', 'hibp_name', 'doordash', 0.96, 'seed:hibp_phase1_manual_2026_03_03'),
    ('doordash-california-driver-restitution', 'domain', 'doordash.com', 0.96, 'seed:hibp_phase1_manual_2026_03_03'),
    ('auto-parts-price-fixing-ca', 'hibp_name', 'advanceautoparts', 0.95, 'seed:hibp_phase1_manual_2026_03_03'),
    ('auto-parts-price-fixing-ca', 'domain', 'advanceautoparts.com', 0.95, 'seed:hibp_phase1_manual_2026_03_03'),
    ('auto-parts-price-fixing-ca', 'hibp_name', 'canadiantire', 0.90, 'seed:hibp_phase1_manual_2026_03_03'),
    ('auto-parts-price-fixing-ca', 'domain', 'canadiantire.ca', 0.90, 'seed:hibp_phase1_manual_2026_03_03'),
    ('visa-mastercard-discover-amex-antitrust-illinois-4b7d2f19', 'hibp_name', 'mastercardpricelessspecials', 0.86, 'seed:hibp_phase1_manual_2026_03_03'),
    ('visa-mastercard-discover-amex-antitrust-illinois-4b7d2f19', 'domain', 'specials.mastercard.de', 0.86, 'seed:hibp_phase1_manual_2026_03_03'),

    -- High-confidence brand/domain aliases for breach-oriented claims (manual-first seed set).
    ('lastpass-data-breach-ca', 'hibp_name', 'lastpass', 0.88, 'seed:hibp_phase1_manual_2026_03_03'),
    ('lastpass-data-breach-ca', 'domain', 'lastpass.com', 0.88, 'seed:hibp_phase1_manual_2026_03_03'),
    ('23andme-data-breach', 'hibp_name', '23andme', 0.88, 'seed:hibp_phase1_manual_2026_03_03'),
    ('23andme-data-breach', 'domain', '23andme.com', 0.88, 'seed:hibp_phase1_manual_2026_03_03'),
    ('kaiser-privacy', 'hibp_name', 'kaiser permanente', 0.82, 'seed:hibp_phase1_manual_2026_03_03'),
    ('kaiser-privacy', 'domain', 'kaiserpermanente.org', 0.82, 'seed:hibp_phase1_manual_2026_03_03'),
    ('kaiser-data-privacy-727ecb28', 'hibp_name', 'kaiser permanente', 0.82, 'seed:hibp_phase1_manual_2026_03_03'),
    ('kaiser-data-privacy-727ecb28', 'domain', 'kaiserpermanente.org', 0.82, 'seed:hibp_phase1_manual_2026_03_03'),
    ('simpson-strong-tie-data-breach-9e2b99c6', 'hibp_name', 'simpson strong tie', 0.85, 'seed:hibp_phase1_manual_2026_03_03'),
    ('simpson-strong-tie-data-breach-9e2b99c6', 'domain', 'simpsonstrongtie.com', 0.85, 'seed:hibp_phase1_manual_2026_03_03'),
    ('first-commonwealth-federal-credit-union-data-breach-c76c3afd', 'hibp_name', 'first commonwealth federal credit union', 0.85, 'seed:hibp_phase1_manual_2026_03_03'),
    ('first-commonwealth-federal-credit-union-data-breach-c76c3afd', 'domain', 'fcfcu.com', 0.85, 'seed:hibp_phase1_manual_2026_03_03'),
    ('word-and-brown-insurance-administrators-data-breach-2b1778ec', 'hibp_name', 'word and brown', 0.85, 'seed:hibp_phase1_manual_2026_03_03'),
    ('word-and-brown-insurance-administrators-data-breach-2b1778ec', 'domain', 'wordandbrown.com', 0.85, 'seed:hibp_phase1_manual_2026_03_03'),
    ('panda-express-data-breach-b0f10a74', 'hibp_name', 'panda express', 0.85, 'seed:hibp_phase1_manual_2026_03_03'),
    ('panda-express-data-breach-b0f10a74', 'domain', 'pandaexpress.com', 0.85, 'seed:hibp_phase1_manual_2026_03_03'),
    ('capital-one-credit-reports', 'hibp_name', 'capital one', 0.84, 'seed:hibp_phase1_manual_2026_03_03'),
    ('capital-one-credit-reports', 'domain', 'capitalone.com', 0.84, 'seed:hibp_phase1_manual_2026_03_03'),
    ('capital-one-credit-reports-06b2bf95', 'hibp_name', 'capital one', 0.84, 'seed:hibp_phase1_manual_2026_03_03'),
    ('capital-one-credit-reports-06b2bf95', 'domain', 'capitalone.com', 0.84, 'seed:hibp_phase1_manual_2026_03_03')
)
insert into public.claim_aliases (claim_id, alias_type, alias_value, quality_score, source, is_active)
select
  s.claim_id,
  s.alias_type,
  lower(trim(s.alias_value)),
  s.quality_score,
  s.source,
  true
from seed_aliases s
join public.claim_catalog c
  on c.claim_id = s.claim_id
on conflict (claim_id, alias_type, alias_value) do update
set
  quality_score = greatest(public.claim_aliases.quality_score, excluded.quality_score),
  source = excluded.source,
  is_active = true,
  updated_at = timezone('utc', now());

-- Reduce obvious over-broad keyword terms for HIBP string matching.
-- These can create cross-brand false positives when paired with substring matching.
update public.claim_aliases
set
  is_active = false,
  source = 'seed:hibp_phase1_disable_noisy_keywords',
  updated_at = timezone('utc', now())
where alias_type = 'keyword'
  and source = 'seed:title_keyword_day5'
  and lower(alias_value) in (
    'track',
    'control',
    'order',
    'parts',
    'group',
    'strong',
    'word',
    'distribution'
  );

commit;
