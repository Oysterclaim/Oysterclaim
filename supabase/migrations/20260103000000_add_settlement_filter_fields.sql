-- Add new fields to settlements table for enhanced filtering
ALTER TABLE public.settlements
  ADD COLUMN IF NOT EXISTS category TEXT,
  ADD COLUMN IF NOT EXISTS proof_required TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS amount_min NUMERIC,
  ADD COLUMN IF NOT EXISTS amount_max NUMERIC;
-- Create index on category for faster filtering
CREATE INDEX IF NOT EXISTS idx_settlements_category ON public.settlements(category);
-- Create index on proof_required for faster filtering
CREATE INDEX IF NOT EXISTS idx_settlements_proof_required ON public.settlements USING GIN(proof_required);
-- Create index on amount range for faster filtering
CREATE INDEX IF NOT EXISTS idx_settlements_amount_min ON public.settlements(amount_min);
CREATE INDEX IF NOT EXISTS idx_settlements_amount_max ON public.settlements(amount_max);
-- Update existing settlements with default category if null
UPDATE public.settlements
SET category = 'Consumer'
WHERE category IS NULL;
-- Add comment for documentation
COMMENT ON COLUMN public.settlements.category IS 'Settlement category: Data breach, Consumer, Retail, Employment, etc.';
COMMENT ON COLUMN public.settlements.proof_required IS 'Array of proof requirements. Empty array means no proof required.';
COMMENT ON COLUMN public.settlements.amount_min IS 'Minimum estimated payout amount in CAD';
COMMENT ON COLUMN public.settlements.amount_max IS 'Maximum estimated payout amount in CAD';
