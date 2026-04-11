-- Basic app analytics events (Engine B verification)
-- Privacy intent: aggregated + anonymized (session-scoped random id; no emails)

CREATE TABLE IF NOT EXISTS public.app_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Random, session-scoped identifier stored in sessionStorage
  session_id TEXT NOT NULL,

  -- Event name, e.g. landing_cta_click, quiz_start
  event_name TEXT NOT NULL,

  -- Context (best-effort)
  path TEXT,
  referrer TEXT,
  user_agent TEXT,

  -- Flexible payload for counts/timing
  properties JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS idx_app_events_event_created_at
  ON public.app_events (event_name, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_app_events_session_created_at
  ON public.app_events (session_id, created_at DESC);
ALTER TABLE public.app_events ENABLE ROW LEVEL SECURITY;
-- Drop old policies if they exist (re-runnable)
DROP POLICY IF EXISTS "Public insert app_events" ON public.app_events;
DROP POLICY IF EXISTS "Admin read app_events" ON public.app_events;
-- Allow anonymous inserts (no public reads)
CREATE POLICY "Public insert app_events"
  ON public.app_events
  FOR INSERT
  WITH CHECK (true);
-- Admin-only reads
CREATE POLICY "Admin read app_events"
  ON public.app_events
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );
COMMENT ON TABLE public.app_events IS 'Minimal app analytics events (aggregated, anonymized).';
COMMENT ON COLUMN public.app_events.session_id IS 'Random session-scoped id (not user-identifying).';
COMMENT ON COLUMN public.app_events.properties IS 'JSON payload for metrics (e.g. ms timings, counts).';
