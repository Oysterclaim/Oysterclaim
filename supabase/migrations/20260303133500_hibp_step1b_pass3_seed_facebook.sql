-- Step 1B pass 3:
-- Promote verified Facebook settlement into claim catalog + HIBP aliases.
-- This creates a canonical track-only claim row backed by an official source.

begin;

insert into public.claim_catalog (
  claim_id,
  country_code,
  brand,
  title,
  status,
  deadline_date,
  amount_label,
  proof_required,
  may_require_notice,
  official_info_url,
  official_claim_url,
  administrator,
  quiz_enabled,
  visibility_mode,
  adapter_test_status,
  mode_default,
  proof_type,
  claim_category,
  discovery_priority,
  quiz_prompt,
  quiz_subtext,
  last_verified_at,
  verified_by
)
values (
  'facebook-user-privacy-settlement-2023-c0f9a8e1',
  'US',
  'Facebook',
  'Facebook User Privacy Settlement (Track)',
  'open',
  null,
  'Filing window closed (track payouts/updates)',
  false,
  true,
  'https://www.facebookuserprivacysettlement.com/',
  'https://www.facebookuserprivacysettlement.com/',
  'Settlement Administrator',
  false,
  'discover_only',
  'untested',
  'track',
  'none',
  'privacy',
  35,
  'Were you a Facebook user in the U.S. between May 24, 2007 and December 22, 2022?',
  'Claim filing deadline (August 25, 2023) has passed; this card is track-only for settlement status and payment updates.',
  timezone('utc', now()),
  'step1b_pass3_manual'
)
on conflict (claim_id) do update
set
  country_code = excluded.country_code,
  brand = excluded.brand,
  title = excluded.title,
  status = excluded.status,
  deadline_date = excluded.deadline_date,
  amount_label = excluded.amount_label,
  proof_required = excluded.proof_required,
  may_require_notice = excluded.may_require_notice,
  official_info_url = excluded.official_info_url,
  official_claim_url = excluded.official_claim_url,
  administrator = excluded.administrator,
  quiz_enabled = excluded.quiz_enabled,
  visibility_mode = excluded.visibility_mode,
  adapter_test_status = excluded.adapter_test_status,
  mode_default = excluded.mode_default,
  proof_type = excluded.proof_type,
  claim_category = excluded.claim_category,
  discovery_priority = excluded.discovery_priority,
  quiz_prompt = excluded.quiz_prompt,
  quiz_subtext = excluded.quiz_subtext,
  last_verified_at = excluded.last_verified_at,
  verified_by = excluded.verified_by,
  updated_at = timezone('utc', now());

with seed_aliases(claim_id, alias_type, alias_value, quality_score, source) as (
  values
    ('facebook-user-privacy-settlement-2023-c0f9a8e1', 'hibp_name', 'facebook', 0.99, 'seed:hibp_step1b_pass3'),
    ('facebook-user-privacy-settlement-2023-c0f9a8e1', 'domain', 'facebook.com', 0.99, 'seed:hibp_step1b_pass3'),
    ('facebook-user-privacy-settlement-2023-c0f9a8e1', 'brand', 'facebook', 0.95, 'seed:hibp_step1b_pass3'),
    ('facebook-user-privacy-settlement-2023-c0f9a8e1', 'domain', 'facebookuserprivacysettlement.com', 0.97, 'seed:hibp_step1b_pass3')
)
insert into public.claim_aliases (
  claim_id,
  alias_type,
  alias_value,
  quality_score,
  source,
  is_active
)
select
  s.claim_id,
  s.alias_type,
  lower(trim(s.alias_value)),
  s.quality_score,
  s.source,
  true
from seed_aliases s
join public.claim_catalog c
  on c.claim_id = s.claim_id
on conflict (claim_id, alias_type, alias_value) do update
set
  quality_score = greatest(public.claim_aliases.quality_score, excluded.quality_score),
  source = excluded.source,
  is_active = true,
  updated_at = timezone('utc', now());

update public.hibp_settlement_backfill_queue
set
  status = 'seeded_aliases',
  candidate_claim_id = 'facebook-user-privacy-settlement-2023-c0f9a8e1',
  notes = 'Step1B pass3: seeded track-only claim row + HIBP aliases (facebook/facebook.com). Filing deadline remains closed; track updates only.',
  updated_at = timezone('utc', now())
where hibp_name = 'Facebook'
  and hibp_rank_by_pwn = 7;

commit;
