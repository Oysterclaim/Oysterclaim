-- New settlement notifications v1
-- Purpose: notify users when newly published claims match their selected brands.

BEGIN;

CREATE TABLE IF NOT EXISTS public.user_notification_preferences (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  new_settlement_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  quiet_hours_start SMALLINT NULL CHECK (quiet_hours_start BETWEEN 0 AND 23),
  quiet_hours_end SMALLINT NULL CHECK (quiet_hours_end BETWEEN 0 AND 23),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.user_brand_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  brand_key TEXT NOT NULL CHECK (length(trim(brand_key)) > 0),
  source TEXT NOT NULL DEFAULT 'onboarding_quiz',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT user_brand_preferences_user_brand_unique UNIQUE (user_id, brand_key)
);

CREATE INDEX IF NOT EXISTS idx_user_brand_preferences_user_id
  ON public.user_brand_preferences (user_id);
CREATE INDEX IF NOT EXISTS idx_user_brand_preferences_brand_key
  ON public.user_brand_preferences (brand_key);

CREATE TABLE IF NOT EXISTS public.user_push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform IN ('ios', 'android', 'web')),
  push_token TEXT NOT NULL CHECK (length(trim(push_token)) > 0),
  device_id TEXT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT user_push_subscriptions_user_token_unique UNIQUE (user_id, push_token)
);

CREATE INDEX IF NOT EXISTS idx_user_push_subscriptions_user_id
  ON public.user_push_subscriptions (user_id);
CREATE INDEX IF NOT EXISTS idx_user_push_subscriptions_status_last_seen
  ON public.user_push_subscriptions (status, last_seen_at DESC);

CREATE TABLE IF NOT EXISTS public.settlement_notification_outbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_type TEXT NOT NULL DEFAULT 'new_settlement'
    CHECK (notification_type IN ('new_settlement')),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  claim_id TEXT NOT NULL REFERENCES public.claim_catalog(claim_id) ON DELETE CASCADE,
  push_subscription_id UUID NULL REFERENCES public.user_push_subscriptions(id) ON DELETE SET NULL,
  dedupe_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'sent', 'failed', 'skipped')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  deep_link TEXT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  attempt_count INT NOT NULL DEFAULT 0,
  last_attempt_at TIMESTAMPTZ NULL,
  sent_at TIMESTAMPTZ NULL,
  error_code TEXT NULL,
  error_message TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT settlement_notification_outbox_dedupe_unique UNIQUE (dedupe_key)
);

CREATE INDEX IF NOT EXISTS idx_settlement_notification_outbox_status_created
  ON public.settlement_notification_outbox (status, created_at);
CREATE INDEX IF NOT EXISTS idx_settlement_notification_outbox_user_id
  ON public.settlement_notification_outbox (user_id);
CREATE INDEX IF NOT EXISTS idx_settlement_notification_outbox_claim_id
  ON public.settlement_notification_outbox (claim_id);

CREATE OR REPLACE FUNCTION public.touch_notification_tables_updated_at_v1()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_user_notification_preferences_updated_at ON public.user_notification_preferences;
CREATE TRIGGER trg_user_notification_preferences_updated_at
BEFORE UPDATE ON public.user_notification_preferences
FOR EACH ROW
EXECUTE FUNCTION public.touch_notification_tables_updated_at_v1();

DROP TRIGGER IF EXISTS trg_user_brand_preferences_updated_at ON public.user_brand_preferences;
CREATE TRIGGER trg_user_brand_preferences_updated_at
BEFORE UPDATE ON public.user_brand_preferences
FOR EACH ROW
EXECUTE FUNCTION public.touch_notification_tables_updated_at_v1();

DROP TRIGGER IF EXISTS trg_user_push_subscriptions_updated_at ON public.user_push_subscriptions;
CREATE TRIGGER trg_user_push_subscriptions_updated_at
BEFORE UPDATE ON public.user_push_subscriptions
FOR EACH ROW
EXECUTE FUNCTION public.touch_notification_tables_updated_at_v1();

DROP TRIGGER IF EXISTS trg_settlement_notification_outbox_updated_at ON public.settlement_notification_outbox;
CREATE TRIGGER trg_settlement_notification_outbox_updated_at
BEFORE UPDATE ON public.settlement_notification_outbox
FOR EACH ROW
EXECUTE FUNCTION public.touch_notification_tables_updated_at_v1();

