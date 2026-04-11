# Breach Intelligence (HIBP) Week 2 Spec
Date: March 1, 2026  
Owner: Claimly Product + Engineering  
Status: Proposed (Week 2 enhancement after base aggressive discovery stability)

Related docs:
1. `docs/CLAIM_DISCOVERY_INTELLIGENCE_SPEC_2026-03-01.md`
2. `docs/AGGRESSIVE_DISCOVERY_SYSTEM_BUILD_DOC_2026-03-01.md`
3. `docs/AGGRESSIVE_DISCOVERY_BUILD_NOW_DECISION_MEMO_2026-03-01.md`

## 1. Goal

Add a breach-intelligence signal to discovery so Claimly can surface additional data-breach claims users may not know about, while preserving trust and precision.

Primary outcomes:
1. Increase discovery coverage for breach-related claims.
2. Keep false positives low through strict tiering.
3. Improve "evidence-backed" explanations on candidate cards.

## 2. Decision Summary

Claimly will integrate Have I Been Pwned (HIBP) as an additional evidence source, not a standalone eligibility decision maker.

Policy:
1. HIBP hit alone is not enough for `Confirmed`.
2. `Confirmed` requires HIBP + active claim + additional corroboration signal.
3. If corroboration is missing, candidate remains `Likely` or `Watchlist`.

## 3. Scope

In scope (Week 2):
1. Backend-only HIBP lookup by connected Gmail address.
2. Normalized breach exposure storage.
3. Breach-to-claim matching using existing claim catalog + aliases.
4. Scoring integration into `claim_discovery_signals` and candidate recompute.
5. Basic UX evidence line on discovery cards.
6. Telemetry + ops metrics for calibration.

Out of scope (Week 2):
1. Multi-email account expansion.
2. Non-HIBP breach providers.
3. Automatic legal filing from breach signal alone.

## 4. Architecture

## 4.1 Flow
1. User connects Gmail.
2. App triggers backend `breach-intel-scan` function (authenticated, user-scoped).
3. Function calls HIBP API with service key (never from app client).
4. Function normalizes breach entries and upserts user exposures.
5. Matcher maps exposures to active claim catalog entries.
6. Signals are written to `claim_discovery_signals`.
7. Existing recompute job updates `user_claim_candidates`.
8. Claims screen reflects updated tiers and evidence text.

## 4.2 Security Boundary
1. HIBP API key is server secret only.
2. Mobile app never receives or stores HIBP credentials.
3. PII exposure minimized in logs and event payloads.

## 5. Data Model

## 5.1 New Tables
1. `public.breach_sources`
   - `id text pk` (e.g., `hibp`)
   - `display_name text`
   - `enabled boolean`
   - `created_at timestamptz`
2. `public.user_breach_exposures`
   - `user_id uuid`
   - `source_id text`
   - `breach_name text`
   - `breach_domain text null`
   - `breach_date date null`
   - `data_classes text[]`
   - `is_verified boolean default true`
   - `first_seen_at timestamptz`
   - `last_seen_at timestamptz`
   - unique key: `(user_id, source_id, breach_name)`
3. `public.breach_scan_runs`
   - `id uuid pk`
   - `user_id uuid`
   - `source_id text`
   - `status text` (`running|completed|failed|rate_limited`)
   - `error_code text null`
   - `started_at timestamptz`
   - `completed_at timestamptz null`

## 5.2 Matching Strategy
Use existing `claim_aliases` + `claim_catalog`:
1. Map `breach_name` and `breach_domain` to alias tokens.
2. Filter to active/eligible claim windows.
3. Write one normalized signal per candidate claim.

## 5.3 Signal Shape
Signal examples in `claim_discovery_signals`:
1. `signal_type = breach_exposure_match`
2. `signal_source = hibp`
3. payload keys:
   - `breach_name`
   - `breach_date`
   - `breach_domain`
   - `data_classes`
   - `catalog_claim_id`

## 6. Scoring and Tiering

## 6.1 Baseline Weights (initial)
1. HIBP breach exposure match: `+35`
2. Breach date overlaps claim event window: `+10`
3. Breach domain/admin alias exact match: `+10`
4. Existing notice/email corroboration: `+20`
5. Existing purchase/profile corroboration: `+10`
6. Contradiction penalties remain active (region/date/status conflicts).

## 6.2 Tier Rules
1. `Confirmed`:
   - score passes confirmed threshold and
   - has `breach_exposure_match` plus at least one additional corroboration class.
2. `Likely`:
   - breach match present but corroboration incomplete.
3. `Watchlist`:
   - breach match present but active claim or eligibility confidence weak.

## 6.3 Guardrail
Never auto-promote to `Confirmed` from one-source evidence only.

## 7. User Experience

## 7.1 Discovery Card Evidence
Add one concise line:
1. "Evidence: your connected email appears in [BreachName] exposure records."

## 7.2 Clarity Text
For breach-derived cards:
1. "Exposure match improves eligibility confidence, but final eligibility depends on settlement rules."

## 7.3 Action
No new filing shortcut in Week 2. Existing queue + guided WebView flow stays unchanged.

## 8. Telemetry and Ops

Add events:
1. `breach_scan_started`
2. `breach_scan_completed`
3. `breach_scan_failed`
4. `breach_signal_emitted`
5. `breach_candidate_promoted`

Add ops read model:
1. `ops_breach_discovery_daily_v1`
   - runs
   - failures/rate limited
   - exposures discovered
   - candidates influenced
   - tier distribution impact

## 9. Compliance, Privacy, and Vendor Constraints

1. Respect HIBP API usage terms and attribution requirements.
2. Store minimal fields needed for matching/explainability.
3. Include deletion path: deleting account removes breach exposures.
4. Add privacy-policy note for breach-intelligence enrichment.
5. Rate-limit and retry with backoff for provider throttling.

## 10. Rollout Plan (Week 2)

Day 1:
1. Add schema + edge function scaffold.
2. Implement provider client + retries.

Day 2:
1. Exposure normalization + upsert.
2. Alias matching + signal write.

Day 3:
1. Scoring integration and tier guardrails.
2. Add telemetry events.

Day 4:
1. Claims evidence line UI.
2. Ops read model and dashboard query.

Day 5:
1. Beta calibration with 10-30 users.
2. Tune weights from measured false-positive feedback.

## 11. Success Metrics

1. Breach-sourced discovery lift: `+8% to +15%` candidate volume.
2. Confirmed precision does not degrade beyond acceptable beta threshold.
3. Mismatch feedback rate for breach-derived cards remains below target.
4. Median scan latency remains within current discovery budget.

## 12. Risks and Mitigations

1. Risk: false positives from broad breach names.
   - Mitigation: strict corroboration for `Confirmed`.
2. Risk: provider throttling.
   - Mitigation: queued scans + exponential backoff + run status tracking.
3. Risk: legal/user trust concerns.
   - Mitigation: explicit evidence language and no overclaiming.

## 13. Implementation Gate

Ship to all users only if:
1. Beta mismatch rates stay within threshold for two consecutive weeks.
2. Confirmed-tier precision remains stable vs pre-HIBP baseline.
3. No blocking provider reliability issues in daily ops metrics.

## 14. Immediate Next Actions

1. Create migration file set for breach tables and ops view.
2. Implement `supabase/functions/breach-intel-scan`.
3. Extend recompute scoring to ingest `breach_exposure_match`.
4. Add discovery-card evidence line and telemetry hooks.
5. Run staged beta and publish calibration report.
