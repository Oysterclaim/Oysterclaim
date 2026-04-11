-- Fix: allow authenticated (admin-only via RLS) access to subscribers in the admin UI.
--
-- Symptom: PostgREST 403 when admin UI queries public.subscribers.
-- Root cause: missing GRANTs for authenticated role.
--
-- Security: still protected by RLS policies (admin-only).

DO $$
BEGIN
  IF to_regclass('public.subscribers') IS NULL THEN
    RETURN;
  END IF;

  -- Ensure RLS is enabled
  EXECUTE 'ALTER TABLE public.subscribers ENABLE ROW LEVEL SECURITY';

  -- Tighten privileges: no anon access
  EXECUTE 'REVOKE ALL ON public.subscribers FROM anon';

  -- Allow authenticated role to query/delete; RLS will restrict to admins.
  EXECUTE 'GRANT SELECT, DELETE ON public.subscribers TO authenticated';

  -- Recreate admin policies (safe + rerunnable)
  EXECUTE 'DROP POLICY IF EXISTS "Admins can view all subscribers" ON public.subscribers';
  EXECUTE 'DROP POLICY IF EXISTS "Admins can delete subscribers" ON public.subscribers';

  IF to_regprocedure('public.has_role(uuid,public.app_role)') IS NOT NULL THEN
    EXECUTE '
      CREATE POLICY "Admins can view all subscribers"
      ON public.subscribers
      FOR SELECT
      TO authenticated
      USING (public.has_role(auth.uid(), ''admin''::public.app_role))
    ';

    EXECUTE '
      CREATE POLICY "Admins can delete subscribers"
      ON public.subscribers
      FOR DELETE
      TO authenticated
      USING (public.has_role(auth.uid(), ''admin''::public.app_role))
    ';
  ELSIF to_regclass('public.user_roles') IS NOT NULL THEN
    EXECUTE '
      CREATE POLICY "Admins can view all subscribers"
      ON public.subscribers
      FOR SELECT
      TO authenticated
      USING (
        EXISTS (
          SELECT 1
          FROM public.user_roles
          WHERE user_id = auth.uid()
            AND role = ''admin''
        )
      )
    ';

    EXECUTE '
      CREATE POLICY "Admins can delete subscribers"
      ON public.subscribers
      FOR DELETE
      TO authenticated
      USING (
        EXISTS (
          SELECT 1
          FROM public.user_roles
          WHERE user_id = auth.uid()
            AND role = ''admin''
        )
      )
    ';
  END IF;
END $$;
