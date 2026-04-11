-- Refresh Canada catalog with live current claims verified March 29, 2026.
-- Keep new rows discover-only / track-first until adapters are explicitly tested.

begin;

-- Deactivate older Canada placeholder tracks so the app prefers verified current claims.
update public.claim_catalog
set
  status = 'closed',
  quiz_enabled = false,
  quiz_subtext = 'Disabled pending verification of a Canada-specific claim flow.',
  updated_at = timezone('utc', now())
where claim_id in (
  'apple-siri-privacy-ca',
  'lastpass-data-breach-ca'
);

-- Normalize current Canada consumer-facing rows to track-first until web/adapters are tested.
update public.claim_catalog
set
  visibility_mode = 'discover_only',
  adapter_test_status = 'untested',
  mode_default = 'track',
  proof_type = coalesce(proof_type, 'none'),
  claim_category = coalesce(claim_category, case
    when claim_id = 'keurig-kcups-ca' then 'food_labeling'
    when claim_id = 'auto-parts-price-fixing-ca' then 'automotive'
    else claim_category
  end),
  updated_at = timezone('utc', now())
where claim_id in ('keurig-kcups-ca', 'auto-parts-price-fixing-ca', 'amazon-prime-ca');

update public.claim_catalog
set
  status = 'open',
  title = 'Amazon Prime Subscription Settlement',
  amount_label = 'Up to $51',
  official_info_url = 'https://subscriptionmembershipsettlement.com/',
  official_claim_url = 'https://subscriptionmembershipsettlement.com/',
  quiz_enabled = true,
  visibility_mode = 'discover_only',
  adapter_test_status = 'untested',
  mode_default = 'track',
  proof_type = coalesce(proof_type, 'none'),
  claim_category = 'subscription',
  quiz_prompt = 'Ever had Amazon Prime in Canada?',
  quiz_subtext = 'Up to $51. Canada visibility enabled pending claim-flow verification.',
  updated_at = timezone('utc', now())
where claim_id = 'amazon-prime-ca';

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
  discovery_priority,
  quiz_prompt,
  quiz_subtext
)
values
  (
    'avalanche-beacons-ca',
    'CA',
    'PIEPS / Black Diamond',
    'Avalanche Beacons Class Action (Canada)',
    'open',
    '2026-05-04',
    'Up to $300 cash or $50 store credit',
    true,
    false,
    'https://avalanchebeaconssettlement.ca/',
    'https://www.veritaconnect.com/avalanchebeaconssettlement',
    'Verita Global',
    true,
    'discover_only',
    'untested',
    'track',
    'receipt',
    'other',
    16,
    'Bought a PIEPS avalanche beacon in Canada?',
    'Claims are open through May 4, 2026 for qualifying PIEPS beacon purchases.'
  ),
  (
    'caf-systemic-racism-ca',
    'CA',
    'Canadian Armed Forces',
    'CAF Systemic Racism Class Action',
    'open',
    '2026-10-15',
    '$5,000 to $35,000',
    false,
    false,
    'https://www.canada.ca/en/department-national-defence/maple-leaf/defence/2026/01/caf-systemic-racism-class-action-claims-period-open-ongoing.html',
    'https://www.classaction.deloitte.ca/en-CA/caf-racism-class-action/',
    'Deloitte',
    true,
    'discover_only',
    'untested',
    'track',
    'none',
    'other',
    42,
    'Experienced racial discrimination or racial harassment in the CAF?',
    'Claims are open through October 15, 2026 for eligible current and former CAF members.'
  ),
  (
    'caf-delayed-pension-ca',
    'CA',
    'Canadian Armed Forces',
    'CAF Delayed Pension Class Action',
    'open',
    '2026-03-30',
    'Varies by approved claim',
    false,
    false,
    'https://www.canada.ca/en/department-national-defence/services/benefits-military/pay-pension-benefits/benefits/canadian-armed-forces-delayed-pension-class-action.html',
    'https://forms-formulaires.alpha.canada.ca/en/id/cmg5drj6600cnx70164fgqg4a',
    'Government of Canada',
    false,
    'discover_only',
    'untested',
    'track',
    'none',
    'other',
    90,
    'Reserve Force pension delayed after release?',
    'Claims close March 30, 2026 for certain CAF members with delayed pension payments.'
  ),
  (
    'federal-indian-hospitals-ca',
    'CA',
    'Federal Indian Hospitals',
    'Federal Indian Hospitals Settlement',
    'open',
    '2028-07-27',
    '$10,000 to $200,000',
    false,
    false,
    'https://ihsettlement.ca/',
    'https://ihsettlement.ca/claims/',
    null,
    true,
    'discover_only',
    'untested',
    'track',
    'none',
    'other',
    65,
    'Were you admitted to a listed Federal Indian Hospital and harmed there?',
    'Claims are open through July 27, 2028. This is a sensitive claim flow and should stay track-first.'
  ),
  (
    'nova-scotia-deaf-schools-ca',
    'CA',
    'Nova Scotia Deaf Schools',
    'Nova Scotia Deaf Schools Class Action Settlement',
    'open',
    '2026-09-21',
    'Compensation varies by approved claim',
    false,
    false,
    'https://www.nsdeafschoolsclassaction.com/',
    'https://www.nsdeafschoolsclassaction.com/',
    null,
    true,
    'discover_only',
    'untested',
    'track',
    'none',
    'education',
    66,
    'Attended the Halifax or Amherst deaf schools in Nova Scotia?',
    'The claims period opened on March 20, 2026 and closes on September 21, 2026.'
  ),
  (
    'dr-nadon-ca',
    'CA',
    'University of Ottawa Health Services',
    'Dr. Nadon Class Action Settlement',
    'open',
    '2026-07-13',
    'Compensation varies by harm category',
    false,
    true,
    'https://nadonsettlement.ca/',
    'https://nadonsettlement.ca/',
    'Verita',
    true,
    'discover_only',
    'untested',
    'track',
    'none',
    'other',
    64,
    'Seen or treated by Dr. Vincent Nadon at UOHS?',
    'Claims are open through July 13, 2026 at 5:00 PM EST.'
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
  administrator = excluded.administrator,
  quiz_enabled = excluded.quiz_enabled,
  visibility_mode = excluded.visibility_mode,
  adapter_test_status = excluded.adapter_test_status,
  mode_default = excluded.mode_default,
  proof_type = excluded.proof_type,
  claim_category = excluded.claim_category,
  discovery_priority = excluded.discovery_priority,
  quiz_prompt = excluded.quiz_prompt,
  quiz_subtext = excluded.quiz_subtext,
  updated_at = timezone('utc', now());

commit;
