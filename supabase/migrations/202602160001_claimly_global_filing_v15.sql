-- Claimly Global Filing Expansion v1.5
-- Adds country launch controls, soft-gate filing fields, and manual payout evidence flow.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
-- 1) Country launch configuration
CREATE TABLE IF NOT EXISTS public.country_configs (
  country_code TEXT PRIMARY KEY,
  discovery_enabled BOOLEAN NOT NULL DEFAULT false,
  filing_enabled BOOLEAN NOT NULL DEFAULT false,
  legal_signoff_status TEXT NOT NULL DEFAULT 'pending',
  legal_signoff_at TIMESTAMPTZ NULL,
  legal_signoff_by TEXT NULL,
  default_languages TEXT[] NOT NULL DEFAULT ARRAY['en']::TEXT[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);
ALTER TABLE public.country_configs
  DROP CONSTRAINT IF EXISTS country_configs_country_code_check;
ALTER TABLE public.country_configs
  ADD CONSTRAINT country_configs_country_code_check
  CHECK (
    country_code ~ '^[A-Z]{2}$'
  );
ALTER TABLE public.country_configs
  DROP CONSTRAINT IF EXISTS country_configs_legal_signoff_status_check;
ALTER TABLE public.country_configs
  ADD CONSTRAINT country_configs_legal_signoff_status_check
  CHECK (legal_signoff_status IN ('pending', 'approved', 'rejected'));
CREATE INDEX IF NOT EXISTS idx_country_configs_discovery_enabled ON public.country_configs(discovery_enabled);
CREATE INDEX IF NOT EXISTS idx_country_configs_filing_enabled ON public.country_configs(filing_enabled);
DROP TRIGGER IF EXISTS trg_country_configs_updated_at ON public.country_configs;
CREATE TRIGGER trg_country_configs_updated_at
BEFORE UPDATE ON public.country_configs
FOR EACH ROW
EXECUTE FUNCTION public.claimly_set_updated_at();
-- 2) Claim catalog global + visibility tiers
ALTER TABLE public.claim_catalog
  DROP CONSTRAINT IF EXISTS claim_catalog_country_code_check;
ALTER TABLE public.claim_catalog
  ADD COLUMN IF NOT EXISTS visibility_mode TEXT NOT NULL DEFAULT 'discover_only',
  ADD COLUMN IF NOT EXISTS adapter_test_status TEXT NOT NULL DEFAULT 'untested',
  ADD COLUMN IF NOT EXISTS adapter_tested_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS adapter_tested_by TEXT NULL;
ALTER TABLE public.claim_catalog
  DROP CONSTRAINT IF EXISTS claim_catalog_visibility_mode_check;
ALTER TABLE public.claim_catalog
  ADD CONSTRAINT claim_catalog_visibility_mode_check
  CHECK (visibility_mode IN ('fileable', 'beta_fileable', 'discover_only'));
ALTER TABLE public.claim_catalog
  DROP CONSTRAINT IF EXISTS claim_catalog_adapter_test_status_check;
ALTER TABLE public.claim_catalog
  ADD CONSTRAINT claim_catalog_adapter_test_status_check
  CHECK (adapter_test_status IN ('untested', 'passed', 'failed'));
CREATE INDEX IF NOT EXISTS idx_claim_catalog_visibility_mode ON public.claim_catalog(visibility_mode);
CREATE INDEX IF NOT EXISTS idx_claim_catalog_adapter_test_status ON public.claim_catalog(adapter_test_status);
-- 3) Submit adapter test metadata
ALTER TABLE public.claim_submit_adapters
  ADD COLUMN IF NOT EXISTS test_status TEXT NOT NULL DEFAULT 'untested',
  ADD COLUMN IF NOT EXISTS last_test_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS last_test_result TEXT NULL,
  ADD COLUMN IF NOT EXISTS last_test_by TEXT NULL;
ALTER TABLE public.claim_submit_adapters
  DROP CONSTRAINT IF EXISTS claim_submit_adapters_test_status_check;
ALTER TABLE public.claim_submit_adapters
  ADD CONSTRAINT claim_submit_adapters_test_status_check
  CHECK (test_status IN ('untested', 'passed', 'failed'));
CREATE INDEX IF NOT EXISTS idx_claim_submit_adapters_test_status ON public.claim_submit_adapters(test_status);
-- 4) Claim payout verification states
ALTER TABLE public.claim_items
  ADD COLUMN IF NOT EXISTS payout_verification_state TEXT NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS payout_verification_source TEXT NULL,
  ADD COLUMN IF NOT EXISTS manual_evidence_required BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.claim_items
  DROP CONSTRAINT IF EXISTS claim_items_payout_verification_state_check;
