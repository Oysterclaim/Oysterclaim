-- Adds canonical URL key columns + trigger-based normalization for better de-duplication.
-- This does NOT delete existing duplicates. Use DEDUP_SETTLEMENTS_BY_URL_KEY.sql to clean up then (optionally) add a UNIQUE index.

-- 1) Canonicalization helper (strip scheme, www, query, fragment, trailing slash; lowercase)
CREATE OR REPLACE FUNCTION public.canonical_url_key(u TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT NULLIF(
    regexp_replace(
      regexp_replace(
        regexp_replace(
          split_part(split_part(lower(trim(u)), '#', 1), '?', 1),
          '^https?://',
          ''
        ),
        '^www\\.',
        ''
      ),
      '/+$',
      ''
    ),
    ''
  );
$$;
-- 2) Add columns for normalized URL keys
ALTER TABLE public.settlements
  ADD COLUMN IF NOT EXISTS info_url_key TEXT,
  ADD COLUMN IF NOT EXISTS claim_submit_url_key TEXT,
  ADD COLUMN IF NOT EXISTS source_url_key TEXT;
-- 3) Trigger to keep keys up-to-date
CREATE OR REPLACE FUNCTION public.set_settlement_url_keys()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.info_url_key := public.canonical_url_key(NEW.info_url);
  NEW.claim_submit_url_key := public.canonical_url_key(NEW.claim_submit_url);
  NEW.source_url_key := public.canonical_url_key(NEW.source_url);
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_set_settlement_url_keys ON public.settlements;
CREATE TRIGGER trg_set_settlement_url_keys
BEFORE INSERT OR UPDATE OF info_url, claim_submit_url, source_url ON public.settlements
FOR EACH ROW
EXECUTE FUNCTION public.set_settlement_url_keys();
-- 4) Backfill existing rows
UPDATE public.settlements
SET
  info_url_key = public.canonical_url_key(info_url),
  claim_submit_url_key = public.canonical_url_key(claim_submit_url),
  source_url_key = public.canonical_url_key(source_url)
WHERE
  info_url_key IS DISTINCT FROM public.canonical_url_key(info_url)
  OR claim_submit_url_key IS DISTINCT FROM public.canonical_url_key(claim_submit_url)
  OR source_url_key IS DISTINCT FROM public.canonical_url_key(source_url);
-- 5) Indexes (non-unique)
CREATE INDEX IF NOT EXISTS idx_settlements_info_url_key ON public.settlements(info_url_key);
CREATE INDEX IF NOT EXISTS idx_settlements_claim_submit_url_key ON public.settlements(claim_submit_url_key);
CREATE INDEX IF NOT EXISTS idx_settlements_source_url_key ON public.settlements(source_url_key);
