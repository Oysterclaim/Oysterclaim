-- Fix claim_items RLS security: token-scoped updates
-- CRITICAL: Prevent unauthorized updates to claim_items

-- Drop the insecure UPDATE policy
DROP POLICY IF EXISTS "Users can update their own claim items" ON public.claim_items;
-- Create a secure function that validates tracking_token before allowing updates
CREATE OR REPLACE FUNCTION public.update_claim_item_submission(
  p_tracking_token TEXT,
  p_claim_item_id UUID,
  p_user_submitted_at TIMESTAMPTZ DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_filing_request_id UUID;
BEGIN
  -- Validate tracking_token and get filing_request_id
  SELECT fr.id INTO v_filing_request_id
  FROM public.filing_requests fr
  WHERE fr.tracking_token = UPPER(p_tracking_token)
  LIMIT 1;

  IF v_filing_request_id IS NULL THEN
    RAISE EXCEPTION 'Invalid tracking token';
  END IF;

  -- Verify the claim_item belongs to this filing_request
  IF NOT EXISTS (
    SELECT 1 FROM public.claim_items ci
    WHERE ci.id = p_claim_item_id
    AND ci.filing_request_id = v_filing_request_id
  ) THEN
    RAISE EXCEPTION 'Claim item does not belong to this filing request';
  END IF;

  -- Update the claim_item
  UPDATE public.claim_items
  SET 
    user_submitted_at = p_user_submitted_at,
    updated_at = NOW()
  WHERE id = p_claim_item_id
  AND filing_request_id = v_filing_request_id;

  RETURN TRUE;
END;
$$;
-- Create a secure function for inserting claim_items
CREATE OR REPLACE FUNCTION public.insert_claim_item_submission(
  p_tracking_token TEXT,
  p_settlement_id UUID,
  p_user_submitted_at TIMESTAMPTZ DEFAULT NULL,
  p_submit_link_used_at TIMESTAMPTZ DEFAULT NULL,
  p_submit_link_url TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_filing_request_id UUID;
  v_claim_item_id UUID;
BEGIN
  -- Validate tracking_token and get filing_request_id
  SELECT fr.id INTO v_filing_request_id
  FROM public.filing_requests fr
  WHERE fr.tracking_token = UPPER(p_tracking_token)
  LIMIT 1;

  IF v_filing_request_id IS NULL THEN
    RAISE EXCEPTION 'Invalid tracking token';
  END IF;

  -- Verify the settlement is in the filing_request's settlement_ids
  IF NOT EXISTS (
    SELECT 1 FROM public.filing_requests fr
    WHERE fr.id = v_filing_request_id
    AND p_settlement_id = ANY(fr.settlement_ids)
  ) THEN
    RAISE EXCEPTION 'Settlement is not part of this filing request';
  END IF;

  -- Insert or update the claim_item (upsert)
  INSERT INTO public.claim_items (
    filing_request_id,
    settlement_id,
    user_submitted_at,
    submit_link_used_at,
    submit_link_url
  )
  VALUES (
    v_filing_request_id,
    p_settlement_id,
    p_user_submitted_at,
    p_submit_link_used_at,
    p_submit_link_url
  )
  ON CONFLICT (filing_request_id, settlement_id)
  DO UPDATE SET
    user_submitted_at = COALESCE(EXCLUDED.user_submitted_at, claim_items.user_submitted_at),
    submit_link_used_at = COALESCE(EXCLUDED.submit_link_used_at, claim_items.submit_link_used_at),
    submit_link_url = COALESCE(EXCLUDED.submit_link_url, claim_items.submit_link_url),
    updated_at = NOW()
  RETURNING id INTO v_claim_item_id;

  RETURN v_claim_item_id;
END;
$$;
-- Revoke public UPDATE/INSERT on claim_items (keep SELECT for viewing)
REVOKE INSERT, UPDATE ON public.claim_items FROM anon, authenticated;
GRANT SELECT ON public.claim_items TO anon, authenticated;
-- Grant execute on the secure functions
GRANT EXECUTE ON FUNCTION public.update_claim_item_submission TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.insert_claim_item_submission TO anon, authenticated;
-- Comments
COMMENT ON FUNCTION public.update_claim_item_submission IS 'Securely updates claim_item submission status. Requires valid tracking_token.';
COMMENT ON FUNCTION public.insert_claim_item_submission IS 'Securely inserts/updates claim_item. Requires valid tracking_token and validates settlement belongs to filing_request.';
-- =========================
-- CRITICAL: Ensure filing_requests status updates are server-only
-- =========================
-- Revoke public UPDATE on filing_requests (status transitions must go through Edge Functions)
REVOKE UPDATE ON public.filing_requests FROM anon, authenticated;
-- Only service_role can update filing_requests (via Edge Functions)
-- This is already enforced by the existing RLS policy, but explicit REVOKE adds defense-in-depth

COMMENT ON TABLE public.filing_requests IS 'Status updates must go through Edge Functions (mark-claims-filed, etc.). Direct client updates are blocked for security.';
