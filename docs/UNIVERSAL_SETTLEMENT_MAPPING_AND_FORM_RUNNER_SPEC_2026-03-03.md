# Universal Settlement Mapping + Form Runner Spec
Date: March 3, 2026
Owner: Claimly Product + Engineering
Status: Build spec (discovery-first, execution-ready)

## 1. Purpose
Define a discovery-first system that:
1. Builds a universal settlement supply graph from official sources.
2. Finds user opportunities with minimal input first (brand usage + email + geography).
3. Upgrades to higher-confidence matches with inbox/receipt evidence.
4. Routes users to safe filing paths with universal prefill and strict safety gates.

## 2. Why this is needed now
Current behavior validates pipeline safety, but not broad discovery outcomes:
1. HIBP ingestion works and writes evidence signals.
2. Candidate safeguards work (no unmapped cards).
3. Coverage is constrained by alias and settlement supply gaps.
4. Real-world test account (`ulofeuduokhai@gmail.com`) had `scanned=7`, `mapped=0`, `matchedSignals=0` on March 3, 2026.

Conclusion:
1. HIBP is useful as secondary evidence and prioritization.
2. HIBP alone is not sufficient for high file-now coverage.
3. Supply-side ingestion (settlement universe) and inbox extraction are primary conversion levers.

## 3. Product rules (non-negotiable)
1. No hard catalog limit for discovery.
2. Every surfaced claim card must map to a canonical settlement row.
3. Unmapped or low-confidence signals never produce a runnable claim card.
4. Value first, data later: no forced inbox/bank sync before delivering baseline discovery value.
5. User always submits; app assists and tracks.
6. Prefill is universal by normalized profile + claim secrets, not catalog-only logic.
7. Sensitive secrets must be encrypted, auditable, retention-bounded.
8. Only verified official filing paths can receive `File now` CTAs.
9. Payout display must be confidence-bounded (`range + confidence + required proof`), never unconditional "$X owed."

## 4. Target user experience
1. Quick-win onboarding (no deep permissions):
- user picks brands used in last 3-5 years.
- user gives minimal profile (`email`, `country`, `state/province`, `zip/postal`).
- app immediately shows likely opportunities with confidence labels.
2. No-data hook:
- app surfaces public-rule matches (`likely` / `track_or_wait`) that do not require notice ID.
3. Upgrade prompt:
- app offers inbox deep scan only after baseline value is shown.
- copy explains incremental unlock (for example, "Unlock notice-based claims and higher payouts").
4. Claim card states:
- `file_now_webview`
- `file_now_external`
- `needs_info`
- `track_or_wait`
5. For notice/PIN claims, app auto-extracts from Gmail first; asks user only if extraction fails.

## 5. Core architecture (end-to-end)
1. Settlement universe ingestion (supply-first):
- settlement admin ecosystems (Kroll, Epiq, JND, Angeion, Verita, etc.).
- court-linked sources and dockets (CourtListener integration).
- regulator sources (NAAG multistate actions, FTC refund programs).
- unclaimed property rails (state programs and aggregators such as MissingMoney/NAUPA paths).
2. Settlement normalization:
- canonical settlement graph independent of mobile catalog.
3. Evidence ingest (user-side):
- minimal inputs (brand picker + email + region).
- HIBP breach rows (secondary signal).
- Gmail mined entities (notices, claim IDs, PINs, sender domains, receipts).
- optional notification and upload signals.
4. Matching engine:
- multi-stage scoring from low-friction evidence to high-confidence proof.
5. Form acquisition + verification:
- resolve entrypoints, constraints, host allowlists, deadline windows.
6. Filing router:
- choose WebView, external browser, missing-info, or track-only.
7. Prefill engine:
- universal profile + claim secrets + adapter/generic fallback.

## 6. Data model additions
Add or extend backend tables (or equivalent materialized views).

1. `settlement_registry`
- canonical settlement metadata and eligibility windows.

2. `settlement_aliases`
- aliases from brands, legal names, domains, senders, HIBP names, synonyms.

3. `settlement_forms`
- verified filing channels (`web`, `pdf`, `mail`) + host and health metadata.

4. `settlement_form_verifications`
- manual/automated verification logs, outcomes, recheck schedules.

5. `settlement_form_artifacts`
- official docs (FAQ, court orders, instructions, status lookup links).

