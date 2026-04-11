-- Enable auto-file for every settlement: use info_url (claim form page) as the submit URL.
-- We POST user data to this URL for each settlement when the user has consented.
UPDATE public.settlements
SET claim_submit_url = TRIM(info_url),
    claim_form_method = 'post'
WHERE info_url IS NOT NULL AND TRIM(info_url) <> '';
