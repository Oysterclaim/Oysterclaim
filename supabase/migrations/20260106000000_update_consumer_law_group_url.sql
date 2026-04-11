-- Update the URL for 'Consumer Law Group' to the better structured list page
UPDATE public.scrape_sources
SET url = 'https://clg.org/Class-Action/List-of-Class-Actions'
WHERE name = 'Consumer Law Group';
-- If the source doesn't exist, insert it
INSERT INTO public.scrape_sources (name, url, is_active, scrape_frequency)
SELECT 'Consumer Law Group', 'https://clg.org/Class-Action/List-of-Class-Actions', true, 'weekly'
WHERE NOT EXISTS (
  SELECT 1 FROM public.scrape_sources WHERE name = 'Consumer Law Group'
);
