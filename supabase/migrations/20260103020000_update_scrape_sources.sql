-- Update scrape sources with better Canadian class action sources
-- These are real sources that publish class action settlements

-- Ensure scrape_sources table exists (in case migrations run out of order)
CREATE TABLE IF NOT EXISTS public.scrape_sources (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  scrape_frequency TEXT DEFAULT 'daily',
  last_scraped_at TIMESTAMP WITH TIME ZONE,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
-- Add unique constraint on URL if it doesn't exist
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'scrape_sources_url_key'
  ) THEN
    ALTER TABLE public.scrape_sources ADD CONSTRAINT scrape_sources_url_key UNIQUE (url);
  END IF;
END $$;
-- Insert/update real Canadian class action sources
INSERT INTO public.scrape_sources (name, url, is_active, scrape_frequency) VALUES
  ('Top Class Actions - Canada', 'https://topclassactions.com/canada/', true, 'daily'),
  ('Class Action Canada', 'https://classactioncanada.ca', true, 'daily'),
  ('Consumer Law Group', 'https://consumerlawgroup.ca/class-actions/', true, 'daily'),
  ('Siskinds Class Actions', 'https://www.siskinds.com/class-actions/', true, 'daily'),
  ('Koskie Minsky Class Actions', 'https://www.kmlaw.ca/class-actions/', true, 'daily'),
  ('Merchant Law Group', 'https://www.merchantlaw.com/class-actions/', true, 'daily'),
  ('CanLII - Class Actions', 'https://www.canlii.org/en/ca/laws/stat/sc-2002-c-6/latest/sc-2002-c-6.html', false, 'weekly')
ON CONFLICT (url) DO UPDATE SET
  is_active = EXCLUDED.is_active,
  scrape_frequency = EXCLUDED.scrape_frequency,
  name = EXCLUDED.name;
-- Note: Some of these URLs may need to be adjusted based on actual site structure
-- You may need to scrape specific pages rather than homepages;
