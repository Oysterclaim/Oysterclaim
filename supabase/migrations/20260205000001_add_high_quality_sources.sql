-- Add High-Quality Settlement Sources
-- Phase 1: Foundation - Add missing critical sources

-- STEP 1: Add columns if they don't exist (MUST be done before INSERT)
-- Add priority column (for source ranking)
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
    AND table_name = 'scrape_sources' 
    AND column_name = 'priority'
  ) THEN
    ALTER TABLE public.scrape_sources ADD COLUMN priority INTEGER DEFAULT 5;
  END IF;
END $$;
-- Add scrape_type column if it doesn't exist
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
    AND table_name = 'scrape_sources' 
    AND column_name = 'scrape_type'
  ) THEN
    ALTER TABLE public.scrape_sources ADD COLUMN scrape_type TEXT DEFAULT 'list';
  END IF;
END $$;
-- Update scrape_type constraint to allow 'reddit' and 'aggregator'
ALTER TABLE public.scrape_sources
DROP CONSTRAINT IF EXISTS scrape_sources_scrape_type_check;
ALTER TABLE public.scrape_sources
ADD CONSTRAINT scrape_sources_scrape_type_check
CHECK (scrape_type IN ('list', 'detail', 'both', 'two_phase', 'reddit', 'aggregator'));
-- STEP 2: Add Reddit sources (highest priority - most up-to-date)
INSERT INTO public.scrape_sources (name, url, scrape_type, is_active, scrape_frequency, priority) VALUES
  ('Reddit r/classactionsettlements', 'https://reddit.com/r/classactionsettlements', 'reddit', true, 'daily', 1),
  ('Reddit r/canadianclassactionsettlements', 'https://reddit.com/r/canadianclassactionsettlements', 'reddit', true, 'daily', 1),
  ('UseClassyApp', 'https://useclassyapp.com', 'aggregator', true, 'daily', 1)
ON CONFLICT (url) DO UPDATE SET
  is_active = EXCLUDED.is_active,
  scrape_frequency = EXCLUDED.scrape_frequency,
  priority = COALESCE(EXCLUDED.priority, scrape_sources.priority),
  name = EXCLUDED.name,
  scrape_type = COALESCE(EXCLUDED.scrape_type, scrape_sources.scrape_type);
-- STEP 3: Update existing high-quality source priorities
UPDATE public.scrape_sources 
SET priority = 1 
WHERE (name = 'Consumer Law Group' OR url LIKE '%clg.org%')
AND priority IS DISTINCT FROM 1;
-- Set lower priority for generic sources
UPDATE public.scrape_sources 
SET priority = 3 
WHERE (name LIKE '%Top Class Actions%' OR name LIKE '%Class Action Canada%')
AND priority IS DISTINCT FROM 3;
-- Add comment
DO $$ 
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
    AND table_name = 'scrape_sources' 
    AND column_name = 'priority'
  ) THEN
    COMMENT ON COLUMN public.scrape_sources.priority IS 'Source priority (1=highest, 5=lowest). Higher priority sources are scraped first and more frequently.';
  END IF;
END $$;
