-- Data Curation Schema Updates
-- Adds quality scoring, review queue, and enhanced settlement fields

-- 1. Add new columns to settlements table for quality tracking
ALTER TABLE public.settlements 
ADD COLUMN IF NOT EXISTS quality_score INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS confidence_level TEXT DEFAULT 'low' CHECK (confidence_level IN ('verified', 'high', 'medium', 'low')),
ADD COLUMN IF NOT EXISTS verified_by TEXT DEFAULT 'automated' CHECK (verified_by IN ('manual', 'automated', 'user_report')),
ADD COLUMN IF NOT EXISTS administrator TEXT,
ADD COLUMN IF NOT EXISTS law_firm TEXT,
ADD COLUMN IF NOT EXISTS court_case_number TEXT,
ADD COLUMN IF NOT EXISTS info_url TEXT,
ADD COLUMN IF NOT EXISTS court_document_url TEXT,
ADD COLUMN IF NOT EXISTS payout_type TEXT DEFAULT 'unknown' CHECK (payout_type IN ('fixed', 'tiered', 'pro-rata', 'unknown')),
ADD COLUMN IF NOT EXISTS deadline_type TEXT DEFAULT 'unknown' CHECK (deadline_type IN ('hard', 'soft', 'unknown')),
ADD COLUMN IF NOT EXISTS filing_opened DATE,
ADD COLUMN IF NOT EXISTS claim_process TEXT DEFAULT 'unknown' CHECK (claim_process IN ('online', 'mail', 'both', 'unknown')),
ADD COLUMN IF NOT EXISTS estimated_time TEXT,
ADD COLUMN IF NOT EXISTS proof_tips TEXT,
ADD COLUMN IF NOT EXISTS eligibility_dates JSONB,
ADD COLUMN IF NOT EXISTS tags TEXT[],
ADD COLUMN IF NOT EXISTS notes TEXT,
ADD COLUMN IF NOT EXISTS last_verified_at TIMESTAMPTZ;
-- 2. Create review_queue table
CREATE TABLE IF NOT EXISTS public.review_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  settlement_id UUID REFERENCES public.settlements(id) ON DELETE CASCADE,
  reason TEXT NOT NULL CHECK (reason IN ('new_low_confidence', 'quality_degraded', 'user_reported', 'deadline_passed', 'url_broken')),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')),
  assigned_to TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  resolved_by TEXT,
  resolution TEXT
);
-- 3. Create user_reports table
CREATE TABLE IF NOT EXISTS public.user_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  settlement_id UUID REFERENCES public.settlements(id) ON DELETE CASCADE,
  report_type TEXT NOT NULL CHECK (report_type IN ('outdated', 'incorrect', 'broken_link', 'closed', 'other')),
  details TEXT,
  reporter_email TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'resolved', 'dismissed'))
);
-- 4. Create admin_audit_log table
CREATE TABLE IF NOT EXISTS public.admin_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  settlement_id UUID REFERENCES public.settlements(id) ON DELETE SET NULL,
  admin_id TEXT,
  action_type TEXT NOT NULL,
  action_data JSONB,
  timestamp TIMESTAMPTZ DEFAULT NOW()
);
-- 5. Create scrape_runs table to track scraping history
CREATE TABLE IF NOT EXISTS public.scrape_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  started_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  status TEXT DEFAULT 'running' CHECK (status IN ('running', 'completed', 'failed')),
  sources_processed INTEGER DEFAULT 0,
  settlements_discovered INTEGER DEFAULT 0,
  settlements_created INTEGER DEFAULT 0,
  settlements_updated INTEGER DEFAULT 0,
  errors JSONB DEFAULT '[]'::jsonb,
  notes TEXT
);
-- 6. Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_settlements_quality_score ON public.settlements(quality_score);
CREATE INDEX IF NOT EXISTS idx_settlements_confidence_level ON public.settlements(confidence_level);
CREATE INDEX IF NOT EXISTS idx_settlements_deadline ON public.settlements(deadline);
CREATE INDEX IF NOT EXISTS idx_review_queue_priority ON public.review_queue(priority, created_at);
CREATE INDEX IF NOT EXISTS idx_review_queue_unresolved ON public.review_queue(settlement_id) WHERE resolved_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_user_reports_pending ON public.user_reports(settlement_id) WHERE status = 'pending';
-- 7. Update scrape_sources with new CLG URL
UPDATE public.scrape_sources
SET url = 'https://clg.org/Class-Action/List-of-Class-Actions'
WHERE name = 'Consumer Law Group';
-- 8. Add scrape_type column to sources
ALTER TABLE public.scrape_sources
ADD COLUMN IF NOT EXISTS scrape_type TEXT DEFAULT 'list' CHECK (scrape_type IN ('list', 'detail', 'both'));
-- 9. Create function to calculate quality score
CREATE OR REPLACE FUNCTION calculate_quality_score(settlement_record public.settlements)
RETURNS INTEGER AS $$
DECLARE
  score INTEGER := 0;
