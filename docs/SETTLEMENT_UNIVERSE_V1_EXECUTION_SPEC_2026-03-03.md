# Settlement Universe V1 Execution Spec
Date: March 3, 2026  
Owner: Claimly Product + Engineering  
Status: Execution spec (start now)

## 1. Objective
Build the first production-grade settlement universe so Claimly can discover user opportunities beyond hand-curated catalog limits, while preserving strict no-broken-card safety.

## 2. Definition Of Done (V1)
V1 is complete when all of the following are true:
1. Settlement ingestion runs daily and produces canonical source-backed rows.
2. At least 50 active or trackable US settlements are present with source provenance.
3. At least 30 settlements have manually or automatically verified filing paths.
4. `File now` is only shown for verified healthy routes.
5. Baseline (no inbox) users receive non-zero likely/track matches.
6. Inbox-upgraded users show measurable lift in confirmed and runnable matches.
7. Broken-card rate is effectively zero (target: < 0.5% failed launch attempts).

## 3. Scope
In-scope:
1. Supply-first ingestion foundation (`settlement_sources`, runs, records).
2. Court/regulator connectors (API-first).
3. Manual-first admin-site verification workflow.
4. Form health checking + routing mode assignment.
5. Discovery integration with existing matching and card-state pipeline.

Out-of-scope for V1:
1. Full crawler parity across every administrator ecosystem.
2. Full SKU-level settlement modeling.
3. Fully autonomous adapter generation.

## 4. Product Principles Locked
1. Value first, data later: no mandatory inbox sync to show baseline value.
2. HIBP is secondary evidence, not primary settlement inventory.
3. Canonical source and verification must exist before runnable CTA.
4. Unknown confidence maps to `track_or_wait` or `needs_info`, never silent drop.
5. Every surfaced card must have explainable source and reason trail.

## 5. Source Connector Strategy
Order of implementation (highest ROI first):
1. CourtListener API
- Why first: structured API, stable ingestion contract, broad legal signal.
- Output: case/milestone records that can be mapped to settlements.
2. FTC refund data
- Why second: official consumer refund flows, high trust source.
- Output: regulator recovery opportunities and deadlines.
3. NAAG multistate settlements data
- Why third: broad public enforcement inventory.
- Output: actions that may be track-only or filing-eligible depending on case.
4. Administrator ecosystems (manual-first, then connectors)
- Kroll, Epiq, JND, Angeion, Verita, KSA-hosted forms, etc.
- Why manual-first: layout variability and frequent breakage.
- Output: verified filing links + host rules.
5. Unclaimed property rails (state-first connectors)
- Output: track/recovery channels with jurisdiction constraints.

## 6. Data Model (V1 Additions)
Use existing `claim_catalog` as compatibility surface while introducing supply tables.

1. `settlement_sources`
- `id` uuid pk
- `claim_id` text fk -> `claim_catalog.claim_id`
- `source_class` text check in (`admin_site`, `court`, `regulator`, `manual`, `crawler`)
- `source_name` text (for example `courtlistener`, `ftc`, `naag`, `kroll`)
- `source_url` text not null
- `source_record_key` text not null
- `trust_score` numeric default 0.5
- `fetched_at` timestamptz not null
- `raw_payload` jsonb
- unique (`source_name`, `source_record_key`)

2. `settlement_source_runs`
- `id` uuid pk
- `source_name` text not null
- `trigger_type` text check in (`cron`, `manual`, `backfill`)
- `started_at`, `finished_at` timestamptz
- `status` text check in (`running`, `success`, `partial`, `failed`)
- `fetched_count` int default 0
- `upserted_count` int default 0
- `skipped_count` int default 0
- `failed_count` int default 0
- `error_summary` text

3. `settlement_source_failures`
- `id` uuid pk
- `run_id` uuid fk -> `settlement_source_runs.id`
- `source_record_key` text
- `source_url` text
- `error_code` text
- `error_message` text
- `occurred_at` timestamptz default now()

