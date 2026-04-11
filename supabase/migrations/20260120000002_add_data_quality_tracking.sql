-- Add Data Quality Tracking Columns
-- Enables self-healing data system

-- Link health tracking
ALTER TABLE public.settlements 
  ADD COLUMN IF NOT EXISTS link_health_status TEXT DEFAULT 'unknown' CHECK (link_health_status IN ('unknown', 'active', 'broken', 'redirect', 'timeout')),
  ADD COLUMN IF NOT EXISTS link_last_checked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS link_check_count INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS link_final_url TEXT;
-- For redirects

-- Data freshness tracking
ALTER TABLE public.settlements 
  ADD COLUMN IF NOT EXISTS last_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS verification_count INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS data_freshness_score INTEGER DEFAULT 100 CHECK (data_freshness_score >= 0 AND data_freshness_score <= 100);
-- User feedback table
CREATE TABLE IF NOT EXISTS public.settlement_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  settlement_id UUID NOT NULL REFERENCES public.settlements(id) ON DELETE CASCADE,
  feedback_type TEXT NOT NULL CHECK (feedback_type IN ('broken_link', 'outdated', 'incorrect', 'spam', 'duplicate', 'other')),
  user_email TEXT,
  details TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'fixed', 'dismissed')),
  admin_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_settlement_feedback_settlement ON public.settlement_feedback(settlement_id);
CREATE INDEX IF NOT EXISTS idx_settlement_feedback_status ON public.settlement_feedback(status);
CREATE INDEX IF NOT EXISTS idx_settlement_feedback_type ON public.settlement_feedback(feedback_type);
-- Indexes for link health queries
CREATE INDEX IF NOT EXISTS idx_settlements_link_health ON public.settlements(link_health_status) 
  WHERE link_health_status IN ('broken', 'timeout');
CREATE INDEX IF NOT EXISTS idx_settlements_link_last_checked ON public.settlements(link_last_checked_at) 
  WHERE link_last_checked_at IS NOT NULL;
-- Indexes for data freshness queries
CREATE INDEX IF NOT EXISTS idx_settlements_last_verified ON public.settlements(last_verified_at) 
  WHERE last_verified_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_settlements_freshness_score ON public.settlements(data_freshness_score) 
  WHERE data_freshness_score < 70;
COMMENT ON COLUMN public.settlements.link_health_status IS 'Status of info_url link: unknown, active, broken, redirect, timeout';
COMMENT ON COLUMN public.settlements.link_final_url IS 'Final URL after redirects (if redirected)';
COMMENT ON COLUMN public.settlements.data_freshness_score IS 'Data quality score 0-100. Lower = stale data, needs re-verification';
COMMENT ON TABLE public.settlement_feedback IS 'User-reported issues with settlements. Enables self-healing through user feedback.';
