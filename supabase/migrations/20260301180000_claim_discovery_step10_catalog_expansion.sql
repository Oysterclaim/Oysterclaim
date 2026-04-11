-- Step 10: Day 5 aggressive discovery (catalog expansion + alias enrichment).

begin;

alter table public.claim_catalog
  add column if not exists visibility_mode text not null default 'discover_only',
  add column if not exists adapter_test_status text not null default 'untested',
  add column if not exists mode_default text not null default 'track',
  add column if not exists proof_type text not null default 'none',
  add column if not exists claim_category text not null default 'other',
  add column if not exists discovery_priority smallint not null default 50;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'claim_catalog_visibility_mode_check'
  ) then
    alter table public.claim_catalog
      add constraint claim_catalog_visibility_mode_check
      check (visibility_mode in ('fileable', 'beta_fileable', 'discover_only'));
  end if;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'claim_catalog_adapter_test_status_check'
  ) then
    alter table public.claim_catalog
      add constraint claim_catalog_adapter_test_status_check
      check (adapter_test_status in ('untested', 'passed', 'failed'));
  end if;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'claim_catalog_mode_default_check'
  ) then
    alter table public.claim_catalog
      add constraint claim_catalog_mode_default_check
      check (mode_default in ('auto', 'guided', 'track'));
  end if;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'claim_catalog_proof_type_check'
  ) then
    alter table public.claim_catalog
      add constraint claim_catalog_proof_type_check
      check (proof_type in ('none', 'receipt', 'notice', 'id', 'other'));
  end if;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'claim_catalog_claim_category_check'
  ) then
    alter table public.claim_catalog
      add constraint claim_catalog_claim_category_check
      check (
        claim_category in (
          'antitrust',
          'data_breach',
          'privacy',
          'telemarketing',
          'pricing',
          'financial',
          'automotive',
          'education',
          'housing',
          'food_labeling',
          'subscription',
          'other'
        )
      );
  end if;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'claim_catalog_discovery_priority_check'
  ) then
    alter table public.claim_catalog
      add constraint claim_catalog_discovery_priority_check
      check (discovery_priority between 1 and 100);
  end if;
end;
$$;

create index if not exists idx_claim_catalog_category_priority
  on public.claim_catalog (claim_category, status, discovery_priority, deadline_date);