6. `settlement_sources`
- `id`, `settlement_id`, `source_class` (`admin_site`, `court`, `regulator`, `manual`, `crawler`)
- `source_name` (`kroll`, `epiq`, `courtlistener`, `naag`, `ftc`, `state_up`)
- `source_url`, `source_record_key`, `fetched_at`, `trust_score`

7. `settlement_product_scopes`
- `settlement_id`, `scope_type` (`brand`, `merchant`, `product_family`, `sku`, `service`)
- `scope_value`, `effective_start`, `effective_end`, `region_scope`
- note: SKU-level optional; start with brand/product-family and expand by ROI.

8. `user_evidence_signals`
- unified user signal log (`hibp_breach`, `brand_selected`, `gmail_notice`, `gmail_receipt`, `manual_answer`, `notification_event`).

9. `user_eligibility_answers`
- `user_id`, `question_key`, `answer_value`, `confidence`, `captured_at`
- supports low-friction attestation questions before deep sync.

10. `user_claim_secrets`
- encrypted notice IDs, PINs, claim IDs, scoped and retention-bounded.

11. `user_settlement_matches`
- one current row per (`user_id`, `settlement_id`) with score, tier, reasons, match version.

12. `settlement_runner_profiles`
- routing modes and required field/secret inventory.

## 7. Matching logic: minimal-input -> high-confidence
1. Stage A (`lite discovery`):
- inputs: brand picks + region + email domain context.
- outputs: `likely` and `watchlist` only.
- never emit `file_now` from Stage A alone.
2. Stage B (`email-only evidence`):
- inputs: HIBP names/domains + known alias mappings.
- outputs: confidence lift where settlement alias evidence exists.
3. Stage C (`inbox evidence`):
- inputs: settlement notice emails, sender matches, deadlines, claim IDs/PINs.
- outputs: `confirmed` where high-confidence signals exist.
4. Stage D (`secrets + preflight`):
- inputs: required secrets/profile completeness + form health.
- outputs: final card state (`file_now_*`, `needs_info`, `track_or_wait`).
5. Eligibility gating:
- settlement status active/upcoming, filing window valid, geography satisfied.
6. Idempotent write contract:
- upsert current row per (`user_id`, `settlement_id`), stale rows `is_current=false`.

## 8. Form acquisition + verification pipeline
1. Source collection jobs:
- scheduled + on-demand ingestion from admin/court/regulator sources.
2. Validation before `File now`:
- HTTPS only, host allowlist chain valid, eTLD+1 consistency, source provenance retained.
3. Store outcomes in `settlement_forms` + `settlement_form_verifications`.
4. Daily health checks:
- dead links, host drift, TLS/redirect anomalies.
5. Hysteresis:
- downgrade after 2 consecutive failures.
- promote after 2 consecutive passes.
6. If no runnable endpoint:
- keep claim in `track_or_wait`; do not drop.

## 8.1 Source-priority policy
1. Priority 1: active filing inventory from administrator ecosystems.
2. Priority 2: court/regulator event intake (CourtListener, NAAG, FTC).
3. Priority 3: unclaimed property source links and workflows.
4. Priority 4: HIBP as evidence and backfill prioritization, not primary runnable inventory.

## 8.2 Manual-first execution policy (before full crawler completeness)
1. Do not block launch on full crawler coverage.
2. Seed highest-frequency, highest-confidence opportunities manually.
3. Persist QA metadata for each seeded form verification.
4. Ship, measure, then automate failure-heavy source patterns first.

## 9. Runner routing contract
1. `adapter`:
- full adapter flow; preflight pass -> `file_now_webview`; fail -> `needs_info`.
2. `generic`:
- verified start URL in WebView; preflight fail -> `needs_info`.
3. `external_only`:
- official browser flow; missing required secrets -> `needs_info`.
4. `track_only`:
- status/reminders only -> `track_or_wait`.

## 10. Universal prefill + secret governance
1. Unified profile schema and secret schema with explicit scope.
2. Preflight marks each required input as `available`, `missing`, or `prohibited`.
3. Prohibited classes (consent/signature/payment attestations) are never auto-filled.
4. Secrets:
- KMS encryption at rest.
- RBAC-controlled decryption.
- audit logs on read/write.
- retention/deletion rules by secret type.

