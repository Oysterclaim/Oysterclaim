-- Add/Upgrade Top-Tier Scrape Sources (Canada-focused + high-signal)
-- Goal: prioritize high-quality, frequently-updated sources that surface high-value, high-eligibility settlements.

-- Ensure columns exist (for older DB states)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'scrape_sources' AND column_name = 'priority'
  ) THEN
    ALTER TABLE public.scrape_sources ADD COLUMN priority INTEGER DEFAULT 5;
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'scrape_sources' AND column_name = 'scrape_type'
  ) THEN
    ALTER TABLE public.scrape_sources ADD COLUMN scrape_type TEXT DEFAULT 'list';
  END IF;
END $$;
-- Ensure scrape_type constraint supports our values
ALTER TABLE public.scrape_sources DROP CONSTRAINT IF EXISTS scrape_sources_scrape_type_check;
ALTER TABLE public.scrape_sources
  ADD CONSTRAINT scrape_sources_scrape_type_check
  CHECK (scrape_type IN ('list', 'detail', 'both', 'two_phase', 'reddit', 'aggregator'));
-- Canonicalize known duplicates first (your DB has UNIQUE(name))
UPDATE public.scrape_sources
SET
  url = 'https://classactioncanada.ca',
  scrape_type = 'aggregator',
  is_active = true,
  scrape_frequency = 'daily',
  priority = 2
WHERE name = 'Class Action Canada';
UPDATE public.scrape_sources
SET
  url = 'https://topclassactions.com/canada/',
  scrape_type = 'aggregator',
  is_active = true,
  scrape_frequency = 'daily',
  priority = 2
WHERE name IN ('Top Class Actions (Canada)', 'Top Class Actions - Canada');
UPDATE public.scrape_sources
SET
  url = 'https://clg.org/Class-Action/List-of-Class-Actions',
  scrape_type = 'list',
  is_active = true,
  scrape_frequency = 'daily',
  priority = 1
WHERE name = 'Consumer Law Group';
-- Upsert additional top sources (safe for UNIQUE(name) and UNIQUE(url))
WITH desired_sources(name, url, scrape_type, is_active, scrape_frequency, priority) AS (
  VALUES
    -- Highest-signal realtime
    ('Reddit r/classactionsettlements', 'https://reddit.com/r/classactionsettlements', 'reddit', true, 'daily', 1),
    ('Reddit r/canadianclassactionsettlements', 'https://reddit.com/r/canadianclassactionsettlements', 'reddit', true, 'daily', 1),
    -- Useful “no proof required” style lists (often US, but high-signal for discovery + link validation will protect users)
    ('Reddit r/ClassActionSettlement', 'https://reddit.com/r/ClassActionSettlement', 'reddit', false, 'daily', 4),
    ('Consumer Law Group', 'https://clg.org/Class-Action/List-of-Class-Actions', 'list', true, 'daily', 1),

    -- Strong aggregators / lists (canonical URLs)
    ('Top Class Actions (Canada)', 'https://topclassactions.com/canada/', 'aggregator', true, 'daily', 2),
    ('Class Action Canada', 'https://classactioncanada.ca', 'aggregator', true, 'daily', 2),

    -- Supplemental (still useful but can be noisier)
    ('Canadian Class Actions (Database)', 'https://www.canadianclassactions.ca/', 'list', true, 'weekly', 3),
    ('UseClassyApp', 'https://useclassyapp.com', 'aggregator', true, 'daily', 3)
)
INSERT INTO public.scrape_sources (name, url, scrape_type, is_active, scrape_frequency, priority)
SELECT d.name, d.url, d.scrape_type, d.is_active, d.scrape_frequency, d.priority
FROM desired_sources d
WHERE NOT EXISTS (SELECT 1 FROM public.scrape_sources s WHERE s.url = d.url)
ON CONFLICT ON CONSTRAINT scrape_sources_name_key DO UPDATE SET
  url = EXCLUDED.url,
  scrape_type = COALESCE(EXCLUDED.scrape_type, scrape_sources.scrape_type),
  is_active = EXCLUDED.is_active,
  scrape_frequency = EXCLUDED.scrape_frequency,
  priority = COALESCE(EXCLUDED.priority, scrape_sources.priority);
COMMENT ON COLUMN public.scrape_sources.priority IS 'Source priority (1=highest, 5=lowest). Lower = scraped earlier/more often.';
