-- Auto-file Job Queue Tables
-- Feb 5, 2026

-- Queue table: one job represents one attempt to auto-file a filing request.
-- (Initially filing_request-level; can be extended to per-settlement jobs later.)
CREATE TABLE IF NOT EXISTS public.filing_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  filing_request_id UUID NOT NULL REFERENCES public.filing_requests(id) ON DELETE CASCADE,
  job_type TEXT NOT NULL DEFAULT 'auto_file_filing',
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN (
    'queued',
    'processing',
    'succeeded',
    'failed',
    'dead'
  )),
  priority INT NOT NULL DEFAULT 100,
  run_after TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  attempts INT NOT NULL DEFAULT 0,
  max_attempts INT NOT NULL DEFAULT 5,
  locked_at TIMESTAMPTZ,
  locked_by TEXT,
  last_error TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  result JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- Prevent duplicate queued/processing jobs for the same filing + type
CREATE UNIQUE INDEX IF NOT EXISTS ux_filing_jobs_active
  ON public.filing_jobs (filing_request_id, job_type)
  WHERE status IN ('queued', 'processing');
CREATE INDEX IF NOT EXISTS idx_filing_jobs_status_run_after
  ON public.filing_jobs (status, run_after);
CREATE INDEX IF NOT EXISTS idx_filing_jobs_locked
  ON public.filing_jobs (locked_at);
CREATE INDEX IF NOT EXISTS idx_filing_jobs_priority
  ON public.filing_jobs (priority DESC, run_after);
-- Job logs for observability
CREATE TABLE IF NOT EXISTS public.filing_job_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES public.filing_jobs(id) ON DELETE CASCADE,
  level TEXT NOT NULL DEFAULT 'info' CHECK (level IN ('debug', 'info', 'warn', 'error')),
  message TEXT NOT NULL,
  meta JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_filing_job_logs_job_id
  ON public.filing_job_logs (job_id, created_at DESC);
-- Optional settlement-specific strategy overrides
CREATE TABLE IF NOT EXISTS public.settlement_strategies (
  settlement_id UUID PRIMARY KEY REFERENCES public.settlements(id) ON DELETE CASCADE,
  manual_only BOOLEAN NOT NULL DEFAULT FALSE,
  http_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  browser_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  email_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  field_mapping JSONB,
  last_analyzed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- Updated-at triggers
CREATE OR REPLACE FUNCTION public.update_filing_jobs_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS filing_jobs_updated_at ON public.filing_jobs;
CREATE TRIGGER filing_jobs_updated_at
  BEFORE UPDATE ON public.filing_jobs
  FOR EACH ROW
  EXECUTE FUNCTION public.update_filing_jobs_updated_at();
CREATE OR REPLACE FUNCTION public.update_settlement_strategies_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS settlement_strategies_updated_at ON public.settlement_strategies;
CREATE TRIGGER settlement_strategies_updated_at
  BEFORE UPDATE ON public.settlement_strategies
  FOR EACH ROW
  EXECUTE FUNCTION public.update_settlement_strategies_updated_at();
-- RLS
ALTER TABLE public.filing_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.filing_job_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settlement_strategies ENABLE ROW LEVEL SECURITY;
-- Service role can do everything
DROP POLICY IF EXISTS "Service role full access on filing_jobs" ON public.filing_jobs;
CREATE POLICY "Service role full access on filing_jobs" ON public.filing_jobs
  FOR ALL USING (auth.role() = 'service_role');
DROP POLICY IF EXISTS "Service role full access on filing_job_logs" ON public.filing_job_logs;
CREATE POLICY "Service role full access on filing_job_logs" ON public.filing_job_logs
  FOR ALL USING (auth.role() = 'service_role');
DROP POLICY IF EXISTS "Service role full access on settlement_strategies" ON public.settlement_strategies;
CREATE POLICY "Service role full access on settlement_strategies" ON public.settlement_strategies
  FOR ALL USING (auth.role() = 'service_role');
-- If user_roles exists, allow admins to view/manage queue tables.
DO $$
BEGIN
  IF to_regclass('public.user_roles') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Admin read filing_jobs" ON public.filing_jobs';
    EXECUTE 'DROP POLICY IF EXISTS "Admin write filing_jobs" ON public.filing_jobs';
    EXECUTE 'DROP POLICY IF EXISTS "Admin read filing_job_logs" ON public.filing_job_logs';
    EXECUTE 'DROP POLICY IF EXISTS "Admin write filing_job_logs" ON public.filing_job_logs';
    EXECUTE 'DROP POLICY IF EXISTS "Admin read settlement_strategies" ON public.settlement_strategies';
    EXECUTE 'DROP POLICY IF EXISTS "Admin write settlement_strategies" ON public.settlement_strategies';

    EXECUTE '
      CREATE POLICY "Admin read filing_jobs"
        ON public.filing_jobs
        FOR SELECT
        USING (
          EXISTS (
            SELECT 1 FROM public.user_roles
            WHERE user_id = auth.uid() AND role = ''admin''
          )
        )
    ';

    EXECUTE '
      CREATE POLICY "Admin write filing_jobs"
        ON public.filing_jobs
        FOR ALL
        USING (
          EXISTS (
            SELECT 1 FROM public.user_roles
            WHERE user_id = auth.uid() AND role = ''admin''
          )
        )
    ';

    EXECUTE '
      CREATE POLICY "Admin read filing_job_logs"
        ON public.filing_job_logs
        FOR SELECT
        USING (
          EXISTS (
            SELECT 1 FROM public.user_roles
            WHERE user_id = auth.uid() AND role = ''admin''
          )
        )
    ';

    EXECUTE '
      CREATE POLICY "Admin write filing_job_logs"
        ON public.filing_job_logs
        FOR ALL
        USING (
          EXISTS (
            SELECT 1 FROM public.user_roles
            WHERE user_id = auth.uid() AND role = ''admin''
          )
        )
    ';

    EXECUTE '
      CREATE POLICY "Admin read settlement_strategies"
        ON public.settlement_strategies
        FOR SELECT
        USING (
          EXISTS (
            SELECT 1 FROM public.user_roles
            WHERE user_id = auth.uid() AND role = ''admin''
          )
        )
    ';

    EXECUTE '
      CREATE POLICY "Admin write settlement_strategies"
        ON public.settlement_strategies
        FOR ALL
        USING (
          EXISTS (
            SELECT 1 FROM public.user_roles
            WHERE user_id = auth.uid() AND role = ''admin''
          )
        )
    ';
  END IF;
END $$;
COMMENT ON TABLE public.filing_jobs IS 'Queue of auto-filing jobs for filing requests (internal).';
COMMENT ON TABLE public.filing_job_logs IS 'Append-only logs for filing_jobs (internal).';
COMMENT ON TABLE public.settlement_strategies IS 'Optional per-settlement strategy overrides for auto-filing.';
