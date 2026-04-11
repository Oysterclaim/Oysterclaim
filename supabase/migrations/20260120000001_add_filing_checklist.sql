-- Add checklist column to filing_requests for tracking filing progress
ALTER TABLE public.filing_requests 
ADD COLUMN IF NOT EXISTS checklist JSONB DEFAULT '[]'::jsonb;
-- Add admin notes column if not exists
ALTER TABLE public.filing_requests 
ADD COLUMN IF NOT EXISTS admin_notes TEXT;
-- Comment for documentation
COMMENT ON COLUMN public.filing_requests.checklist IS 'JSON array of checklist items: [{id, label, checked, checkedAt}]';
COMMENT ON COLUMN public.filing_requests.admin_notes IS 'Internal admin notes for this filing';