4. `settlement_form_health`
- `id` uuid pk
- `claim_id` text fk -> `claim_catalog.claim_id`
- `checked_at` timestamptz
- `url` text
- `http_status` int
- `redirect_chain` jsonb
- `is_https` bool
- `is_allowlist_safe` bool
- `is_accessible` bool
- `result` text check in (`pass`, `warn`, `fail`)

## 7. Ingestion Contracts
1. Idempotency:
- Upsert by (`source_name`, `source_record_key`).
- Never duplicate source rows across runs.
2. Provenance:
- Every normalized settlement row must have at least one source link.
3. Confidence:
- `trust_score` is source-derived and bounded [0,1].
4. Fail-safe:
- Partial ingest failures should not block persisted successful records.
5. Explainability:
- Store raw payload for audit and debugging.

## 8. Canonicalization Rules
1. Normalize legal/brand strings, domains, and known aliases.
2. Resolve to existing `claim_id` where possible; otherwise create pending canonical row.
3. Attach source record and timestamp to every alias/form update.
4. Preserve source competition: multiple sources can back one settlement.

## 9. Verification + Routing Rules
1. `file_now_webview`
- verified HTTPS URL, safe redirects, form accessible, preflight complete.
2. `file_now_external`
- official runnable URL exists but WebView path is unsafe/blocked.
3. `needs_info`
- route runnable but required profile or secret missing.
4. `track_or_wait`
- settlement exists but no active verified route.

Automatic downgrade/upgrade hysteresis:
1. Downgrade after 2 consecutive failures.
2. Promote only after 2 consecutive passes.

## 10. Function Plan (V1)
1. `refresh-settlement-universe`
- Orchestrator: kicks connector jobs and logs run summaries.
2. `ingest-court-events`
- Pulls CourtListener API pages, upserts source records.
3. `ingest-regulator-recovery-data`
- FTC + NAAG connector ingestion.
4. `refresh-settlement-forms`
- URL health checks and form status updates.
5. `recompute_runner_profile`
- Sets `adapter/generic/external_only/track_only` based on health.

## 11. Telemetry + SLO
Core metrics:
1. `settlement_universe_size`
2. `verified_form_count`
3. `source_ingest_success_rate`
4. `broken_file_now_rate`
5. `discoverable_users_rate` (non-zero cards without inbox)
6. `inbox_upgrade_lift` (delta confirmed/runnable post upgrade)

Week-1 operating targets:
1. Ingest success rate >= 95%.
2. Broken `File now` rate <= 0.5%.
3. At least 15 manually verified runnable or track-safe rows.

## 12. Execution Plan
### Week 1
1. Create source tables + run/failure logs.
2. Build CourtListener connector (API-first) with idempotent upsert.
3. Build FTC + NAAG basic ingestion paths.
4. Start manual verification queue for top settlements.
5. Ship daily run summary report.

### Week 2
1. Add administrator connector scaffolds (manual-first fallback always available).
2. Add automated form health checks + hysteresis.
3. Wire routing mode recompute and card-state gating.

### Week 3
1. Expand alias graph using new sources.
2. Tune scoring and confidence thresholds with observed outcomes.
3. Integrate inbox upgrade lift analytics into discovery dashboard.

## 13. Risks And Mitigations
1. Admin-site churn breaks scrapers.
- Mitigation: manual verification lane remains source of truth for P0/P1.
2. Source noise creates false positives.
- Mitigation: no runnable CTA without verified route + preflight.
3. Deadline drift.
- Mitigation: daily health and deadline rechecks with downgrade policy.
4. Over-promising payout.
- Mitigation: confidence-bounded display only (`range + proof requirements`).

## 14. Immediate Next 72 Hours
1. Land migration: `settlement_sources`, `settlement_source_runs`, `settlement_source_failures`, `settlement_form_health`.
2. Land `ingest-court-events` function with run logging and pagination support.
3. Land `ingest-regulator-recovery-data` skeleton for FTC + NAAG.
4. Run first ingest + publish summary (`fetched/upserted/skipped/failed`).
5. Add dashboard query/view for daily source run health.

## 15. Exit Criteria To Move Beyond V1
1. Stable daily ingestion for 14 consecutive days.
2. Verified routing coverage sufficient for meaningful pilot conversion.
3. Source quality controls demonstrably prevent broken-card regressions.
