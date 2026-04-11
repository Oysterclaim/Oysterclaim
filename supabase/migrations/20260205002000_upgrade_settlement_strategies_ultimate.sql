-- Upgrade settlement_strategies to "ultimate" shape (backwards compatible)
-- Feb 5, 2026

ALTER TABLE public.settlement_strategies
  ADD COLUMN IF NOT EXISTS recommended_strategy TEXT DEFAULT 'http',
  ADD COLUMN IF NOT EXISTS http_attempts INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS http_successes INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS browser_attempts INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS browser_successes INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS email_attempts INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS email_successes INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS requires_captcha BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS requires_js BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS requires_file_upload BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS form_fields_detected JSONB,
  ADD COLUMN IF NOT EXISTS last_success_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_success_strategy TEXT,
  ADD COLUMN IF NOT EXISTS last_success_confirmation TEXT;
-- Keep recommended_strategy bounded when possible
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'settlement_strategies_recommended_strategy_check') THEN
    ALTER TABLE public.settlement_strategies
      ADD CONSTRAINT settlement_strategies_recommended_strategy_check
      CHECK (recommended_strategy IN ('http', 'browser', 'email', 'manual'));
  END IF;
END $$;
