-- Claim Items Table
-- Tracks per-settlement submission status within a filing request
-- Enables checklist + progress tracking for Posture A

CREATE TABLE IF NOT EXISTS public.claim_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  filing_request_id UUID NOT NULL REFERENCES public.filing_requests(id) ON DELETE CASCADE,
  settlement_id UUID NOT NULL REFERENCES public.settlements(id) ON DELETE CASCADE,
  
  -- Submission tracking
  user_submitted_at TIMESTAMPTZ, -- When user self-attests submissaion
  submit_link_used_at TIMESTAMPTZ, -- When submit button was clicked (optional tracking)
  submit_link_url TEXT, -- Which URL was used (specific/prefilled/manual)
  
  -- Metadata
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  -- One claim item per filing_request + settlement combination
  UNIQUE(filing_request_id, settlement_id)
);
-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_claim_items_filing_request ON public.claim_items(filing_request_id);
CREATE INDEX IF NOT EXISTS idx_claim_items_settlement ON public.claim_items(settlement_id);
CREATE INDEX IF NOT EXISTS idx_claim_items_submitted ON public.claim_items(filing_request_id, user_submitted_at) 
  WHERE user_submitted_at IS NOT NULL;
-- RLS: Users can view/update their own claim items
ALTER TABLE public.claim_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view claim items for their filing requests"
ON public.claim_items FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.filing_requests fr
    WHERE fr.id = claim_items.filing_request_id
    AND (
      -- Users can view by tracking token (public access)
      fr.tracking_token IS NOT NULL
      OR
      -- Or by email (if authenticated in future)
      fr.user_email = current_setting('request.jwt.claims', true)::json->>'email'
    )
  )
);
CREATE POLICY "Users can insert claim items for their filing requests"
ON public.claim_items FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.filing_requests fr
    WHERE fr.id = claim_items.filing_request_id
    AND fr.tracking_token IS NOT NULL
  )
);
CREATE POLICY "Users can update their own claim items"
ON public.claim_items FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM public.filing_requests fr
    WHERE fr.id = claim_items.filing_request_id
    AND fr.tracking_token IS NOT NULL
  )
);
COMMENT ON TABLE public.claim_items IS 'Tracks per-settlement submission status within a filing request. Enables checklist + progress tracking.';
COMMENT ON COLUMN public.claim_items.user_submitted_at IS 'When user self-attests they submitted this claim (checkbox checked).';
COMMENT ON COLUMN public.claim_items.submit_link_used_at IS 'When user clicked the submit button (optional tracking).';
COMMENT ON COLUMN public.claim_items.submit_link_url IS 'Which URL was used (for analytics/debugging).';
