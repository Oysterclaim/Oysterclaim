-- Per-settlement form field mapping for auto-file: map external form field names to our internal keys.
-- Our internal keys: first_name, last_name, full_name, email, phone, street, unit, city, province, postal_code.
-- Example: { "FirstName": "first_name", "LastName": "last_name", "Email": "email", "PhoneNumber": "phone", "Address": "street", "City": "city", "Province": "province", "PostalCode": "postal_code" }
-- When null/empty, auto-file uses our default key names as the form field names.

ALTER TABLE public.settlements
  ADD COLUMN IF NOT EXISTS claim_form_field_mapping JSONB DEFAULT NULL;
COMMENT ON COLUMN public.settlements.claim_form_field_mapping IS 'Maps external claim form field names to our internal keys (first_name, last_name, email, phone, street, city, province, postal_code, etc.). When set, auto-file builds the POST body using these names; when null, uses internal key names.';
