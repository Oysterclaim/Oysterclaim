-- Payout window reminders: track when we emailed users to report payouts (6m / 9m after claims_filed).
-- Used by send-payout-reminder Edge Function + cron.

ALTER TABLE public.filing_requests
  ADD COLUMN IF NOT EXISTS payout_reminder_6m_sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payout_reminder_9m_sent_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_filing_requests_payout_reminder_eligible
  ON public.filing_requests(claims_filed_at)
  WHERE status = 'claims_filed'
    AND claims_filed_at IS NOT NULL;
COMMENT ON COLUMN public.filing_requests.payout_reminder_6m_sent_at IS 'When 6-month payout-window reminder was sent (NULL if not sent).';
COMMENT ON COLUMN public.filing_requests.payout_reminder_9m_sent_at IS 'When 9-month payout-window reminder was sent (NULL if not sent).';
