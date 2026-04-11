begin;

create or replace view public.user_claim_candidate_cards_v1 as
select
  c.user_id,
  c.claim_id,
  c.tier,
  c.eligibility_score,
  c.reasons,
  c.signal_summary,
  c.first_scored_at,
  c.last_evaluated_at,
  cc.brand,
  cc.title,
  cc.country_code,
  cc.eligible_regions,
  cc.status,
  cc.deadline_date,
  cc.amount_max_cents,
  cc.payout_estimate_cents,
  cc.proof_required,
  cc.official_info_url,
  cc.official_claim_url,
  cc.mode_default,
  cc.quiz_enabled,
  cc.visibility_mode,
  cc.claim_category,
  cc.discovery_priority
from public.user_claim_candidates c
join public.claim_catalog cc
  on cc.claim_id = c.claim_id;

grant select on public.user_claim_candidate_cards_v1 to authenticated;

comment on view public.user_claim_candidate_cards_v1 is
  'Joined candidate + claim catalog read model for rendering normalized discovery claim cards without relying on local top-claims hydration.';

commit;
