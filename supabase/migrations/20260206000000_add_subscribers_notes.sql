-- Add missing notes column used by the subscribe edge function

ALTER TABLE IF EXISTS public.subscribers
  ADD COLUMN IF NOT EXISTS notes text;
-- Refresh PostgREST schema cache (Supabase)
NOTIFY pgrst, 'reload schema';
