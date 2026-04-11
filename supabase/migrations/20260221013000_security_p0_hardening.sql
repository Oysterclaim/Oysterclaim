BEGIN;

DO $$
BEGIN
  IF to_regclass('public.app_events') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Public insert app_events" ON public.app_events';
    EXECUTE 'DROP POLICY IF EXISTS "Authenticated insert app_events" ON public.app_events';
    EXECUTE '
      CREATE POLICY "Authenticated insert app_events"
      ON public.app_events
      FOR INSERT
      TO authenticated
      WITH CHECK (auth.uid() IS NOT NULL)
    ';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.validate_adapter_runtime_event_payload()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.payload IS NULL THEN
    NEW.payload := '{}'::jsonb;
  END IF;

  IF pg_column_size(NEW.payload) > 16384 THEN
    RAISE EXCEPTION 'adapter_runtime_events payload too large';
  END IF;

  IF NEW.payload::text ~* '"(value|ssn|account|email_body|full_html|raw_html|full_body|pin|password|passcode|token|secret)"\s*:' THEN
    RAISE EXCEPTION 'adapter_runtime_events payload contains restricted keys';
  END IF;

  IF NEW.url IS NOT NULL THEN
    NEW.url := regexp_replace(NEW.url, '[?#].*$', '');
  END IF;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.adapter_runtime_events') IS NOT NULL THEN
    EXECUTE 'DROP TRIGGER IF EXISTS trg_validate_adapter_runtime_event_payload ON public.adapter_runtime_events';
    EXECUTE '
      CREATE TRIGGER trg_validate_adapter_runtime_event_payload
      BEFORE INSERT OR UPDATE ON public.adapter_runtime_events
      FOR EACH ROW
      EXECUTE FUNCTION public.validate_adapter_runtime_event_payload()
    ';
  END IF;
END $$;

COMMENT ON FUNCTION public.validate_adapter_runtime_event_payload() IS
  'Blocks restricted telemetry payload keys and enforces adapter_runtime_events URL sanitization.';

COMMIT;
