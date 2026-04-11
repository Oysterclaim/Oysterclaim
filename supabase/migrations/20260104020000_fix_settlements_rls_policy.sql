-- Fix RLS policy to match case-sensitive status values: 'Active', 'Open', 'Closed'
-- The original policy used lowercase 'active' which doesn't match the actual constraint

-- Drop the old policy
DROP POLICY IF EXISTS "Anyone can view active settlements" ON public.settlements;
-- Create new policy with correct case-sensitive status values
CREATE POLICY "Anyone can view active settlements"
ON public.settlements FOR SELECT
USING (status IN ('Active', 'Open'));
-- Also update the admin policy if it exists
DROP POLICY IF EXISTS "Admins can manage settlements" ON public.settlements;
CREATE POLICY "Admins can manage settlements"
ON public.settlements FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid()
    AND role = 'admin'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid()
    AND role = 'admin'
  )
);
