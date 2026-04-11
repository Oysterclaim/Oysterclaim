-- Claimly: Real Claims catalog (database-backed quiz/results) + per-claim user inputs.
-- Designed to be re-runnable and additive.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
-- 1) Claim catalog (what users see)
CREATE TABLE IF NOT EXISTS public.claim_catalog (
  claim_id TEXT PRIMARY KEY,
  country_code TEXT NOT NULL,
  brand TEXT NOT NULL,
  title TEXT NOT NULL,
  logo_url TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  deadline_date DATE NULL,
  amount_min_cents INT NULL,
  amount_max_cents INT NULL,
  payout_estimate_cents INT NULL,
  amount_label TEXT NOT NULL,
  proof_required BOOLEAN NOT NULL DEFAULT FALSE,
  may_require_notice BOOLEAN NOT NULL DEFAULT FALSE,
  eligible_regions TEXT[] NULL,
  official_info_url TEXT NOT NULL,
  official_claim_url TEXT NULL,
  administrator TEXT NULL,
  last_verified_at TIMESTAMPTZ NULL,
  verified_by TEXT NULL,
  quiz_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  quiz_prompt TEXT NULL,
  quiz_subtext TEXT NULL,
  quiz_order INT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);
ALTER TABLE public.claim_catalog
  DROP CONSTRAINT IF EXISTS claim_catalog_country_code_check;
ALTER TABLE public.claim_catalog
  ADD CONSTRAINT claim_catalog_country_code_check
  CHECK (country_code IN ('US', 'CA'));
ALTER TABLE public.claim_catalog
  DROP CONSTRAINT IF EXISTS claim_catalog_status_check;
ALTER TABLE public.claim_catalog
  ADD CONSTRAINT claim_catalog_status_check
  CHECK (status IN ('open', 'closing', 'closed'));
ALTER TABLE public.claim_catalog
  DROP CONSTRAINT IF EXISTS claim_catalog_amount_range_check;
ALTER TABLE public.claim_catalog
  ADD CONSTRAINT claim_catalog_amount_range_check
  CHECK (
    (amount_min_cents IS NULL OR amount_min_cents >= 0)
    AND (amount_max_cents IS NULL OR amount_max_cents >= 0)
    AND (payout_estimate_cents IS NULL OR payout_estimate_cents >= 0)
    AND (amount_min_cents IS NULL OR amount_max_cents IS NULL OR amount_max_cents >= amount_min_cents)
  );
CREATE INDEX IF NOT EXISTS idx_claim_catalog_country_status ON public.claim_catalog(country_code, status);
CREATE INDEX IF NOT EXISTS idx_claim_catalog_quiz_sort ON public.claim_catalog(country_code, quiz_enabled, status, quiz_order);
CREATE INDEX IF NOT EXISTS idx_claim_catalog_deadline_date ON public.claim_catalog(deadline_date);
DROP TRIGGER IF EXISTS trg_claim_catalog_updated_at ON public.claim_catalog;
CREATE TRIGGER trg_claim_catalog_updated_at
BEFORE UPDATE ON public.claim_catalog
FOR EACH ROW
EXECUTE FUNCTION public.claimly_set_updated_at();
-- 2) Per-claim user inputs (notice id / pin / etc.)
ALTER TABLE public.claim_items
  ADD COLUMN IF NOT EXISTS user_inputs JSONB NOT NULL DEFAULT '{}'::jsonb;
-- 3) RLS (dev bootstrap; tighten before production)
ALTER TABLE public.claim_catalog ENABLE ROW LEVEL SECURITY;
-- Allow anyone to SELECT quiz-enabled open/closing claims.
DROP POLICY IF EXISTS "public read active claim_catalog" ON public.claim_catalog;
CREATE POLICY "public read active claim_catalog"
  ON public.claim_catalog
  FOR SELECT
  USING (
    quiz_enabled = true
    AND status IN ('open', 'closing')
    AND (deadline_date IS NULL OR deadline_date >= current_date)
  );
