-- Refresh official notice (info) vs claim-form URLs; add open settlements missing from catalog.
-- Sources: court-authorized settlement sites (Mar 2026).

begin;

-- ---------------------------------------------------------------------------
-- Upsert: Amazon Prime (Verita form + subscription membership notice site)
-- ---------------------------------------------------------------------------
insert into public.claim_catalog (
  claim_id,
  country_code,
  brand,
  title,
  status,
  deadline_date,
  amount_label,
  proof_required,
  may_require_notice,
  official_info_url,
  official_claim_url,
  administrator,
  quiz_enabled,
  visibility_mode,
  adapter_test_status,
  mode_default,
  proof_type,
  claim_category,
  discovery_priority
)
values (
  'amazon-prime-d31838ae',
  'US',
  'Amazon',
  'Amazon Prime Subscription Membership Settlement',
  'open',
  '2026-07-27',
  'Up to $51',
  false,
  false,
  'https://subscriptionmembershipsettlement.com/',
  'https://veritaconnect.com/subscriptionmembershipsettlement',
  'Verita Class Action Services',
  true,
  'beta_fileable',
  'untested',
  'guided',
  'none',
  'subscription',
  20
)
on conflict (claim_id) do update
set
  brand = excluded.brand,
  title = excluded.title,
  status = excluded.status,
  deadline_date = excluded.deadline_date,
  amount_label = excluded.amount_label,
  proof_required = excluded.proof_required,
  may_require_notice = excluded.may_require_notice,
  official_info_url = excluded.official_info_url,
  official_claim_url = excluded.official_claim_url,
  administrator = excluded.administrator,
  quiz_enabled = excluded.quiz_enabled,
  visibility_mode = excluded.visibility_mode,
  mode_default = excluded.mode_default,
  proof_type = excluded.proof_type,
  claim_category = excluded.claim_category,
  discovery_priority = excluded.discovery_priority,
  updated_at = timezone('utc', now());

-- ---------------------------------------------------------------------------
-- Upsert: Hyundai / Kia airbag control unit (adapter-backed; JND portal)
-- ---------------------------------------------------------------------------
insert into public.claim_catalog (
  claim_id,
  country_code,
  brand,
  title,
  status,
  deadline_date,
  amount_label,
  proof_required,
  may_require_notice,
  official_info_url,
  official_claim_url,
  administrator,
  quiz_enabled,
  visibility_mode,
  adapter_test_status,
  mode_default,
  proof_type,
  claim_category,
  discovery_priority
)
values (
  'hyundai-kia-airbag-control-unit',
  'US',
  'Hyundai / Kia',
  'Hyundai / Kia Airbag Control Unit Settlement',
  'open',
  '2027-04-08',
  'Up to $350 (varies)',
  true,
  false,
  'https://www.acusettlement.com/hyundaikia',
  'https://www.acusettlement.com/hyundaikia',
  'JND Legal Administration',
  true,
  'beta_fileable',
  'untested',
  'guided',
  'receipt',
  'automotive',
  22
)
on conflict (claim_id) do update
set
  brand = excluded.brand,
  title = excluded.title,
  status = excluded.status,
  deadline_date = excluded.deadline_date,
  amount_label = excluded.amount_label,
  proof_required = excluded.proof_required,
  may_require_notice = excluded.may_require_notice,
  official_info_url = excluded.official_info_url,
  official_claim_url = excluded.official_claim_url,
  administrator = excluded.administrator,
  quiz_enabled = excluded.quiz_enabled,
  visibility_mode = excluded.visibility_mode,
  mode_default = excluded.mode_default,
  proof_type = excluded.proof_type,
  claim_category = excluded.claim_category,
  discovery_priority = excluded.discovery_priority,
  updated_at = timezone('utc', now());

