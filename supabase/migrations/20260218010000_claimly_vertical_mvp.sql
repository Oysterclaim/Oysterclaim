-- Claimly vertical MVP schema:
-- - runner status contract
-- - canonical ingestion staging
-- - readiness profiles
-- - lightweight audit and review fields

BEGIN;
ALTER TABLE public.claim_items
  ADD COLUMN IF NOT EXISTS runner_status TEXT NOT NULL DEFAULT 'queued';
ALTER TABLE public.claim_items
  DROP CONSTRAINT IF EXISTS claim_items_runner_status_check;
ALTER TABLE public.claim_items
  ADD CONSTRAINT claim_items_runner_status_check
  CHECK (runner_status IN ('needs_info', 'queued', 'in_progress', 'submitted_user', 'submitted_auto', 'tracking', 'paid', 'rejected'));
UPDATE public.claim_items
SET runner_status = CASE
  WHEN submission_state = 'confirmed' THEN 'submitted_user'
  WHEN submission_state = 'sent' THEN 'submitted_auto'
  WHEN submission_state = 'rejected' THEN 'rejected'
  ELSE 'queued'
END
WHERE runner_status IS NULL OR runner_status = '' OR runner_status = 'queued';
CREATE INDEX IF NOT EXISTS idx_claim_items_runner_status ON public.claim_items(runner_status);
ALTER TABLE public.claim_catalog
  ADD COLUMN IF NOT EXISTS mode_default TEXT NOT NULL DEFAULT 'track',
  ADD COLUMN IF NOT EXISTS proof_type TEXT NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS official_url_normalized TEXT,
  ADD COLUMN IF NOT EXISTS logo_status TEXT NOT NULL DEFAULT 'unverified',
  ADD COLUMN IF NOT EXISTS review_required BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.claim_catalog
  DROP CONSTRAINT IF EXISTS claim_catalog_mode_default_check;
ALTER TABLE public.claim_catalog
  ADD CONSTRAINT claim_catalog_mode_default_check
  CHECK (mode_default IN ('auto', 'guided', 'track'));
ALTER TABLE public.claim_catalog
  DROP CONSTRAINT IF EXISTS claim_catalog_proof_type_check;
ALTER TABLE public.claim_catalog
  ADD CONSTRAINT claim_catalog_proof_type_check
  CHECK (proof_type IN ('none', 'receipt', 'notice', 'id', 'other'));
ALTER TABLE public.claim_catalog
  DROP CONSTRAINT IF EXISTS claim_catalog_logo_status_check;
ALTER TABLE public.claim_catalog
  ADD CONSTRAINT claim_catalog_logo_status_check
  CHECK (logo_status IN ('unverified', 'verified', 'fallback', 'broken'));
UPDATE public.claim_catalog
SET mode_default = CASE
  WHEN visibility_mode = 'fileable' AND adapter_test_status = 'verified' THEN 'auto'
  WHEN visibility_mode IN ('fileable', 'beta_fileable') THEN 'guided'
  ELSE 'track'
