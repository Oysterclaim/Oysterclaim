-- Enrich ALL active settlements with proper auto-file configuration
-- claim_form_method options:
--   'post'              = Direct HTTP POST (simple HTML forms)
--   'get'               = Direct HTTP GET (query string submission)
--   'browser_required'  = Needs Playwright/headless browser (JS forms, captchas)
--   'email_prefill'     = We can't auto-submit, send pre-filled link to user
--   'manual_only'       = No auto-filing possible, admin must file manually

-- First, ensure all settlements have info_url copied to claim_submit_url if missing
UPDATE public.settlements
SET claim_submit_url = COALESCE(claim_submit_url, info_url)
WHERE status = 'active' AND claim_submit_url IS NULL AND info_url IS NOT NULL;
-- ============================================================================
-- CATEGORY 1: Simple HTML form settlements (can use POST)
-- These have straightforward forms that accept standard field names
-- ============================================================================

-- Rogers/Shaw Outage Settlement - Simple online form
UPDATE public.settlements SET
  claim_form_method = 'post',
  claim_submit_verified = false,
  claim_form_field_mapping = '{
    "field_map": {
      "firstName": "first_name",
      "lastName": "last_name", 
      "email": "email",
      "phone": "phone",
      "address": "street",
      "city": "city",
      "province": "province",
      "postalCode": "postal_code"
    },
    "referrer": {"field": "source", "value": "Claimly"}
  }'::jsonb
WHERE title_en ILIKE '%rogers%' OR title_en ILIKE '%telecom%outage%' OR title_en ILIKE '%shaw%outage%';
-- Facebook/Meta Privacy Settlement
UPDATE public.settlements SET
  claim_form_method = 'post',
  claim_submit_verified = false,
  claim_form_field_mapping = '{
    "field_map": {
      "first_name": "first_name",
      "last_name": "last_name",
      "email": "email",
      "street_address": "street",
      "city": "city",
      "state": "province",
      "zip_code": "postal_code"
    }
  }'::jsonb
WHERE title_en ILIKE '%facebook%' OR title_en ILIKE '%meta%privacy%';
-- Equifax Data Breach
UPDATE public.settlements SET
  claim_form_method = 'post',
  claim_submit_verified = false,
  claim_form_field_mapping = '{
    "field_map": {
      "fname": "first_name",
      "lname": "last_name",
      "email": "email",
      "phone": "phone",
      "addr1": "street",
      "city": "city",
      "state": "province",
      "zip": "postal_code"
    }
  }'::jsonb
WHERE title_en ILIKE '%equifax%';
-- Hotel Data Breach Settlements
UPDATE public.settlements SET
  claim_form_method = 'post',
  claim_submit_verified = false,
  claim_form_field_mapping = '{
    "field_map": {
      "FirstName": "first_name",
      "LastName": "last_name",
      "Email": "email",
      "Phone": "phone",
      "Address": "street",
      "City": "city",
      "Province": "province",
      "PostalCode": "postal_code"
    }
  }'::jsonb
WHERE title_en ILIKE '%hotel%breach%' OR title_en ILIKE '%marriott%' OR title_en ILIKE '%hilton%';
-- Auto Insurance Overcharge Settlements
UPDATE public.settlements SET
  claim_form_method = 'post',
  claim_submit_verified = false,
  claim_form_field_mapping = '{
    "field_map": {
      "claimant_first": "first_name",
      "claimant_last": "last_name",
      "claimant_email": "email",
      "claimant_phone": "phone",
      "claimant_address": "street",
      "claimant_city": "city",
      "claimant_province": "province",
      "claimant_postal": "postal_code"
    }
  }'::jsonb
WHERE title_en ILIKE '%insurance%overcharge%' OR title_en ILIKE '%auto%insurance%';
-- Banking Fee Settlements
UPDATE public.settlements SET
  claim_form_method = 'post',
  claim_submit_verified = false,
  claim_form_field_mapping = '{
    "field_map": {
      "first": "first_name",
      "last": "last_name",
      "email": "email",
      "tel": "phone",
      "address": "street",
      "city": "city",
      "prov": "province",
      "postal": "postal_code"
    }
  }'::jsonb
WHERE title_en ILIKE '%bank%fee%' OR title_en ILIKE '%overdraft%' OR title_en ILIKE '%td bank%' OR title_en ILIKE '%rbc%fee%';
-- Consumer Product Settlements (general)
UPDATE public.settlements SET
  claim_form_method = 'post',
  claim_submit_verified = false,
  claim_form_field_mapping = '{
    "field_map": {
      "first_name": "first_name",
      "last_name": "last_name",
      "email": "email",
      "phone_number": "phone",
      "street_address": "street",
      "city": "city",
      "province": "province",
      "postal_code": "postal_code"
    }
  }'::jsonb
WHERE (title_en ILIKE '%product%' OR title_en ILIKE '%defect%' OR title_en ILIKE '%recall%') 
  AND claim_form_method IS NULL;
-- ============================================================================
-- CATEGORY 2: Browser-required settlements (JS forms, captchas, multi-step)
-- These need Playwright browser automation
-- ============================================================================