## 11. API/functions to add or extend
1. `refresh-settlement-universe`
- ingest and normalize administrator/court/regulator sources into registry + forms + aliases.
2. `ingest-court-events`
- CourtListener-driven updates for case milestones and approval state changes.
3. `ingest-regulator-recovery-data`
- NAAG and FTC pipelines into settlement/recovery inventory.
4. `discover-user-claims-lite`
- brand picker + region + email-only discovery pass.
5. `scan-hibp-and-map-settlements`
- HIBP signal ingestion and match lift where aliases exist.
6. `upgrade-user-claims-with-gmail`
- extract notice IDs/PINs/claim IDs/sender evidence; upgrade confidence/state.
7. `recompute_user_settlement_matches`
- idempotent recompute on alias/supply updates.
8. `refresh-settlement-forms`
- form verification and health state updates.
9. `resolve-claim-card-state`
- final routing state computation.

## 12. UI changes
1. Onboarding:
- step 1: brand picker + minimal profile.
- step 2: immediate likely opportunities and trackables.
- step 3: optional inbox upgrade CTA with explicit incremental value.
2. Claims screen source:
- `user_settlement_matches` + `settlement_registry` + runner profile joins.
3. Card CTAs:
- `File now`
- `Open official form`
- `Add missing info`
- `Track and remind me`
4. Dedup:
- one card per (`user_id`, `settlement_id`), universal source suppresses duplicate catalog cards.

## 13. Rollout plan
Phase 1 (1 week):
1. Stand up settlement-universe ingestion foundation (sources + registry + forms).
2. Add lite discovery (brand picker + region + email baseline).
3. Keep strict no-broken-card safety boundary.

Phase 2 (1-2 weeks):
1. Enable universal cards with verified routing states.
2. Add source health monitoring + downgrade/upgrade hysteresis.
3. Add dedup and feature flags for progressive rollout.

Phase 3 (2+ weeks):
1. Turn on inbox upgrade path (notice + receipt extraction).
2. Expand alias graph from mined sender/legal/merchant signals.
3. Promote high-performing generic paths to adapters.

Phase 4 (ongoing):
1. Expand source connectors and state-level recovery channels.
2. Add selective SKU-level modeling where it materially improves precision.

## 14. Acceptance criteria
1. Users get baseline discovery without mandatory inbox sync.
2. No candidate card renders without canonical settlement backing.
3. `File now` appears only when form/source verification and preflight pass.
4. Missing required fields/secrets route to `needs_info`, not broken filing attempts.
5. Unmapped evidence writes signals only; zero broken cards.
6. Duplicate suppression holds across universal + catalog sources.
7. Secret access is encrypted and auditable.
8. Source ingestion freshness and form health metrics are observable.

## 15. Test plan (must-have)
1. Unit tests:
- alias normalization/scoring.
- stage-based confidence transitions.
- card-state resolution.
2. Integration tests:
- source ingestion idempotency.
- recompute semantics and dedup behavior.
- form health hysteresis.
3. Security tests:
- secret encryption/decryption permissions.
- host-allowlist and redirect-chain enforcement.
- malicious source poisoning rejection.
4. E2E tests:
- minimal-input user gets likely/track results.
- inbox-upgraded user gets confidence/routing upgrades.
- expired or broken forms correctly downgrade.

## 16. Immediate next build (implementation order)
1. Add `settlement_sources` + ingestion jobs for administrator/court/regulator sources.
2. Implement `discover-user-claims-lite` with brand picker + region scoring.
3. Wire claim cards to universal matches and routing contract.
4. Keep HIBP ingest as secondary signal and queue/backfill prioritizer.
5. Add inbox upgrade extraction for notices and claim secrets.
6. Add daily form verifier and route hysteresis.
7. Add discovery telemetry (`supply coverage`, `match confidence`, `upgrade lift`, `file-now rate`).

## 17. Notes for current test account
For `ulofeuduokhai@gmail.com` on March 3, 2026:
1. HIBP scan is functioning.
2. `mapped=0` indicates supply/alias coverage gap, not runner failure.
3. Primary short-term lift is settlement supply ingestion + alias expansion, then inbox upgrade.
4. This spec treats HIBP as supporting evidence, not primary file-now discovery inventory.