-- ---------------------------------------------------------------------------
-- New: Joint Juice multi-state + NY (separate programs; same admin)
-- Deadlines per official site: claim deadline May 18, 2026.
-- ---------------------------------------------------------------------------
insert into public.claim_catalog (
  claim_id,
  country_code,
  brand,
  title,
  status,
  deadline_date,
  amount_label,
  proof_required,
  may_require_notice,
  eligible_regions,
  official_info_url,
  official_claim_url,
  administrator,
  quiz_enabled,
  visibility_mode,
  adapter_test_status,
  mode_default,
  proof_type,
  claim_category,
  discovery_priority
)
values
  (
    'joint-juice-multi-state-settlement',
    'US',
    'Joint Juice',
    'Joint Juice Multi-State Deceptive Marketing Settlement',
    'open',
    '2026-05-18',
    'About $10–$25 per unit (estimated)',
    false,
    false,
    array['CA', 'CT', 'FL', 'IL', 'MD', 'MA', 'MI', 'PA']::text[],
    'https://www.jointjuicesettlement.com/multi-state',
    'https://www.jointjuicesettlement.com/multi-state/claim',
    'JND Legal Administration',
    true,
    'beta_fileable',
    'untested',
    'guided',
    'none',
    'food_labeling',
    28
  ),
  (
    'joint-juice-new-york-settlement',
    'US',
    'Joint Juice',
    'Joint Juice New York Deceptive Marketing Settlement',
    'open',
    '2026-05-18',
    'About $50 per unit (estimated)',
    false,
    false,
    array['NY']::text[],
    'https://www.jointjuicesettlement.com/ny',
    'https://www.jointjuicesettlement.com/ny/claim',
    'JND Legal Administration',
    true,
    'beta_fileable',
    'untested',
    'guided',
    'none',
    'food_labeling',
    29
  ),
  (
    'revitalash-revitabrow-eye-serum-settlement',
    'US',
    'RevitaLash',
    'RevitaLash / RevitaBrow Eye Serum Marketing Settlement',
    'open',
    '2026-04-20',
    '$20 cash or $110 product voucher (varies)',
    false,
    false,
    null,
    'https://www.eyeserumsettlement.com/',
    'https://www.eyeserumsettlement.com/claim',
    'Settlement Administrator',
    true,
    'beta_fileable',
    'untested',
    'guided',
    'receipt',
    'other',
    26
  ),
  (
    'belkin-power-bank-california-settlement',
    'US',
    'Belkin',
    'Belkin Power Bank Marketing Settlement (California)',
    'open',
    '2026-03-30',
    '$2 cash or $5 voucher (varies)',
    false,
    true,
    array['CA']::text[],
    'https://mileyclassactionsettlement.com/',
    'https://mileyclassactionsettlement.com/electronic-claim-form',
    'Apex Class Action',
    true,
    'beta_fileable',
    'untested',
    'guided',
    'notice',
    'other',
    18
  )
on conflict (claim_id) do update
set
  country_code = excluded.country_code,
  brand = excluded.brand,
  title = excluded.title,
  status = excluded.status,
  deadline_date = excluded.deadline_date,
  amount_label = excluded.amount_label,
  proof_required = excluded.proof_required,
  may_require_notice = excluded.may_require_notice,
  eligible_regions = excluded.eligible_regions,
  official_info_url = excluded.official_info_url,
  official_claim_url = excluded.official_claim_url,
  administrator = excluded.administrator,
  quiz_enabled = excluded.quiz_enabled,
  visibility_mode = excluded.visibility_mode,
  mode_default = excluded.mode_default,
  proof_type = excluded.proof_type,
  claim_category = excluded.claim_category,
  discovery_priority = excluded.discovery_priority,
  updated_at = timezone('utc', now());

-- ---------------------------------------------------------------------------
-- Existing rows: separate long-form notice site from e-filing host where we can
-- ---------------------------------------------------------------------------
update public.claim_catalog
set
  official_info_url = 'https://www.nortondataincidentsettlement.com/',
  may_require_notice = true,
  updated_at = timezone('utc', now())
where claim_id = 'norton-healthcare-data-breach-class-action-settlement-63c876b4';

update public.claim_catalog
set
  official_info_url = 'https://pmcsettlement.com/',
  may_require_notice = true,
  updated_at = timezone('utc', now())