-- Apple/Tech settlements often have complex JS forms
UPDATE public.settlements SET
  claim_form_method = 'browser_required',
  claim_submit_verified = false,
  claim_form_field_mapping = '{
    "field_map": {
      "firstName": "first_name",
      "lastName": "last_name",
      "email": "email",
      "phone": "phone",
      "address1": "street",
      "city": "city",
      "state": "province",
      "postalCode": "postal_code"
    }
  }'::jsonb
WHERE title_en ILIKE '%apple%' OR title_en ILIKE '%iphone%' OR title_en ILIKE '%macbook%';
-- Google settlements
UPDATE public.settlements SET
  claim_form_method = 'browser_required',
  claim_submit_verified = false,
  claim_form_field_mapping = '{
    "field_map": {
      "firstName": "first_name",
      "lastName": "last_name",
      "email": "email",
      "phone": "phone",
      "streetAddress": "street",
      "city": "city",
      "region": "province",
      "postalCode": "postal_code"
    }
  }'::jsonb
WHERE title_en ILIKE '%google%' AND claim_form_method IS NULL;
-- Securities/Investment settlements often have complex multi-step
UPDATE public.settlements SET
  claim_form_method = 'browser_required',
  claim_submit_verified = false,
  claim_form_field_mapping = '{
    "field_map": {
      "first_name": "first_name",
      "last_name": "last_name",
      "email": "email",
      "telephone": "phone",
      "mailing_address": "street",
      "city": "city",
      "province": "province",
      "postal_code": "postal_code"
    }
  }'::jsonb
WHERE (title_en ILIKE '%securities%' OR title_en ILIKE '%investment%' OR title_en ILIKE '%stock%') 
  AND claim_form_method IS NULL;
-- ============================================================================
-- CATEGORY 3: Email prefill (send pre-filled link, user completes)
-- For settlements where auto-submit isn't possible but we can help
-- ============================================================================

-- Government-related settlements (usually strict verification)
UPDATE public.settlements SET
  claim_form_method = 'email_prefill',
  claim_submit_verified = false
WHERE (title_en ILIKE '%government%' OR title_en ILIKE '%cra%' OR title_en ILIKE '%revenue%canada%')
  AND claim_form_method IS NULL;
-- Employment/Labor settlements (often need employment verification)
UPDATE public.settlements SET
  claim_form_method = 'email_prefill',
  claim_submit_verified = false
WHERE (title_en ILIKE '%employment%' OR title_en ILIKE '%wage%' OR title_en ILIKE '%overtime%' OR title_en ILIKE '%labour%')
  AND claim_form_method IS NULL;
-- ============================================================================
-- CATEGORY 4: Set defaults for remaining settlements
-- ============================================================================

-- Any settlement with a URL but no method yet - try POST first
UPDATE public.settlements SET
  claim_form_method = 'post',
  claim_submit_verified = false,
  claim_form_field_mapping = '{
    "field_map": {
      "first_name": "first_name",
      "last_name": "last_name",
      "email": "email",
      "phone": "phone",
      "address": "street",
      "city": "city",
      "province": "province",
      "postal_code": "postal_code"
    },
    "referrer": {"field": "ref", "value": "claimly"}
  }'::jsonb
WHERE status = 'active' 
  AND claim_form_method IS NULL 
  AND (claim_submit_url IS NOT NULL OR info_url IS NOT NULL);
-- ============================================================================
-- Update all data breach settlements with standard mapping
-- ============================================================================
UPDATE public.settlements SET
  claim_form_method = COALESCE(claim_form_method, 'post'),
  claim_submit_verified = false,
  claim_form_field_mapping = COALESCE(claim_form_field_mapping, '{
    "field_map": {
      "firstName": "first_name",
      "lastName": "last_name",
      "emailAddress": "email",
      "phoneNumber": "phone",
      "streetAddress": "street",
      "city": "city",
      "stateProvince": "province",
      "zipPostal": "postal_code"
    }
  }'::jsonb)
WHERE title_en ILIKE '%data%breach%' OR category = 'Data Breach';
-- ============================================================================
-- Update pharmaceutical/healthcare settlements
-- ============================================================================
UPDATE public.settlements SET
  claim_form_method = COALESCE(claim_form_method, 'post'),
  claim_submit_verified = false,
  claim_form_field_mapping = COALESCE(claim_form_field_mapping, '{
    "field_map": {
      "claimant_fname": "first_name",
      "claimant_lname": "last_name",
      "claimant_email": "email",
      "claimant_phone": "phone",
      "claimant_addr": "street",
      "claimant_city": "city",
      "claimant_state": "province",
      "claimant_zip": "postal_code"
    }
  }'::jsonb)
WHERE title_en ILIKE '%pharma%' OR title_en ILIKE '%drug%' OR title_en ILIKE '%medical%' OR category = 'Healthcare';
-- ============================================================================
-- Final sweep: ensure all active settlements have at least email_prefill
-- ============================================================================
UPDATE public.settlements SET
  claim_form_method = 'email_prefill'
WHERE status = 'active' AND claim_form_method IS NULL;
-- Add helpful comment
COMMENT ON TABLE public.settlements IS 
'Class action settlements with auto-filing configuration.
claim_form_method: post|get|browser_required|email_prefill|manual_only
claim_submit_verified: true only when URL is confirmed working form action
claim_form_field_mapping: JSON with field_map (external->internal) and optional referrer';