ALTER TABLE public.claim_items
  ADD CONSTRAINT claim_items_payout_verification_state_check
  CHECK (payout_verification_state IN ('none', 'pending_manual', 'verified_manual', 'verified_email', 'rejected_manual'));
ALTER TABLE public.claim_items
  DROP CONSTRAINT IF EXISTS claim_items_payout_verification_source_check;
ALTER TABLE public.claim_items
  ADD CONSTRAINT claim_items_payout_verification_source_check
  CHECK (
    payout_verification_source IS NULL
    OR payout_verification_source IN ('gmail', 'manual_evidence')
  );
CREATE INDEX IF NOT EXISTS idx_claim_items_payout_verification_state ON public.claim_items(payout_verification_state);
CREATE INDEX IF NOT EXISTS idx_claim_items_manual_evidence_required ON public.claim_items(manual_evidence_required);
-- 5) Payout evidence uploads/review
CREATE TABLE IF NOT EXISTS public.payout_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  filing_request_id UUID NOT NULL REFERENCES public.filing_requests(id) ON DELETE CASCADE,
  claim_id TEXT NOT NULL,
  user_id UUID NULL,
  evidence_type TEXT NOT NULL DEFAULT 'payout_notice',
  file_url TEXT NOT NULL,
  declared_amount NUMERIC(12,2) NULL,
  declared_paid_at TIMESTAMPTZ NULL,
  review_status TEXT NOT NULL DEFAULT 'pending',
  review_notes TEXT NULL,
  reviewed_at TIMESTAMPTZ NULL,
  reviewed_by TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);
ALTER TABLE public.payout_evidence
  DROP CONSTRAINT IF EXISTS payout_evidence_review_status_check;
ALTER TABLE public.payout_evidence
  ADD CONSTRAINT payout_evidence_review_status_check
  CHECK (review_status IN ('pending', 'approved', 'rejected'));
CREATE INDEX IF NOT EXISTS idx_payout_evidence_filing_claim ON public.payout_evidence(filing_request_id, claim_id);
CREATE INDEX IF NOT EXISTS idx_payout_evidence_review_status ON public.payout_evidence(review_status);
CREATE INDEX IF NOT EXISTS idx_payout_evidence_created_at ON public.payout_evidence(created_at DESC);
DROP TRIGGER IF EXISTS trg_payout_evidence_updated_at ON public.payout_evidence;
CREATE TRIGGER trg_payout_evidence_updated_at
BEFORE UPDATE ON public.payout_evidence
FOR EACH ROW
EXECUTE FUNCTION public.claimly_set_updated_at();
-- 6) RLS for new tables (read open market config; evidence restricted to service-role/server flows)
ALTER TABLE public.country_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payout_evidence ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "public read country_configs" ON public.country_configs;
CREATE POLICY "public read country_configs"
  ON public.country_configs
  FOR SELECT
  USING (true);
-- 7) Seed core launch config
INSERT INTO public.country_configs (
  country_code,
  discovery_enabled,
  filing_enabled,
  legal_signoff_status,
  legal_signoff_at,
  legal_signoff_by,
  default_languages
)
VALUES
  ('US', true, true, 'approved', timezone('utc', now()), 'counsel', ARRAY['en']),
  ('CA', true, true, 'approved', timezone('utc', now()), 'counsel', ARRAY['en', 'fr']),
  ('GB', true, false, 'pending', NULL, NULL, ARRAY['en']),
  ('AU', true, false, 'pending', NULL, NULL, ARRAY['en']),
  ('DE', true, false, 'pending', NULL, NULL, ARRAY['de', 'en']),
  ('FR', true, false, 'pending', NULL, NULL, ARRAY['fr', 'en']),
  ('ES', true, false, 'pending', NULL, NULL, ARRAY['es', 'en']),
  ('IT', true, false, 'pending', NULL, NULL, ARRAY['it', 'en']),
  ('NL', true, false, 'pending', NULL, NULL, ARRAY['nl', 'en']),
  ('PL', true, false, 'pending', NULL, NULL, ARRAY['pl', 'en'])
ON CONFLICT (country_code) DO UPDATE
SET
  discovery_enabled = EXCLUDED.discovery_enabled,
  default_languages = EXCLUDED.default_languages,
  updated_at = timezone('utc', now());