where claim_id = 'pharmerica-data-breach-class-action-settlement-6d9e0b25';

update public.claim_catalog
set
  official_info_url = 'https://www.illustrationsettlement.com/',
  eligible_regions = array['CA']::text[],
  updated_at = timezone('utc', now())
where claim_id = 'pacific-life-misleading-illustrations-class-action-settl-c909181f';

-- ---------------------------------------------------------------------------
-- Discovery aliases (merchants + domains)
-- ---------------------------------------------------------------------------
insert into public.claim_aliases (claim_id, alias_type, alias_value, quality_score, source)
values
  ('joint-juice-multi-state-settlement', 'merchant', 'joint juice', 0.86, 'seed:forms_notices_mar2026'),
  ('joint-juice-new-york-settlement', 'merchant', 'joint juice', 0.86, 'seed:forms_notices_mar2026'),
  ('revitalash-revitabrow-eye-serum-settlement', 'merchant', 'revitalash', 0.84, 'seed:forms_notices_mar2026'),
  ('revitalash-revitabrow-eye-serum-settlement', 'merchant', 'revitabrow', 0.82, 'seed:forms_notices_mar2026'),
  ('revitalash-revitabrow-eye-serum-settlement', 'merchant', 'athena cosmetics', 0.80, 'seed:forms_notices_mar2026'),
  ('belkin-power-bank-california-settlement', 'merchant', 'belkin', 0.88, 'seed:forms_notices_mar2026'),
  ('hyundai-kia-airbag-control-unit', 'merchant', 'hyundai', 0.82, 'seed:forms_notices_mar2026'),
  ('hyundai-kia-airbag-control-unit', 'merchant', 'kia', 0.82, 'seed:forms_notices_mar2026')
on conflict (claim_id, alias_type, alias_value) do update
set
  quality_score = greatest(public.claim_aliases.quality_score, excluded.quality_score),
  source = excluded.source,
  is_active = true,
  updated_at = timezone('utc', now());

insert into public.claim_aliases (claim_id, alias_type, alias_value, quality_score, source)
select
  c.claim_id,
  'domain',
  trim(
    trailing '/'
    from regexp_replace(regexp_replace(lower(c.official_claim_url), '^https?://', ''), '/.*$', '')
  ),
  0.96,
  'seed:forms_notices_mar2026_domain'
from public.claim_catalog c
where
  c.claim_id in (
    'joint-juice-multi-state-settlement',
    'joint-juice-new-york-settlement',
    'revitalash-revitabrow-eye-serum-settlement',
    'belkin-power-bank-california-settlement',
    'amazon-prime-d31838ae',
    'hyundai-kia-airbag-control-unit'
  )
  and coalesce(trim(c.official_claim_url), '') <> ''
on conflict (claim_id, alias_type, alias_value) do update
set
  quality_score = greatest(public.claim_aliases.quality_score, excluded.quality_score),
  source = excluded.source,
  is_active = true,
  updated_at = timezone('utc', now());

-- Only attach domains when the claim row exists in this environment (avoids FK errors).
insert into public.claim_aliases (claim_id, alias_type, alias_value, quality_score, source)
select v.claim_id, 'domain', v.domain, 0.94, 'seed:forms_notices_mar2026'
from (
  values
    ('pharmerica-data-breach-class-action-settlement-6d9e0b25', 'pmcsettlement.com'),
    ('norton-healthcare-data-breach-class-action-settlement-63c876b4', 'nortondataincidentsettlement.com'),
    ('pacific-life-misleading-illustrations-class-action-settl-c909181f', 'illustrationsettlement.com')
) as v(claim_id, domain)
join public.claim_catalog c on c.claim_id = v.claim_id
on conflict (claim_id, alias_type, alias_value) do update
set
  quality_score = greatest(public.claim_aliases.quality_score, excluded.quality_score),
  source = excluded.source,
  is_active = true,
  updated_at = timezone('utc', now());

commit;
