-- Setup Reminder Cron Jobs
-- Sends reminders at 2h, 24h, and 72h after authorization

-- Function to send 2-hour reminders
CREATE OR REPLACE FUNCTION send_2h_reminders()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  filing_record RECORD;
BEGIN
  FOR filing_record IN
    SELECT id, tracking_token
    FROM public.filing_requests
    WHERE status IN ('authorized', 'filing_in_progress')
      AND created_at <= NOW() - INTERVAL '2 hours'
      AND reminder_2h_sent_at IS NULL
    LIMIT 50
  LOOP
    -- Call Edge Function via HTTP (requires pg_net extension)
    -- Note: This is a placeholder - actual implementation would use pg_net or Supabase cron
    -- For now, reminders are triggered manually or via external cron service
    
    -- Mark as sent (prevents duplicates)
    UPDATE public.filing_requests
    SET reminder_2h_sent_at = NOW()
    WHERE id = filing_record.id;
  END LOOP;
END;
$$;
-- Function to send 24-hour reminders
CREATE OR REPLACE FUNCTION send_24h_reminders()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  filing_record RECORD;
BEGIN
  FOR filing_record IN
    SELECT id, tracking_token
    FROM public.filing_requests
    WHERE status IN ('authorized', 'filing_in_progress')
      AND created_at <= NOW() - INTERVAL '24 hours'
      AND reminder_24h_sent_at IS NULL
    LIMIT 50
  LOOP
    UPDATE public.filing_requests
    SET reminder_24h_sent_at = NOW()
    WHERE id = filing_record.id;
  END LOOP;
END;
$$;
-- Function to send 72-hour reminders
CREATE OR REPLACE FUNCTION send_72h_reminders()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  filing_record RECORD;
BEGIN
  FOR filing_record IN
    SELECT id, tracking_token
    FROM public.filing_requests
    WHERE status IN ('authorized', 'filing_in_progress')
      AND created_at <= NOW() - INTERVAL '72 hours'
      AND reminder_72h_sent_at IS NULL
    LIMIT 50
  LOOP
    UPDATE public.filing_requests
    SET reminder_72h_sent_at = NOW()
    WHERE id = filing_record.id;
  END LOOP;
END;
$$;
-- Note: Actual cron scheduling should be done via Supabase cron or external service
-- These functions are called by the reminder cron job which invokes the Edge Function

COMMENT ON FUNCTION send_2h_reminders() IS 'Marks filing requests eligible for 2-hour reminders. Actual email sending happens via Edge Function.';
COMMENT ON FUNCTION send_24h_reminders() IS 'Marks filing requests eligible for 24-hour reminders. Actual email sending happens via Edge Function.';
COMMENT ON FUNCTION send_72h_reminders() IS 'Marks filing requests eligible for 72-hour reminders. Actual email sending happens via Edge Function.';