BEGIN
  -- Required fields (50 points max)
  IF settlement_record.title_en IS NOT NULL AND length(settlement_record.title_en) > 0 THEN
    score := score + 10;
  END IF;
  
  IF settlement_record.description_en IS NOT NULL AND length(settlement_record.description_en) > 50 THEN
    score := score + 10;
  END IF;
  
  IF settlement_record.deadline IS NOT NULL THEN
    score := score + 15;
  END IF;
  
  IF settlement_record.claim_url IS NOT NULL AND length(settlement_record.claim_url) > 0 THEN
    score := score + 15;
  END IF;
  
  -- Important fields (30 points max)
  IF settlement_record.amount_min IS NOT NULL OR settlement_record.amount_max IS NOT NULL THEN
    score := score + 10;
  END IF;
  
  IF settlement_record.eligibility_criteria IS NOT NULL THEN
    score := score + 10;
  END IF;
  
  IF settlement_record.proof_required IS NOT NULL AND array_length(settlement_record.proof_required, 1) > 0 THEN
    score := score + 5;
  END IF;
  
  IF settlement_record.province_codes IS NOT NULL OR settlement_record.province_codes IS NULL THEN
    -- Both null (national) and specific provinces count
    score := score + 5;
  END IF;
  
  -- Nice-to-have fields (20 points max)
  IF settlement_record.eligibility_dates IS NOT NULL THEN
    score := score + 5;
  END IF;
  
  IF settlement_record.administrator IS NOT NULL THEN
    score := score + 5;
  END IF;
  
  IF settlement_record.court_case_number IS NOT NULL THEN
    score := score + 5;
  END IF;
  
  IF settlement_record.info_url IS NOT NULL THEN
    score := score + 5;
  END IF;
  
  RETURN LEAST(score, 100);
END;
$$ LANGUAGE plpgsql;
-- 10. Create function to assign confidence level
CREATE OR REPLACE FUNCTION assign_confidence_level(quality_score INTEGER, has_official_source BOOLEAN DEFAULT FALSE)
RETURNS TEXT AS $$
BEGIN
  IF quality_score >= 80 AND has_official_source THEN
    RETURN 'verified';
  ELSIF quality_score >= 60 THEN
    RETURN 'high';
  ELSIF quality_score >= 40 THEN
    RETURN 'medium';
  ELSE
    RETURN 'low';
  END IF;
END;
$$ LANGUAGE plpgsql;
-- 11. Create trigger to auto-calculate quality score on insert/update
CREATE OR REPLACE FUNCTION update_settlement_quality()
RETURNS TRIGGER AS $$
BEGIN
  NEW.quality_score := calculate_quality_score(NEW);
  NEW.confidence_level := assign_confidence_level(NEW.quality_score, 
    NEW.source_url LIKE '%epiqglobal%' OR 
    NEW.source_url LIKE '%canlii%' OR 
    NEW.source_url LIKE '%courts%');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS settlement_quality_trigger ON public.settlements;
CREATE TRIGGER settlement_quality_trigger
BEFORE INSERT OR UPDATE ON public.settlements
FOR EACH ROW
EXECUTE FUNCTION update_settlement_quality();
-- 12. RLS policies for new tables
ALTER TABLE public.review_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scrape_runs ENABLE ROW LEVEL SECURITY;
-- Allow authenticated users to submit reports
CREATE POLICY "Anyone can submit reports" ON public.user_reports
FOR INSERT WITH CHECK (true);
-- Only admins can view review queue (service role)
CREATE POLICY "Service role can manage review_queue" ON public.review_queue
FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "Service role can manage audit_log" ON public.admin_audit_log
FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "Service role can manage scrape_runs" ON public.scrape_runs
FOR ALL USING (auth.role() = 'service_role');
-- 13. Add updated_at column if missing and recalculate quality scores
ALTER TABLE public.settlements 
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
-- Trigger recalculation by touching all settlements
UPDATE public.settlements SET quality_score = 0 WHERE quality_score IS NULL;
COMMENT ON TABLE public.review_queue IS 'Queue of settlements needing admin review';
COMMENT ON TABLE public.user_reports IS 'User-submitted reports about settlement accuracy';
COMMENT ON TABLE public.admin_audit_log IS 'Audit log of admin actions on settlements';
COMMENT ON TABLE public.scrape_runs IS 'History of automated scraping runs';
