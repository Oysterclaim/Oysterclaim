-- US-First Revamp: Clear Canadian scrape sources and settlements; add country_code; insert US source stack.
-- Run after existing migrations. Claim_items CASCADE when settlements are deleted.

-- 1) Add country_code to scrape_sources (for US now, CA later)
ALTER TABLE public.scrape_sources
  ADD COLUMN IF NOT EXISTS country_code TEXT DEFAULT 'US' CHECK (country_code IN ('US', 'CA'));
-- 2) Add country_code to settlements (nullable for backward compat; new rows set by scraper)
ALTER TABLE public.settlements
  ADD COLUMN IF NOT EXISTS country_code TEXT CHECK (country_code IN ('US', 'CA'));
-- 3) Delete all settlements (Canadian-sourced). Cascades to claim_items.
DELETE FROM public.settlements;
-- 4) Delete all scrape sources (current set is Canada-focused). US-only stack inserted below.
DELETE FROM public.scrape_sources;
-- 5) Re-create unique constraint on url if needed (some DBs may have dropped it)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'scrape_sources_url_key'
  ) THEN
    ALTER TABLE public.scrape_sources ADD CONSTRAINT scrape_sources_url_key UNIQUE (url);
  END IF;
END $$;
-- 6) Ensure priority and scrape_type exist
ALTER TABLE public.scrape_sources ADD COLUMN IF NOT EXISTS priority INTEGER DEFAULT 5;
ALTER TABLE public.scrape_sources ADD COLUMN IF NOT EXISTS scrape_type TEXT DEFAULT 'list';
ALTER TABLE public.scrape_sources DROP CONSTRAINT IF EXISTS scrape_sources_scrape_type_check;
ALTER TABLE public.scrape_sources
  ADD CONSTRAINT scrape_sources_scrape_type_check
  CHECK (scrape_type IN ('list', 'detail', 'both', 'two_phase', 'reddit', 'aggregator'));
-- 7) US source stack — Tier 1 (official settlement admins) + Tier 2 (discovery/ranking)
-- Priority: 1 = highest (Tier 1), 2 = Tier 2 discovery. Build admin-specific adapters per source.
INSERT INTO public.scrape_sources (name, url, country_code, scrape_type, is_active, scrape_frequency, priority) VALUES
  -- Tier 1 — MUST-INGEST (official settlement admins)
  ('Kroll Settlement Administration', 'https://www.kroll.com/en/settlement-administration-cases', 'US', 'list', true, 'daily', 1),
  ('Angeion Group Case List', 'https://www.angeiongroup.com/case-list', 'US', 'list', true, 'daily', 1),
  ('JND Legal Administration Cases', 'https://www.jndla.com/cases', 'US', 'list', true, 'daily', 1),
  ('Epiq Class Action Administration', 'https://www.epiqglobal.com/en-us/services/class-action-mass-tort/class-action-administration', 'US', 'list', true, 'daily', 1),
  ('Verita Global Settlements', 'https://veritaglobal.com/settlements/', 'US', 'list', true, 'daily', 1),
  -- Tier 2 — DISCOVERY + RANKING (use for quality score; link to official site)
  ('ClassAction.org Settlements', 'https://www.classaction.org/settlements', 'US', 'aggregator', true, 'daily', 2),
  ('Consumer Action Open Lawsuits', 'https://www.consumer-action.org/lawsuits/by-status/open', 'US', 'list', true, 'daily', 2)
ON CONFLICT (url) DO UPDATE SET
  name = EXCLUDED.name,
  country_code = EXCLUDED.country_code,
  scrape_type = EXCLUDED.scrape_type,
  is_active = EXCLUDED.is_active,
  scrape_frequency = EXCLUDED.scrape_frequency,
  priority = EXCLUDED.priority;
COMMENT ON COLUMN public.scrape_sources.country_code IS 'US or CA. Enables multi-geography; US-first.';
COMMENT ON COLUMN public.settlements.country_code IS 'US or CA. Set by scraper from source.';
