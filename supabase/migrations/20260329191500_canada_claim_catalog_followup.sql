-- Follow-up Canada catalog cleanup after initial refresh migration.

begin;

update public.claim_catalog
set
  title = 'Keurig Recyclable K-Cup Pods Settlement',
  updated_at = timezone('utc', now())
where claim_id = 'keurig-kcups-ca';

update public.claim_catalog
set
  title = 'Automotive Parts Price-Fixing Settlement',
  updated_at = timezone('utc', now())
where claim_id = 'auto-parts-price-fixing-ca';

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

commit;
