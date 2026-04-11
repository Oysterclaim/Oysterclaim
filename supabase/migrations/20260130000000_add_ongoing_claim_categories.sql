-- Add ongoing claim categories table
-- These are NOT settlements - they are money paths that may pay out later

CREATE TABLE IF NOT EXISTS public.ongoing_claim_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_key TEXT NOT NULL UNIQUE, -- 'tcpa', 'subscription_billing', 'privacy_tracking', etc.
  display_name TEXT NOT NULL, -- "Unwanted marketing calls or texts"
  description TEXT,
  estimated_value_min NUMERIC DEFAULT 0,
  estimated_value_max NUMERIC DEFAULT 0,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'paused', 'closed')),
  requires_notice BOOLEAN DEFAULT false, -- True if user must have received notice
  auto_file_enabled BOOLEAN DEFAULT false, -- Can we auto-file these?
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
-- Insert the 6 ongoing claim categories
INSERT INTO public.ongoing_claim_categories (
  category_key,
  display_name,
  description,
  estimated_value_min,
  estimated_value_max,
  requires_notice,
  auto_file_enabled
) VALUES
  (
    'tcpa',
    'Unwanted marketing calls or texts',
    'TCPA violations for unsolicited marketing calls or texts',
    50,
    500,
    false,
    true
  ),
  (
    'subscription_billing',
    'Subscription or billing issues',
    'Hidden fees, hard-to-cancel subscriptions, auto-renewals',
    25,
    150,
    false,
    true
  ),
  (
    'privacy_tracking',
    'Online privacy or tracking issues',
    'Website/app tracking without clear consent, pixel tracking',
    10,
    50,
    false,
    true
  ),
  (
    'data_breach',
    'Past data breach involvement',
    'Data breaches where user received notice',
    25,
    500,
    true,
    false -- DO NOT auto-file - requires confirmation
  ),
  (
    'retail_pricing',
    'Retail pricing or labeling issues',
    'False advertising, pricing discrepancies, mislabeled products',
    5,
    50,
    false,
    true
  ),
  (
    'financial_practices',
    'Financial or insurance account issues',
    'Unfair practices, hidden fees, improper charges',
    25,
    300,
    false,
    true
  );
-- Create user_ongoing_claims table to track which users have activated which categories
CREATE TABLE IF NOT EXISTS public.user_ongoing_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_email TEXT NOT NULL,
  user_phone TEXT,
  user_name TEXT,
  category_key TEXT NOT NULL REFERENCES public.ongoing_claim_categories(category_key),
  status TEXT DEFAULT 'pending_partner' CHECK (status IN ('pending_partner', 'submitted', 'approved', 'paid', 'rejected')),
  consent_given BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_email, category_key) -- One claim per category per user
);
-- Add index for faster lookups
CREATE INDEX IF NOT EXISTS idx_user_ongoing_claims_email ON public.user_ongoing_claims(user_email);
CREATE INDEX IF NOT EXISTS idx_user_ongoing_claims_category ON public.user_ongoing_claims(category_key);
CREATE INDEX IF NOT EXISTS idx_user_ongoing_claims_status ON public.user_ongoing_claims(status);
-- Add comment
COMMENT ON TABLE public.ongoing_claim_categories IS 'Claim categories that are NOT settlements - ongoing money paths that may pay out later';
COMMENT ON TABLE public.user_ongoing_claims IS 'Tracks which users have activated ongoing claim categories';