ALTER TABLE public.user_notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_brand_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settlement_notification_outbox ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users read own notification preferences" ON public.user_notification_preferences;
CREATE POLICY "users read own notification preferences"
  ON public.user_notification_preferences
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "users upsert own notification preferences" ON public.user_notification_preferences;
CREATE POLICY "users upsert own notification preferences"
  ON public.user_notification_preferences
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "users update own notification preferences" ON public.user_notification_preferences;
CREATE POLICY "users update own notification preferences"
  ON public.user_notification_preferences
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "users read own brand preferences" ON public.user_brand_preferences;
CREATE POLICY "users read own brand preferences"
  ON public.user_brand_preferences
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "users insert own brand preferences" ON public.user_brand_preferences;
CREATE POLICY "users insert own brand preferences"
  ON public.user_brand_preferences
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "users update own brand preferences" ON public.user_brand_preferences;
CREATE POLICY "users update own brand preferences"
  ON public.user_brand_preferences
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "users delete own brand preferences" ON public.user_brand_preferences;
CREATE POLICY "users delete own brand preferences"
  ON public.user_brand_preferences
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "users read own push subscriptions" ON public.user_push_subscriptions;
CREATE POLICY "users read own push subscriptions"
  ON public.user_push_subscriptions
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "users insert own push subscriptions" ON public.user_push_subscriptions;
CREATE POLICY "users insert own push subscriptions"
  ON public.user_push_subscriptions
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "users update own push subscriptions" ON public.user_push_subscriptions;
CREATE POLICY "users update own push subscriptions"
  ON public.user_push_subscriptions
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "users delete own push subscriptions" ON public.user_push_subscriptions;
CREATE POLICY "users delete own push subscriptions"
  ON public.user_push_subscriptions
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "users read own settlement notifications" ON public.settlement_notification_outbox;
CREATE POLICY "users read own settlement notifications"
  ON public.settlement_notification_outbox
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.normalize_brand_key_v1(raw_value TEXT)
RETURNS TEXT
LANGUAGE SQL
IMMUTABLE
AS $$
  SELECT trim(both '_' FROM regexp_replace(lower(coalesce(raw_value, '')), '[^a-z0-9]+', '_', 'g'));
$$;

