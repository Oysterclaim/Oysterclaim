BEGIN;

CREATE TABLE IF NOT EXISTS public.user_claim_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid(),
  claim_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'submitted_user',
  source TEXT NOT NULL DEFAULT 'manual_attestation',
  first_submitted_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  last_submitted_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  last_submit_url TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT user_claim_submissions_user_claim_unique UNIQUE (user_id, claim_id),
  CONSTRAINT user_claim_submissions_status_check CHECK (status IN ('submitted_user', 'confirmed', 'paid', 'rejected'))
);

CREATE INDEX IF NOT EXISTS idx_user_claim_submissions_user_id
  ON public.user_claim_submissions (user_id);
CREATE INDEX IF NOT EXISTS idx_user_claim_submissions_claim_id
  ON public.user_claim_submissions (claim_id);
CREATE INDEX IF NOT EXISTS idx_user_claim_submissions_last_submitted_at
  ON public.user_claim_submissions (last_submitted_at DESC);

ALTER TABLE public.user_claim_submissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users read own claim submissions" ON public.user_claim_submissions;
DROP POLICY IF EXISTS "users insert own claim submissions" ON public.user_claim_submissions;
DROP POLICY IF EXISTS "users update own claim submissions" ON public.user_claim_submissions;

CREATE POLICY "users read own claim submissions"
  ON public.user_claim_submissions
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "users insert own claim submissions"
  ON public.user_claim_submissions
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "users update own claim submissions"
  ON public.user_claim_submissions
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.touch_user_claim_submissions_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_user_claim_submissions_updated_at ON public.user_claim_submissions;
CREATE TRIGGER trg_user_claim_submissions_updated_at
BEFORE UPDATE ON public.user_claim_submissions
FOR EACH ROW
EXECUTE FUNCTION public.touch_user_claim_submissions_updated_at();

COMMENT ON TABLE public.user_claim_submissions IS 'User-scoped claim filing submissions (manual attestation + status evolution).';
COMMENT ON COLUMN public.user_claim_submissions.source IS 'Source of submission signal, e.g. webview_overlay or run_screen.';
COMMENT ON COLUMN public.user_claim_submissions.metadata IS 'Non-sensitive tracking metadata (app version, platform, etc).';

COMMIT;

