-- This migration doesn't change the schema, but serves as a reminder
-- to refresh the PostgREST schema cache after running migrations

-- To refresh the schema cache, run this in Supabase SQL Editor:
-- NOTIFY pgrst, 'reload schema';

-- Or wait 1-2 minutes after running migrations for automatic refresh

-- Verify all columns exist:
DO $$
BEGIN
  -- Check if claim_url column exists
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
    AND table_name = 'settlements' 
    AND column_name = 'claim_url'
  ) THEN
    RAISE EXCEPTION 'claim_url column does not exist in settlements table';
  END IF;

  -- Check if new filter columns exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
    AND table_name = 'settlements' 
    AND column_name = 'category'
  ) THEN
    RAISE EXCEPTION 'category column does not exist - run migration 20260103000000_add_settlement_filter_fields.sql first';
  END IF;

  RAISE NOTICE 'All required columns exist in settlements table';
END $$;
