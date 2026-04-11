-- Refresh quiz brand mix and logo quality for launch markets.
-- Canada: collapse car-heavy rows into one combined auto-parts question and add non-car recognizable brands.

INSERT INTO public.claim_catalog (
  claim_id,
  country_code,
  brand,
  title,
  status,
  deadline_date,
  payout_estimate_cents,
  amount_label,
  proof_required,
  may_require_notice,
  official_info_url,
  official_claim_url,
  administrator,
  quiz_enabled,
  quiz_prompt,
  quiz_subtext,
  quiz_order,
  visibility_mode,
  adapter_test_status,
  logo_url
)
VALUES
  (
    'auto-parts-price-fixing-ca',
    'CA',
    'BMW, Ford, Hyundai, Kia, Mercedes',
    'Automotive Parts Price-Fixing Settlement (Canada)',
    'open',
    '2026-05-12',
    5000,
    'Pro rata payment (varies)',
    FALSE,
    TRUE,
    'https://www.autopartsettlement.ca/faq.aspx',
    'https://www.autopartsettlement.ca/faq.aspx',
    'Verita',
    TRUE,
    'Did you buy or lease one of these brands: BMW, Ford, Hyundai, Kia, or Mercedes?',
    'Single Canada auto-parts check. Claim deadline is May 12, 2026.',
    20,
    'discover_only',
    'untested',
    'https://logo.clearbit.com/bmw.ca'
  ),
  (
    'apple-siri-privacy-ca',
    'CA',
    'Apple',
    'Apple Siri Privacy Settlement (Canada Track)',
    'open',
    NULL,
    2500,
    'Cash payment (varies by approved claims)',
    FALSE,
    TRUE,
    'https://www.siriassistantsettlement.com/',
    'https://www.siriassistantsettlement.com/',
    'Settlement Administrator',
    TRUE,
    'Used an Apple device with Siri enabled in Canada?',
    'Privacy settlement track with claimant attestation.',
    30,
    'discover_only',
    'untested',
    '/brand-logos/apple.svg'
  ),
  (
    'amazon-prime-ca',
    'CA',
    'Amazon Prime',
    'Amazon Prime Subscription Settlement (Canada Track)',
    'open',
    '2026-07-27',
    3000,
    'Up to $51',
    FALSE,
    TRUE,
    'https://subscriptionmembershipsettlement.com/',
    'https://subscriptionmembershipsettlement.com/',
    'Verita',
    TRUE,
    'Ever had Amazon Prime in Canada?',
    'Subscription cancellation/refund settlement window is open.',
    40,
    'discover_only',
    'untested',
    '/brand-logos/amazon.svg'
  ),
  (
    'lastpass-data-breach-ca',
    'CA',
    'LastPass',
    'LastPass Data Breach Settlement (Canada)',
    'open',
    NULL,
    2500,
    'Cash payment (approval dependent)',
    FALSE,
    TRUE,
    'https://www.lastpasssecuritysettlement.com/',
    'https://www.lastpasssecuritysettlement.com/',
    'Settlement Administrator',
    TRUE,
    'Had a LastPass account affected by the 2022 breach?',
    'Canada claim track with monitoring updates.',
    50,
    'discover_only',
    'untested',
    'https://logo.clearbit.com/lastpass.com'
  )
ON CONFLICT (claim_id) DO UPDATE
SET
  country_code = EXCLUDED.country_code,
  brand = EXCLUDED.brand,
  title = EXCLUDED.title,
  status = EXCLUDED.status,
  deadline_date = EXCLUDED.deadline_date,
  payout_estimate_cents = EXCLUDED.payout_estimate_cents,
  amount_label = EXCLUDED.amount_label,
  proof_required = EXCLUDED.proof_required,
  may_require_notice = EXCLUDED.may_require_notice,
  official_info_url = EXCLUDED.official_info_url,
  official_claim_url = EXCLUDED.official_claim_url,
  administrator = EXCLUDED.administrator,
  quiz_enabled = EXCLUDED.quiz_enabled,
  quiz_prompt = EXCLUDED.quiz_prompt,
  quiz_subtext = EXCLUDED.quiz_subtext,
  quiz_order = EXCLUDED.quiz_order,
  visibility_mode = EXCLUDED.visibility_mode,
  adapter_test_status = EXCLUDED.adapter_test_status,
  logo_url = EXCLUDED.logo_url,
  updated_at = timezone('utc', now());
UPDATE public.claim_catalog
SET quiz_enabled = FALSE,
    updated_at = timezone('utc', now())
WHERE claim_id IN (
  'bmw-auto-parts-ca',
  'ford-auto-parts-ca',
  'hyundai-kia-auto-parts-ca',
  'mercedes-auto-parts-ca'
);
UPDATE public.claim_catalog
SET logo_url = '/brand-logos/amazon.svg',
    updated_at = timezone('utc', now())
WHERE claim_id = 'amazon-prime-ftc'
  AND COALESCE(logo_url, '') = '';
UPDATE public.claim_catalog
SET logo_url = 'https://logo.clearbit.com/wellsfargo.com',
    updated_at = timezone('utc', now())
WHERE claim_id = 'wells-fargo-recurring-billing'
  AND COALESCE(logo_url, '') = '';
UPDATE public.claim_catalog
SET logo_url = 'https://logo.clearbit.com/kp.org',
    updated_at = timezone('utc', now())
WHERE claim_id = 'kaiser-privacy'
  AND COALESCE(logo_url, '') = '';
UPDATE public.claim_catalog
SET logo_url = 'https://logo.clearbit.com/robinhood.com',
    updated_at = timezone('utc', now())
WHERE claim_id = 'robinhood-order-flow'
  AND COALESCE(logo_url, '') = '';
UPDATE public.claim_catalog
SET logo_url = '/brand-logos/toyota.svg',
    updated_at = timezone('utc', now())
WHERE claim_id = 'toyota-airbag-control-unit'
  AND COALESCE(logo_url, '') = '';
UPDATE public.claim_catalog
SET logo_url = '/brand-logos/new-york-times.svg',
    updated_at = timezone('utc', now())
WHERE claim_id = 'new-york-times-subscription'
  AND COALESCE(logo_url, '') = '';
UPDATE public.claim_catalog
SET logo_url = 'https://logo.clearbit.com/keurig.ca',
    updated_at = timezone('utc', now())
WHERE claim_id = 'keurig-kcups-ca'
  AND COALESCE(logo_url, '') = '';
