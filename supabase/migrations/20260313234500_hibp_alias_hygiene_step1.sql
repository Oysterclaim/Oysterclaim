begin;

-- Step 1 HIBP alias hygiene:
-- onboarding-quality HIBP matching should not rely on broad generic aliases.
-- Deactivate the worst noisy rows so they stop contaminating discovery and future ops views.

update public.claim_aliases
set is_active = false
where claim_id = 'zoa-energy-preservatives-8960d047'
  and alias_type in ('keyword', 'merchant', 'brand')
  and lower(alias_value) in (
    'zoa energy',
    'energy',
    'preservatives',
    'preservatives settlement'
  );

update public.claim_aliases
set is_active = false
where claim_id = 'google-play-store-antitrust-0303b989'
  and alias_type in ('keyword', 'merchant', 'brand')
  and lower(alias_value) in (
    'google play',
    'google',
    'store',
    'antitrust',
    'state ag antitrust'
  );

update public.claim_aliases
set is_active = false
where claim_id = 'university-of-southern-california-covid-tuition-ef9b1c49'
  and alias_type in ('keyword', 'merchant', 'brand')
  and lower(alias_value) in (
    'usc',
    'university',
    'southern',
    'california',
    'covid',
    'tuition',
    'remote learning lawsuit'
  );

update public.claim_aliases
set is_active = false
where claim_id = 'first-commonwealth-federal-credit-union-data-breach-c76c3afd'
  and alias_type in ('keyword', 'merchant', 'brand')
  and lower(alias_value) in (
    'first commonwealth fcu',
    'first commonwealth federal credit union',
    'first',
    'commonwealth',
    'credit',
    'federal',
    'union'
  );

comment on table public.claim_aliases is
  'DB-backed claim matching aliases for discovery. HIBP onboarding should rely on exact domains and explicit HIBP names, not broad generic keywords.';

commit;
