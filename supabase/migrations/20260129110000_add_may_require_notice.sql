-- Add may_require_notice for data incident/pixel settlements (class = people who were mailed/emailed notice)
ALTER TABLE public.settlements
  ADD COLUMN IF NOT EXISTS may_require_notice BOOLEAN DEFAULT false;
COMMENT ON COLUMN public.settlements.may_require_notice IS 'True if class may be defined as individuals who received notice (e.g. mailed/emailed); check notice language before tagging no-doc.';