-- Dev bootstrap: allow inserts/updates from the app while admin auth is not wired yet.
DROP POLICY IF EXISTS "dev claim_catalog write" ON public.claim_catalog;
CREATE POLICY "dev claim_catalog write"
  ON public.claim_catalog
  FOR ALL
  USING (true)
  WITH CHECK (true);
-- 4) Seed candidates (hidden until verified)
-- These are initial leads only. Keep quiz_enabled=false until:
-- - submit adapter is verified in-app, and
-- - trusted sender domains are configured for Gmail monitoring.
INSERT INTO public.claim_catalog (
  claim_id,
  country_code,
  brand,
  title,
  status,
  deadline_date,
  amount_min_cents,
  amount_max_cents,
  payout_estimate_cents,
  amount_label,
  proof_required,
  official_info_url,
  official_claim_url,
  administrator,
  quiz_enabled,
  quiz_prompt,
  quiz_subtext,
  quiz_order
)
VALUES
  (
    'amazon-prime-ftc',
    'US',
    'Amazon Prime',
    'Amazon Prime Subscription Cancellation Refund Settlement',
    'open',
    '2026-07-27',
    0,
    5100,
    3500,
    'Up to $51',
    FALSE,
    'https://consumer.ftc.gov',
    'https://subscriptionmembershipsettlement.com',
    'FTC',
    FALSE,
    'Ever had Amazon Prime?',
    'Even a free trial counts. We check whether you qualify for the refund settlement.',
    10
  ),
  (
    'wells-fargo-recurring-billing',
    'US',
    'Wells Fargo',
    'Free Trial / Recurring Billing Settlement',
    'open',
    '2026-03-04',
    NULL,
    NULL,
    2000,
    '$0-$? (varies)',
    FALSE,
    'https://freetrialrecurringbillingsettlement.com',
    'https://freetrialrecurringbillingsettlement.com',
    NULL,
    FALSE,
    'Charged after a free trial recently?',
    'Some settlements require a Notice ID/PIN. If this matches, we will ask for it later.',
    20
  ),
  (
    'beef-antitrust',
    'US',
    'Beef',
    'Beef Antitrust Consumer Settlement',
    'open',
    '2026-06-30',
    NULL,
    NULL,
    1500,
    '$? (varies by purchases)',
    FALSE,
    'https://overchargedforbeef.com',
    'https://overchargedforbeef.com',
    NULL,
    FALSE,
    'Bought beef products recently?',
    'We will check whether your state and purchase window match an open antitrust settlement.',
    30
  ),
  (
    'kaiser-privacy',
    'US',
    'Kaiser',
    'Kaiser Privacy Settlement',
    'open',
    '2026-03-12',
    NULL,
    NULL,
    2500,
    '$? (varies)',
    FALSE,
    'https://kaiserprivacysettlement.com',
    'https://kaiserprivacysettlement.com',
    NULL,
    FALSE,
    'Kaiser patient or member?',
    'Privacy-related settlement matching. We will only show this when it is verified for in-app filing.',
    40
  ),
  (
    '23andme-data-breach',
    'US',
    '23andMe',
    '23andMe Data Breach Settlement',
    'open',
    '2026-02-17',
    NULL,
    NULL,
    2000,
    '$? (varies)',
    FALSE,
    'https://23andmedatasettlement.com',
    'https://23andmedatasettlement.com',
    NULL,
    FALSE,
    'Have a 23andMe account?',
    'If your eligibility window matches, we can help you file in-app (once verified).',
    50
  ),
  (
    'keurig-kcups-ca',
    'CA',
    'Keurig',
    'K-Cup Recycling Settlement (Canada)',
    'open',
    '2026-07-08',
    NULL,
    NULL,
    1500,
    '$? (varies)',
    FALSE,
    'https://kcupsrecyclingsettlement.ca',
    'https://kcupsrecyclingsettlement.ca',
    NULL,
    FALSE,
    'Used Keurig K-Cups in Canada?',
    'Canada is disabled until 3 verified in-app claims exist. This is a candidate lead.',
    10
  )
ON CONFLICT (claim_id) DO NOTHING;
