-- Create a view that maps bilingual schema to simple fields for frontend compatibility
-- This allows the frontend to query using title, description, province while the DB uses title_en, title_fr, etc.

CREATE OR REPLACE VIEW public.settlements_view AS
SELECT 
  id,
  COALESCE(title_en, title_fr, '') as title, -- Use English, fallback to French
  COALESCE(description_en, description_fr) as description,
  CASE 
    WHEN array_length(province_codes, 1) = 1 THEN province_codes[1]
    WHEN array_length(province_codes, 1) > 1 THEN NULL -- Multiple provinces = national
    ELSE NULL
  END as province,
  deadline,
  est_payout as payout_estimate,
  eligibility_criteria,
  source_url,
  source_name,
  status,
  last_verified_at,
  created_at,
  updated_at,
  category,
  proof_required,
  amount_min,
  amount_max
FROM public.settlements;
-- Grant access to the view
GRANT SELECT ON public.settlements_view TO anon, authenticated;
-- Create RLS policy for the view (same as settlements table)
CREATE POLICY "Anyone can view active settlements from view"
ON public.settlements_view FOR SELECT
USING (status IN ('Active', 'Open'));
-- Note: The frontend can now query settlements_view instead of settlements
-- Or we can update the frontend to query settlements directly with proper field mapping;