CREATE OR REPLACE FUNCTION public.map_claim_brand_alias_to_brand_key_v1(alias_value TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  key TEXT := public.normalize_brand_key_v1(alias_value);
BEGIN
  IF key = '' THEN RETURN ''; END IF;

  IF key LIKE '%amazon%' THEN RETURN 'amazon'; END IF;
  IF key LIKE '%target%' THEN RETURN 'target'; END IF;
  IF key LIKE '%doordash%' OR key = 'door_dash' THEN RETURN 'doordash'; END IF;
  IF key LIKE '%dollar_general%' THEN RETURN 'dollar_general'; END IF;
  IF key LIKE '%michael_kors%' THEN RETURN 'michael_kors'; END IF;
  IF key LIKE '%panda_express%' THEN RETURN 'panda_express'; END IF;
  IF key LIKE '%capital_one%' THEN RETURN 'capital_one'; END IF;
  IF key LIKE '%wells_fargo%' THEN RETURN 'wells_fargo'; END IF;

  IF key LIKE '%visa%' OR key LIKE '%mastercard%' OR key LIKE '%master_card%' OR key LIKE '%discover%'
     OR key LIKE '%american_express%' OR key = 'amex' THEN
    RETURN 'visa_mastercard_discover';
  END IF;

  IF key LIKE '%robinhood%' THEN RETURN 'robinhood'; END IF;
  IF key LIKE '%kaiser%' THEN RETURN 'kaiser_permanente'; END IF;
  IF key LIKE '%balance_of_nature%' THEN RETURN 'balance_of_nature'; END IF;
  IF key LIKE '%toyota%' THEN RETURN 'toyota'; END IF;
  IF key LIKE '%ford%' THEN RETURN 'ford'; END IF;
  IF key LIKE '%hyundai%' OR key LIKE '%kia%' THEN RETURN 'hyundai_kia'; END IF;
  IF key LIKE '%nissan%' THEN RETURN 'nissan'; END IF;
  IF key LIKE '%google_play%' OR key = 'google' THEN RETURN 'google_play'; END IF;
  IF key LIKE '%facebook%' OR key = 'meta' THEN RETURN 'facebook'; END IF;
  IF key LIKE '%tinder%' THEN RETURN 'tinder'; END IF;
  IF key LIKE '%siriusxm%' OR key LIKE '%sirius_xm%' THEN RETURN 'siriusxm'; END IF;
  IF key LIKE '%new_york_times%' OR key = 'nyt' THEN RETURN 'new_york_times'; END IF;
  IF key LIKE '%los_angeles_times%' OR key LIKE '%la_times%' THEN RETURN 'los_angeles_times'; END IF;
  IF key LIKE '%justplay%' OR key = 'just_play' THEN RETURN 'justplay'; END IF;

  RETURN key;
END;
$$;

CREATE OR REPLACE FUNCTION public.queue_new_settlement_notifications_v1(
  p_claim_id TEXT,
  p_trigger TEXT DEFAULT 'manual'
)
RETURNS TABLE (
  queued_count BIGINT,
  eligible_count BIGINT,
  skipped_count BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_claim_title TEXT;
  v_claim_amount_label TEXT;
  v_claim_brand TEXT;
  v_claim_status TEXT;
  v_queued BIGINT := 0;
  v_eligible BIGINT := 0;
BEGIN
  SELECT c.title, c.amount_label, c.brand, c.status
  INTO v_claim_title, v_claim_amount_label, v_claim_brand, v_claim_status
  FROM public.claim_catalog c
  WHERE c.claim_id = p_claim_id;

  IF v_claim_title IS NULL THEN
    RETURN QUERY SELECT 0::BIGINT, 0::BIGINT, 0::BIGINT;
    RETURN;
  END IF;

  IF coalesce(v_claim_status, '') NOT IN ('open', 'closing') THEN
    RETURN QUERY SELECT 0::BIGINT, 0::BIGINT, 0::BIGINT;
    RETURN;
  END IF;

  WITH claim_brand_keys AS (
    SELECT DISTINCT public.map_claim_brand_alias_to_brand_key_v1(ca.alias_value) AS brand_key
    FROM public.claim_aliases ca
    WHERE ca.claim_id = p_claim_id
      AND ca.alias_type = 'brand'
      AND ca.is_active = TRUE
    UNION
    SELECT public.map_claim_brand_alias_to_brand_key_v1(v_claim_brand)
  ),
  eligible_users AS (
    SELECT DISTINCT ubp.user_id
    FROM public.user_brand_preferences ubp
    JOIN claim_brand_keys cbk
      ON cbk.brand_key = public.normalize_brand_key_v1(ubp.brand_key)
    JOIN public.user_push_subscriptions ups
      ON ups.user_id = ubp.user_id
     AND ups.status = 'active'
    LEFT JOIN public.user_notification_preferences unp
      ON unp.user_id = ubp.user_id
    WHERE coalesce(unp.new_settlement_enabled, TRUE) = TRUE
  ),
  inserted AS (
    INSERT INTO public.settlement_notification_outbox (
      notification_type,
      user_id,
      claim_id,
      dedupe_key,
      title,
      body,
      deep_link,
      payload
    )
    SELECT
      'new_settlement',
      eu.user_id,
      p_claim_id,
      concat('new_settlement:', eu.user_id::TEXT, ':', p_claim_id),
      concat('New settlement: ', v_claim_title),
      CASE
        WHEN coalesce(v_claim_amount_label, '') <> '' THEN concat('You may qualify. ', v_claim_amount_label)
        ELSE 'You may qualify.'
      END,
      concat('claimly://claim/', p_claim_id),
      jsonb_build_object(
        'claim_id', p_claim_id,
        'trigger', coalesce(nullif(trim(p_trigger), ''), 'manual'),
        'brand', v_claim_brand,
        'title', v_claim_title,
        'amount_label', v_claim_amount_label
      )
    FROM eligible_users eu
    ON CONFLICT (dedupe_key) DO NOTHING
    RETURNING user_id
  )
  SELECT
    (SELECT count(*)::BIGINT FROM inserted),
    (SELECT count(*)::BIGINT FROM eligible_users)
  INTO v_queued, v_eligible;

  RETURN QUERY
  SELECT
    v_queued,
    v_eligible,
    GREATEST(v_eligible - v_queued, 0);
END;
$$;

REVOKE ALL ON FUNCTION public.queue_new_settlement_notifications_v1(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.queue_new_settlement_notifications_v1(TEXT, TEXT) TO service_role;

CREATE OR REPLACE VIEW public.ops_new_settlement_notifications_daily_v1 AS
SELECT
  DATE_TRUNC('day', o.created_at)::DATE AS day,
  o.claim_id,
  COUNT(*)::BIGINT AS notifications_created,
  COUNT(*) FILTER (WHERE o.status = 'sent')::BIGINT AS notifications_sent,
  COUNT(*) FILTER (WHERE o.status = 'failed')::BIGINT AS notifications_failed,
  COUNT(*) FILTER (WHERE o.status = 'skipped')::BIGINT AS notifications_skipped,
  COALESCE(
    ROUND(
      (COUNT(*) FILTER (WHERE o.status = 'sent'))::NUMERIC
      / NULLIF(COUNT(*)::NUMERIC, 0),
      5
    ),
    0
  ) AS sent_rate
FROM public.settlement_notification_outbox o
GROUP BY 1, 2;

COMMENT ON VIEW public.ops_new_settlement_notifications_daily_v1 IS
  'Daily new-settlement notification funnel from outbox (created/sent/failed/skipped).';

COMMENT ON TABLE public.user_brand_preferences IS
  'Server-side user brand keys used to match new settlement announcements.';
COMMENT ON TABLE public.user_push_subscriptions IS
  'Per-user push token subscriptions for settlement and payout notifications.';
COMMENT ON TABLE public.settlement_notification_outbox IS
  'Idempotent outbox for settlement notifications. One dedupe key per user+claim+type.';

COMMIT;
