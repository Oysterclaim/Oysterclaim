-- Harden public RLS policies
--
-- Fixes critical issues where policies using `USING (true)` or token-existence checks
-- unintentionally exposed PII and allowed broad access.

DO $$
BEGIN
  -- =========================
  -- Subscribers: edge-function-only
  -- =========================
  IF to_regclass('public.subscribers') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Users can insert their own subscription" ON public.subscribers';
    EXECUTE 'DROP POLICY IF EXISTS "Users can view their own subscription" ON public.subscribers';
    EXECUTE 'DROP POLICY IF EXISTS "Users can update their own subscription by email" ON public.subscribers';
  END IF;

  -- =========================
  -- Filing requests: remove public token-read policy
  -- =========================
  IF to_regclass('public.filing_requests') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Allow read by tracking token" ON public.filing_requests';

    -- Ensure authenticated has UPDATE privilege (RLS will restrict to admins)
    EXECUTE 'GRANT UPDATE ON public.filing_requests TO authenticated';

    IF to_regclass('public.user_roles') IS NOT NULL THEN
      EXECUTE 'DROP POLICY IF EXISTS "Admins can view all filing_requests" ON public.filing_requests';
      EXECUTE '
        CREATE POLICY "Admins can view all filing_requests"
        ON public.filing_requests FOR SELECT
        TO authenticated
        USING (
          EXISTS (
            SELECT 1 FROM public.user_roles
            WHERE user_id = auth.uid()
            AND role = ''admin''
          )
        )
      ';

      EXECUTE 'DROP POLICY IF EXISTS "Admins can update filing_requests" ON public.filing_requests';
      EXECUTE '
        CREATE POLICY "Admins can update filing_requests"
        ON public.filing_requests FOR UPDATE
        TO authenticated
        USING (
          EXISTS (
            SELECT 1 FROM public.user_roles
            WHERE user_id = auth.uid()
            AND role = ''admin''
          )
        )
        WITH CHECK (
          EXISTS (
            SELECT 1 FROM public.user_roles
            WHERE user_id = auth.uid()
            AND role = ''admin''
          )
        )
      ';
    END IF;
  END IF;

  -- =========================
  -- Claim items: remove token-existence read/insert policies
  -- =========================
  IF to_regclass('public.claim_items') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Users can view claim items for their filing requests" ON public.claim_items';
    EXECUTE 'DROP POLICY IF EXISTS "Users can insert claim items for their filing requests" ON public.claim_items';

    IF to_regclass('public.user_roles') IS NOT NULL THEN
      EXECUTE 'DROP POLICY IF EXISTS "Admins can view claim_items" ON public.claim_items';
      EXECUTE '
        CREATE POLICY "Admins can view claim_items"
        ON public.claim_items FOR SELECT
        TO authenticated
        USING (
          EXISTS (
            SELECT 1 FROM public.user_roles
            WHERE user_id = auth.uid()
            AND role = ''admin''
          )
        )
      ';
    END IF;
  END IF;
END $$;