END
WHERE mode_default IS NULL OR mode_default = '';
UPDATE public.claim_catalog
SET proof_type = CASE WHEN proof_required IS TRUE THEN 'receipt' ELSE 'none' END
WHERE proof_type IS NULL OR proof_type = '';
CREATE INDEX IF NOT EXISTS idx_claim_catalog_mode_default ON public.claim_catalog(mode_default);
CREATE INDEX IF NOT EXISTS idx_claim_catalog_review_required ON public.claim_catalog(review_required);
CREATE TABLE IF NOT EXISTS public.claim_ingest_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'completed', 'failed')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  discovered_count INTEGER NOT NULL DEFAULT 0,
  published_count INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.raw_claim_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ingest_run_id UUID REFERENCES public.claim_ingest_runs(id) ON DELETE SET NULL,
  source_key TEXT NOT NULL,
  source_priority INTEGER NOT NULL DEFAULT 50,
  source_url TEXT,
  external_key TEXT NOT NULL,
  canonical_key TEXT,
  normalized_title TEXT NOT NULL,
  title TEXT NOT NULL,
  brand TEXT,
  country_code TEXT NOT NULL DEFAULT 'US',
  deadline_date DATE,
  official_url TEXT,
  payout_hint TEXT,
  proof_needed BOOLEAN,
  proof_type TEXT,
  requires_notice_id BOOLEAN NOT NULL DEFAULT false,
  requires_pin BOOLEAN NOT NULL DEFAULT false,
  has_captcha BOOLEAN,
  requires_login BOOLEAN,
  requires_upload BOOLEAN,
  form_runtime TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  dedupe_hash TEXT,
  published_claim_id TEXT REFERENCES public.claim_catalog(claim_id) ON DELETE SET NULL,
  publish_status TEXT NOT NULL DEFAULT 'staged' CHECK (publish_status IN ('staged', 'published', 'duplicate', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(source_key, external_key)
);
CREATE INDEX IF NOT EXISTS idx_raw_claim_sources_canonical_key ON public.raw_claim_sources(canonical_key);
CREATE INDEX IF NOT EXISTS idx_raw_claim_sources_publish_status ON public.raw_claim_sources(publish_status);
CREATE TABLE IF NOT EXISTS public.claim_readiness_profiles (
  claim_id TEXT PRIMARY KEY REFERENCES public.claim_catalog(claim_id) ON DELETE CASCADE,
  has_captcha BOOLEAN NOT NULL DEFAULT false,
  requires_login BOOLEAN NOT NULL DEFAULT false,
  requires_notice_id BOOLEAN NOT NULL DEFAULT false,
  requires_pin BOOLEAN NOT NULL DEFAULT false,
  requires_upload BOOLEAN NOT NULL DEFAULT false,
  form_runtime TEXT NOT NULL DEFAULT 'unknown' CHECK (form_runtime IN ('static', 'js', 'multi-step', 'unknown')),
  mode_recommendation TEXT NOT NULL DEFAULT 'track' CHECK (mode_recommendation IN ('auto', 'guided', 'track')),
  confidence_score NUMERIC(4,3) NOT NULL DEFAULT 0.000,
  last_profiled_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  source_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.claim_catalog_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id TEXT NOT NULL REFERENCES public.claim_catalog(claim_id) ON DELETE CASCADE,
  changed_field TEXT NOT NULL,
  before_value JSONB,
  after_value JSONB,
  reason TEXT,
  changed_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_claim_catalog_audit_claim_id_created_at
  ON public.claim_catalog_audit(claim_id, created_at DESC);
CREATE OR REPLACE FUNCTION public.tg_claim_catalog_mode_status_audit()
RETURNS trigger AS $$
BEGIN
  IF NEW.mode_default IS DISTINCT FROM OLD.mode_default THEN
    INSERT INTO public.claim_catalog_audit (claim_id, changed_field, before_value, after_value, reason, changed_by)
    VALUES (NEW.claim_id, 'mode_default', to_jsonb(OLD.mode_default), to_jsonb(NEW.mode_default), 'auto audit trigger', coalesce(current_setting('request.jwt.claim.sub', true), 'system'));
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.claim_catalog_audit (claim_id, changed_field, before_value, after_value, reason, changed_by)
    VALUES (NEW.claim_id, 'status', to_jsonb(OLD.status), to_jsonb(NEW.status), 'auto audit trigger', coalesce(current_setting('request.jwt.claim.sub', true), 'system'));
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS tr_claim_catalog_mode_status_audit ON public.claim_catalog;
CREATE TRIGGER tr_claim_catalog_mode_status_audit
AFTER UPDATE ON public.claim_catalog
FOR EACH ROW
EXECUTE FUNCTION public.tg_claim_catalog_mode_status_audit();
COMMIT;
