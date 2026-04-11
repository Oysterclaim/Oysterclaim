-- Reminder Tracking
-- Tracks when reminders were sent to prevent duplicates

-- Add reminder tracking columns to filing_requests
ALTER TABLE public.filing_requests
  ADD COLUMN IF NOT EXISTS reminder_2h_sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reminder_24h_sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reminder_72h_sent_at TIMESTAMPTZ;
-- Index for reminder queries
CREATE INDEX IF NOT EXISTS idx_filing_requests_reminder_eligible 
ON public.filing_requests(status, created_at) 
WHERE status IN ('authorized', 'filing_in_progress');
COMMENT ON COLUMN public.filing_requests.reminder_2h_sent_at IS 'When 2-hour reminder was sent (NULL if not sent).';
COMMENT ON COLUMN public.filing_requests.reminder_24h_sent_at IS 'When 24-hour reminder was sent (NULL if not sent).';
COMMENT ON COLUMN public.filing_requests.reminder_72h_sent_at IS 'When 72-hour reminder was sent (NULL if not sent).';
