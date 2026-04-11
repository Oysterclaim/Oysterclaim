-- Claimly: Align filing/claim identifiers to app-facing claim_id slugs (TEXT).
--
-- The older "wealthsimple" schema used UUID settlement IDs:
-- - filing_requests.settlement_ids UUID[]
-- - claim_items.settlement_id UUID (FK to settlements.id)
--
-- The Claimly app uses string claim IDs (e.g. "keurig-kcups-ca") from claim_catalog.claim_id.
-- This migration converts the columns to TEXT so the app can sync filings and send OTP emails.

-- 1) filing_requests.settlement_ids: UUID[] -> TEXT[]
ALTER TABLE public.filing_requests
  ALTER COLUMN settlement_ids TYPE TEXT[] USING settlement_ids::text[];
ALTER TABLE public.filing_requests
  ALTER COLUMN settlement_ids SET DEFAULT '{}'::text[];
-- 2) claim_items.settlement_id: UUID -> TEXT (drop FK to settlements first)
ALTER TABLE public.claim_items
  DROP CONSTRAINT IF EXISTS claim_items_settlement_id_fkey;
ALTER TABLE public.claim_items
  ALTER COLUMN settlement_id TYPE TEXT USING settlement_id::text;
-- Helpful index for claim_id lookups (idempotent).
CREATE INDEX IF NOT EXISTS idx_claim_items_settlement_id_text ON public.claim_items(settlement_id);