-- Promote adapter-backed claims that exist locally but were missing from claim_catalog.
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
values
  (
    'google-play-store-antitrust-0303b989',
    'US',
    'Google Play',
    'Google Play Store Antitrust Litigation',
    'open',
    null,
    'Varies (mostly automatic)',
    false,
    false,
    'https://googleplaystateagantitrustlitigation.com/',
    'https://googleplaystateagantitrustlitigation.com/',
    null,
    true,
    'discover_only',
    'untested',
    'track',
    'none',
    'antitrust',
    40
  ),
  (
    'wells-fargo-cares-act-forbearance-california-9d86eb69',
    'US',
    'Wells Fargo',
    'Wells Fargo CARES Act Forbearance (California)',
    'open',
    null,
    'Automatic/Varies',
    false,
    false,
    'https://www.caresactlitigation.com/',
    'https://www.caresactlitigation.com/',
    null,
    false,
    'discover_only',
    'untested',
    'track',
    'none',
    'financial',
    52
  ),
  (
    'simpson-strong-tie-data-breach-9e2b99c6',
    'US',
    'Simpson Strong-Tie',
    'Simpson Strong-Tie Data Breach Settlement',
    'open',
    null,
    'Varies',
    true,
    true,
    'https://simpsonstrongtiedatasettlement.com/form/claim',
    'https://simpsonstrongtiedatasettlement.com/form/claim',
    null,
    false,
    'discover_only',
    'untested',
    'guided',
    'receipt',
    'data_breach',
    48
  ),
  (
    'the-lampo-group-unwanted-texts-81affb2f',
    'US',
    'The Lampo Group',
    'The Lampo Group Unwanted Texts (TCPA)',
    'open',
    null,
    'Varies',
    false,
    true,
    'https://lampotcpasettlement.com/form/claim',
    'https://lampotcpasettlement.com/form/claim',
    null,
    false,
    'discover_only',
    'untested',
    'guided',
    'none',
    'telemarketing',
    50
  ),
  (
    'first-commonwealth-federal-credit-union-data-breach-c76c3afd',
    'US',
    'First Commonwealth FCU',
    'First Commonwealth Federal Credit Union Data Breach',
    'open',
    null,
    'Varies',
    false,
    true,
    'https://fcfcusettlement.com/',
    'https://forms.ksacms.com/efiling/fr/eform/fcfcusettlement_claimform/new',
    null,
    false,
    'discover_only',
    'untested',
    'guided',
    'none',
    'data_breach',
    54
  ),
  (
    'word-and-brown-insurance-administrators-data-breach-2b1778ec',
    'US',
    'Word & Brown',
    'Word & Brown Insurance Administrators Data Breach',
    'open',
    null,
    'Varies',
    true,
    true,
    'https://www.wbiasettlement.com/',
    'https://www.wbiasettlement.com/Login',
    null,
    false,
    'discover_only',
    'untested',
    'guided',
    'receipt',
    'data_breach',
    53
  ),
  (
    'university-of-southern-california-covid-tuition-ef9b1c49',
    'US',
    'USC',
    'University of Southern California COVID Tuition Settlement',
    'open',
    null,
    'Automatic/Varies',
    false,
    false,
    'https://uscremotelearninglawsuit.com/',
    'https://uscremotelearninglawsuit.com/',
    null,
    false,
    'discover_only',
    'untested',
    'track',
    'none',
    'education',
    57
  ),
  (
    'zoa-energy-preservatives-8960d047',
    'US',
    'ZOA Energy',
    'ZOA Energy Preservatives Settlement',
    'open',
    null,
    'Varies',
    true,
    false,
    'https://zoasettlement.com/',
    'https://forms.ksacms.com/efiling/fr/singlepage/gershzon_v_zoa/new?form-version=1',
    null,
    false,
    'discover_only',
    'untested',
    'guided',
    'receipt',
    'food_labeling',
    51
  ),
  (
    'branford-manor-2318a026',
    'US',
    'Branford Manor',
    'Branford Manor Settlement',
    'closed',
    '2024-12-31',
    'Closed',
    false,
    false,
    'https://www.branfordmanorsettlement.com/',
    'https://www.branfordmanorsettlement.com/',
    null,
    false,
    'discover_only',
    'untested',
    'track',
    'none',
    'housing',
    95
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
  official_info_url = excluded.official_info_url,
  official_claim_url = excluded.official_claim_url,
  visibility_mode = excluded.visibility_mode,
  adapter_test_status = excluded.adapter_test_status,
  mode_default = excluded.mode_default,
  proof_type = excluded.proof_type,
  claim_category = excluded.claim_category,
  discovery_priority = excluded.discovery_priority,
  updated_at = timezone('utc', now());

-- Normalize categories and priorities across known adapter-backed claim IDs.
update public.claim_catalog c
set
  claim_category = case
    when c.claim_id in (
      'amazon-prime-d31838ae',
      'new-york-times-subscriptions-e3eb8652'
    ) then 'subscription'
    when c.claim_id in (
      'visa-mastercard-discover-amex-antitrust-illinois-4b7d2f19',
      'google-play-store-antitrust-0303b989',
      'robinhood-order-flow-8bb59ae1'
    ) then 'antitrust'
    when c.claim_id in (
      'hyundai-kia-vehicle-theft-settlement-5cf8d3a7',
      'toyota-camry-hvac-california-e32435ae',
      'toyota-airbag-control-units-1f372897',
      'ford-powershift-transmissions-e5c5052b'
    ) then 'automotive'
    when c.claim_id in (
      'wells-fargo-free-trial-billing-fc314139',
      'wells-fargo-cares-act-forbearance-california-9d86eb69',
      'capital-one-credit-reports-06b2bf95'
    ) then 'financial'
    when c.claim_id in (
      'kaiser-data-privacy-727ecb28',
      'la-times-cipa-tracker-3b13aa5c',
      'justplay-bipa-biometric-illinois-33e8f9a1'
    ) then 'privacy'
    when c.claim_id in (
      'panda-express-data-breach-b0f10a74',
      'simpson-strong-tie-data-breach-9e2b99c6',
      'first-commonwealth-federal-credit-union-data-breach-c76c3afd',
      'word-and-brown-insurance-administrators-data-breach-2b1778ec'
    ) then 'data_breach'
    when c.claim_id in (
      'the-lampo-group-unwanted-texts-81affb2f',
      'siriusxm-tcpa-telemarketing-6ed7b7b9',
      'toyota-of-north-miami-unwanted-texts-996804c4'
    ) then 'telemarketing'
    when c.claim_id in (
      'michael-kors-outlet-pricing-1178b6ae',
      'dollar-general-shelf-pricing-b8b0306b'
    ) then 'pricing'
    when c.claim_id in (
      'balance-of-nature-supplements-7df3b2e6',
      'zoa-energy-preservatives-8960d047'
    ) then 'food_labeling'
    when c.claim_id in (
      'university-of-southern-california-covid-tuition-ef9b1c49'
    ) then 'education'
    when c.claim_id in (
      'branford-manor-2318a026'
    ) then 'housing'
    else c.claim_category
  end,
  discovery_priority = case
    when c.status = 'closed' then 95
    when c.claim_id in (
      'amazon-prime-d31838ae',
      'wells-fargo-free-trial-billing-fc314139',
      'hyundai-kia-vehicle-theft-settlement-5cf8d3a7'
    ) then 20
    when c.claim_id in (
      'kaiser-data-privacy-727ecb28',
      'robinhood-order-flow-8bb59ae1',
      'new-york-times-subscriptions-e3eb8652'
    ) then 30
    else greatest(35, least(90, coalesce(c.discovery_priority, 50)))
  end
where c.claim_id in (
  'amazon-prime-d31838ae',
  'google-play-store-antitrust-0303b989',
  'toyota-camry-hvac-california-e32435ae',
  'toyota-of-north-miami-unwanted-texts-996804c4',
  'branford-manor-2318a026',
  'ford-powershift-transmissions-e5c5052b',
  'toyota-airbag-control-units-1f372897',
  'wells-fargo-free-trial-billing-fc314139',
  'wells-fargo-cares-act-forbearance-california-9d86eb69',
  'robinhood-order-flow-8bb59ae1',
  'kaiser-permanente-out-of-network-claims-cdfa1229',
  'kaiser-data-privacy-727ecb28',
  'new-york-times-subscriptions-e3eb8652',
  'capital-one-credit-reports-06b2bf95',
  'simpson-strong-tie-data-breach-9e2b99c6',
  'the-lampo-group-unwanted-texts-81affb2f',
  'first-commonwealth-federal-credit-union-data-breach-c76c3afd',
  'word-and-brown-insurance-administrators-data-breach-2b1778ec',
  'university-of-southern-california-covid-tuition-ef9b1c49',
  'zoa-energy-preservatives-8960d047',
  'hyundai-kia-vehicle-theft-settlement-5cf8d3a7',
  'balance-of-nature-supplements-7df3b2e6',
  'doordash-california-driver-restitution-3f4c2c91',
  'siriusxm-tcpa-telemarketing-6ed7b7b9',
  'michael-kors-outlet-pricing-1178b6ae',
  'panda-express-data-breach-b0f10a74',
  'dollar-general-shelf-pricing-b8b0306b',
  'la-times-cipa-tracker-3b13aa5c',
  'justplay-bipa-biometric-illinois-33e8f9a1',
  'tinder-age-discrimination-california-9ad65f2b',
  'visa-mastercard-discover-amex-antitrust-illinois-4b7d2f19'
);

-- Seed/refresh domain aliases for newly added or updated claim URLs.
insert into public.claim_aliases (claim_id, alias_type, alias_value, quality_score, source)
select
  c.claim_id,
  'domain',
  trim(trailing '/' from regexp_replace(regexp_replace(lower(c.official_claim_url), '^https?://', ''), '/.*$', '')),
  0.96,
  'seed:official_claim_url_day5'
from public.claim_catalog c
where coalesce(trim(c.official_claim_url), '') <> ''
on conflict (claim_id, alias_type, alias_value) do update
set
  quality_score = greatest(public.claim_aliases.quality_score, excluded.quality_score),
  source = excluded.source,
  is_active = true,
  updated_at = timezone('utc', now());

-- Seed merchant aliases from brands for receipt matching.
insert into public.claim_aliases (claim_id, alias_type, alias_value, quality_score, source)
select
  c.claim_id,
  'merchant',
  lower(trim(regexp_replace(c.brand, '\s*/\s*', ' ', 'g'))),
  0.74,
  'seed:brand_merchant_day5'
from public.claim_catalog c
where coalesce(trim(c.brand), '') <> ''
on conflict (claim_id, alias_type, alias_value) do update
set
  quality_score = greatest(public.claim_aliases.quality_score, excluded.quality_score),
  source = excluded.source,
  is_active = true,
  updated_at = timezone('utc', now());

-- Enrich merchant and keyword aliases with high-value custom synonyms.
with seed_aliases(claim_id, alias_type, alias_value, quality_score, source) as (
  values
    ('amazon-prime-d31838ae', 'merchant', 'amazon prime', 0.82, 'seed:manual_day5'),
    ('google-play-store-antitrust-0303b989', 'merchant', 'google play', 0.84, 'seed:manual_day5'),
    ('google-play-store-antitrust-0303b989', 'keyword', 'state ag antitrust', 0.70, 'seed:manual_day5'),
    ('wells-fargo-free-trial-billing-fc314139', 'keyword', 'free trial recurring billing', 0.74, 'seed:manual_day5'),
    ('wells-fargo-cares-act-forbearance-california-9d86eb69', 'keyword', 'cares act forbearance', 0.75, 'seed:manual_day5'),
    ('simpson-strong-tie-data-breach-9e2b99c6', 'merchant', 'simpson strong tie', 0.84, 'seed:manual_day5'),
    ('the-lampo-group-unwanted-texts-81affb2f', 'merchant', 'the lampo group', 0.82, 'seed:manual_day5'),
    ('the-lampo-group-unwanted-texts-81affb2f', 'keyword', 'unwanted texts', 0.73, 'seed:manual_day5'),
    ('first-commonwealth-federal-credit-union-data-breach-c76c3afd', 'merchant', 'first commonwealth federal credit union', 0.84, 'seed:manual_day5'),
    ('word-and-brown-insurance-administrators-data-breach-2b1778ec', 'merchant', 'word and brown', 0.84, 'seed:manual_day5'),
    ('university-of-southern-california-covid-tuition-ef9b1c49', 'merchant', 'usc', 0.80, 'seed:manual_day5'),
    ('university-of-southern-california-covid-tuition-ef9b1c49', 'keyword', 'remote learning lawsuit', 0.74, 'seed:manual_day5'),
    ('zoa-energy-preservatives-8960d047', 'merchant', 'zoa energy', 0.84, 'seed:manual_day5'),
    ('zoa-energy-preservatives-8960d047', 'keyword', 'preservatives settlement', 0.72, 'seed:manual_day5'),
    ('dollar-general-shelf-pricing-b8b0306b', 'merchant', 'dollar general', 0.86, 'seed:manual_day5'),
    ('michael-kors-outlet-pricing-1178b6ae', 'merchant', 'michael kors outlet', 0.86, 'seed:manual_day5'),
    ('panda-express-data-breach-b0f10a74', 'merchant', 'panda express', 0.86, 'seed:manual_day5'),
    ('la-times-cipa-tracker-3b13aa5c', 'merchant', 'los angeles times', 0.84, 'seed:manual_day5'),
    ('la-times-cipa-tracker-3b13aa5c', 'keyword', 'latimes cipa', 0.76, 'seed:manual_day5'),
    ('visa-mastercard-discover-amex-antitrust-illinois-4b7d2f19', 'merchant', 'mastercard', 0.82, 'seed:manual_day5'),
    ('visa-mastercard-discover-amex-antitrust-illinois-4b7d2f19', 'merchant', 'visa', 0.82, 'seed:manual_day5'),
    ('visa-mastercard-discover-amex-antitrust-illinois-4b7d2f19', 'merchant', 'american express', 0.82, 'seed:manual_day5')
)
insert into public.claim_aliases (claim_id, alias_type, alias_value, quality_score, source)
select
  s.claim_id,
  s.alias_type,
  s.alias_value,
  s.quality_score,
  s.source
from seed_aliases s
join public.claim_catalog c
  on c.claim_id = s.claim_id
on conflict (claim_id, alias_type, alias_value) do update
set
  quality_score = greatest(public.claim_aliases.quality_score, excluded.quality_score),
  source = excluded.source,
  is_active = true,
  updated_at = timezone('utc', now());

-- Seed focused title-derived keywords while excluding noisy legal boilerplate terms.
with stopwords(word) as (
  values
    ('settlement'),
    ('class'),
    ('action'),
    ('litigation'),
    ('claims'),
    ('claim'),
    ('payment'),
    ('payments'),
    ('data'),
    ('breach'),
    ('lawsuit'),
    ('online'),
    ('form')
),
tokenized as (
  select
    c.claim_id,
    lower(regexp_replace(token, '[^a-z0-9]+', '', 'g')) as token
  from public.claim_catalog c
  cross join lateral unnest(regexp_split_to_array(lower(c.title), '\s+')) as token
  where c.status in ('open', 'closing')
),
filtered as (
  select
    t.claim_id,
    t.token,
    length(t.token) as token_length
  from tokenized t
  left join stopwords s
    on s.word = t.token
  where t.token ~ '[a-z]'
    and length(t.token) between 5 and 24
    and s.word is null
),
ranked as (
  select
    f.claim_id,
    f.token,
    row_number() over (
      partition by f.claim_id
      order by f.token_length desc, f.token
    ) as rn
  from (
    select distinct claim_id, token, token_length
    from filtered
  ) f
)
insert into public.claim_aliases (claim_id, alias_type, alias_value, quality_score, source)
select
  r.claim_id,
  'keyword',
  r.token,
  0.46,
  'seed:title_keyword_day5'
from ranked r
where r.rn <= 6
on conflict (claim_id, alias_type, alias_value) do update
set
  quality_score = greatest(public.claim_aliases.quality_score, excluded.quality_score),
  source = excluded.source,
  is_active = true,
  updated_at = timezone('utc', now());

comment on column public.claim_catalog.claim_category is
  'Discovery grouping for long-tail market coverage and retrieval tuning.';
comment on column public.claim_catalog.discovery_priority is
  'Lower = higher priority in discovery ranking for market coverage.';

commit;
