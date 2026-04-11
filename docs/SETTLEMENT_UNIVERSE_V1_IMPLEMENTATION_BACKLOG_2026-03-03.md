# Settlement Universe V1 Implementation Backlog
Date: March 3, 2026  
Owner: Claimly Engineering  
Status: Ready to execute

## 1. Milestone A: Source Foundation
1. Ticket: `DB-A1` create source tables
- Scope: `settlement_sources`, `settlement_source_runs`, `settlement_source_failures`, `settlement_form_health`.
- Acceptance:
  - migration applies cleanly to remote.
  - unique key on (`source_name`, `source_record_key`) enforced.
  - indexes exist for `source_name`, `claim_id`, `fetched_at`.
2. Ticket: `DB-A2` read model view for run summaries
- Scope: daily view aggregated by source and status.
- Acceptance:
  - can query last 7 days with counts and failure ratios.

## 2. Milestone B: Court Connector
1. Ticket: `FN-B1` add `ingest-court-events` function scaffold
- Scope: request auth, pagination, run logging skeleton.
- Acceptance:
  - function deploys and responds to dry-run.
2. Ticket: `FN-B2` implement CourtListener fetch + upsert
- Scope: API call, normalize fields, source upsert, error logging.
- Acceptance:
  - first run writes source records.
  - rerun is idempotent (`skipped` rises, duplicates do not).
3. Ticket: `FN-B3` add run summary output
- Scope: return `fetched/upserted/skipped/failed`.
- Acceptance:
  - metrics match DB run record.

## 3. Milestone C: Regulator Connector
1. Ticket: `FN-C1` add `ingest-regulator-recovery-data` scaffold
- Scope: multi-source entrypoint for FTC and NAAG.
- Acceptance:
  - function deploys and stores run rows.
2. Ticket: `FN-C2` FTC parser path
- Acceptance:
  - at least one FTC sample ingested with source provenance.
3. Ticket: `FN-C3` NAAG parser path
- Acceptance:
  - at least one NAAG sample ingested with source provenance.

## 4. Milestone D: Verification + Routing
1. Ticket: `VER-D1` form health checker runner
- Scope: HTTPS, status, redirect, host-allowlist.
- Acceptance:
  - writes `settlement_form_health` rows.
2. Ticket: `VER-D2` hysteresis routing recompute
- Scope: 2-fail downgrade, 2-pass promote.
- Acceptance:
  - simulated test sequence flips mode as expected.
3. Ticket: `VER-D3` card-state gating integration
- Scope: enforce no `File now` unless verified route + preflight pass.
- Acceptance:
  - no broken-card regression in QA scenario suite.

## 5. Milestone E: Discovery Integration
1. Ticket: `DISC-E1` wire source-backed matches into discovery reads
- Scope: join source provenance and reasons into candidate payload.
- Acceptance:
  - each card shows source-backed reason lines.
2. Ticket: `DISC-E2` metrics instrumentation
- Scope: `supply_coverage`, `verified_form_count`, `broken_file_now_rate`, `upgrade_lift`.
- Acceptance:
  - metrics visible in ops snapshot and alerts.

## 6. Test Matrix
1. Idempotency tests
- rerun same source payload, assert no duplicate source rows.
2. Failure isolation tests
- partial API failure, assert successful records still persist.
3. Security tests
- unauthorized ingest requests rejected.
- malformed source URLs rejected or quarantined.
4. Routing safety tests
- failing form health triggers mode downgrade.
- expired deadline routes to `track_or_wait`.

## 7. Sequence (No Parallel Chaos)
1. `DB-A1` -> `DB-A2`
2. `FN-B1` -> `FN-B2` -> `FN-B3`
3. `FN-C1` -> `FN-C2` -> `FN-C3`
4. `VER-D1` -> `VER-D2` -> `VER-D3`
5. `DISC-E1` -> `DISC-E2`

## 8. Week-1 Exit
Week 1 passes when:
1. Court connector runs daily and idempotently.
2. FTC/NAAG paths ingest at least baseline records.
3. Verification runner writes health rows and routing updates.
4. Daily run summary report is generated and reviewable.
