-- Add eligibility gates + filing lifecycle fields (Posture A: user-final-submit)
-- Re-runnable / safe migration

-- =========================
-- settlements: eligibility gates
-- =========================
ALTER TABLE public.settlements
  ADD COLUMN IF NOT EXISTS requires_tags_all TEXT[] DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS requires_tags_any TEXT[] DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS min_purchase_year INTEGER,
  ADD COLUMN IF NOT EXISTS max_purchase_year INTEGER,
  ADD COLUMN IF NOT EXISTS requires_proof_tier TEXT DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS admin_allows_agents TEXT DEFAULT 'unknown';
-- Constraints (re-runnable)
ALTER TABLE public.settlements
  DROP CONSTRAINT IF EXISTS settlements_requires_proof_tier_check;
ALTER TABLE public.settlements
  ADD CONSTRAINT settlements_requires_proof_tier_check
  CHECK (requires_proof_tier IN ('none', 'light', 'medium', 'high'));
ALTER TABLE public.settlements
  DROP CONSTRAINT IF EXISTS settlements_admin_allows_agents_check;
ALTER TABLE public.settlements
  ADD CONSTRAINT settlements_admin_allows_agents_check
  CHECK (admin_allows_agents IN ('yes', 'no', 'unknown'));
ALTER TABLE public.settlements
  DROP CONSTRAINT IF EXISTS settlements_purchase_year_range_check;
ALTER TABLE public.settlements
  ADD CONSTRAINT settlements_purchase_year_range_check
  CHECK (
    min_purchase_year IS NULL OR
    max_purchase_year IS NULL OR
    min_purchase_year <= max_purchase_year
  );
COMMENT ON COLUMN public.settlements.requires_tags_all IS 'All of these tags must be present for a strong eligibility match (empty means no requirement).';
COMMENT ON COLUMN public.settlements.requires_tags_any IS 'At least one of these tags must be present for a strong eligibility match (empty means no requirement).';
COMMENT ON COLUMN public.settlements.min_purchase_year IS 'Earliest purchase year likely eligible (NULL if unknown).';
COMMENT ON COLUMN public.settlements.max_purchase_year IS 'Latest purchase year likely eligible (NULL if unknown).';
COMMENT ON COLUMN public.settlements.requires_proof_tier IS 'Docs/proof strictness: none|light|medium|high';
COMMENT ON COLUMN public.settlements.admin_allows_agents IS 'Whether the administrator allows agents/assistants to submit on user behalf: yes|no|unknown';
CREATE INDEX IF NOT EXISTS idx_settlements_requires_tags_all ON public.settlements USING GIN (requires_tags_all);
CREATE INDEX IF NOT EXISTS idx_settlements_requires_tags_any ON public.settlements USING GIN (requires_tags_any);
CREATE INDEX IF NOT EXISTS idx_settlements_min_purchase_year ON public.settlements (min_purchase_year);
CREATE INDEX IF NOT EXISTS idx_settlements_max_purchase_year ON public.settlements (max_purchase_year);
-- =========================
-- filing_requests: per-request lifecycle fields
-- =========================
ALTER TABLE public.filing_requests
  ADD COLUMN IF NOT EXISTS submission_mode TEXT DEFAULT 'user_final_submit',
  ADD COLUMN IF NOT EXISTS requires_docs BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS missing_docs_count INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS risk_tier TEXT DEFAULT 'low';
ALTER TABLE public.filing_requests
  DROP CONSTRAINT IF EXISTS filing_requests_submission_mode_check;
ALTER TABLE public.filing_requests
  ADD CONSTRAINT filing_requests_submission_mode_check
  CHECK (submission_mode IN ('user_final_submit', 'agent_submit', 'manual_only'));
ALTER TABLE public.filing_requests
  DROP CONSTRAINT IF EXISTS filing_requests_risk_tier_check;
ALTER TABLE public.filing_requests
  ADD CONSTRAINT filing_requests_risk_tier_check
  CHECK (risk_tier IN ('low', 'medium', 'high'));
ALTER TABLE public.filing_requests
  DROP CONSTRAINT IF EXISTS filing_requests_missing_docs_count_check;
ALTER TABLE public.filing_requests
  ADD CONSTRAINT filing_requests_missing_docs_count_check
  CHECK (missing_docs_count >= 0);
COMMENT ON COLUMN public.filing_requests.submission_mode IS 'Who performs final submission: user_final_submit (default)|agent_submit|manual_only';
COMMENT ON COLUMN public.filing_requests.requires_docs IS 'Whether at least one claim requires documents/proof.';
COMMENT ON COLUMN public.filing_requests.missing_docs_count IS 'How many required documents are still missing (0+).';
COMMENT ON COLUMN public.filing_requests.risk_tier IS 'Operational risk tier: low|medium|high';
CREATE INDEX IF NOT EXISTS idx_filing_requests_submission_mode ON public.filing_requests (submission_mode);
CREATE INDEX IF NOT EXISTS idx_filing_requests_risk_tier ON public.filing_requests (risk_tier);
