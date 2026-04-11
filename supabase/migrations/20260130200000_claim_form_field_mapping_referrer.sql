-- Ultimate claim form field mapping: ensure referrer is set for US settlements so we can send Claimly as source when we POST.
-- Schema: claim_form_field_mapping = { "field_map": { "ExternalName": "internal_key", ... }, "referrer": { "field": "referral_source", "value": "Claimly" } }
-- See docs/CLAIM_FORM_FIELD_MAPPING.md.

-- Add referrer to existing mappings (merge); set referrer-only for rows that have no mapping yet.
UPDATE public.settlements
SET claim_form_field_mapping = CASE
  WHEN claim_form_field_mapping IS NULL THEN
    '{"referrer": {"field": "referral_source", "value": "Claimly"}}'::jsonb
  WHEN claim_form_field_mapping ? 'referrer' THEN
    claim_form_field_mapping
  ELSE
    jsonb_set(
      claim_form_field_mapping,
      '{referrer}',
      '{"field": "referral_source", "value": "Claimly"}'::jsonb
    )
END
WHERE country_code = 'US'
  AND (info_url IS NOT NULL OR claim_submit_url IS NOT NULL);
COMMENT ON COLUMN public.settlements.claim_form_field_mapping IS 'JSONB: optional field_map (external form field name -> internal key) and optional referrer (field, value) for attribution. See docs/CLAIM_FORM_FIELD_MAPPING.md.';
