# Claimly Adaptive Learning System - Full Spec

Version: 1.0  
Date: 2026-02-21  
Status: Target architecture grounded in current implementation

## 0. Implementation Checklist

### 0.1 Foundation

- [x] Publish full adaptive learning architecture doc.
- [x] Add core adaptive database schema migration:
  - `adapter_runtime_events`
  - `adapter_field_stats`
  - `adapter_health_snapshots`
  - `adapter_candidate_patches`
  - `adapter_release_history`
  - `adapter_incidents`
- [x] Add baseline aggregation functions:
  - `refresh_adapter_field_stats`
  - `refresh_adapter_health_snapshots`

### 0.2 Runtime Telemetry (Phase 1)

- [x] Add client telemetry session module with:
  - batched event buffering
  - URL sanitization
  - payload scrubbing
  - retry/persistence buffer
- [x] Wire telemetry into `WebViewRunnerScreen` for:
  - session start/end
  - step detection events
  - prefill debug event mapping to canonical events
  - allowlist blocks
  - captcha/cloudflare signals
  - opened-in-browser fallback
  - submit attestation
  - runtime errors

### 0.3 Next Build Items

- [x] Add cron scheduling for short-cycle aggregation functions.
- [ ] Build guardrail worker:
  - warning/critical detection
  - auto demotion write path
  - incident creation
- [ ] Build candidate patch generator job.
- [ ] Build reviewer UI and release controls (approve/reject/canary/rollback).
- [ ] Add discover mode runtime and draft adapter generation.
- [ ] Add dashboards and alerting for adaptive KPIs.
- [ ] Add unit/integration/E2E coverage from Section 17.

## 1. Purpose

Build an adaptive learning system that keeps Claimly filing quality high, learns from real runs quickly, and de-risks breakages without removing user control of final submission.

The system must:

1. Improve prefill and step guidance reliability continuously.
2. Detect regressions quickly and auto-protect users.
3. Support first-time learning for unknown or weakly-modeled forms.
4. Keep privacy and trust boundaries intact.

## 2. Product Constraints

Non-negotiable constraints:

1. No autonomous final submit.
2. User remains the final actor on official settlement sites.
3. Fee model remains unchanged (no upfront fee collection).
4. Sensitive user data is never stored in telemetry plaintext.

## 3. Current Baseline (Grounded)

Current repo already has:

1. In-app WebView filing flow in `src/screens/WebViewRunnerScreen.tsx`.
2. Adapter-driven steps and prefill actions in `src/lib/adapters/types.ts`.
3. Step detection in `src/lib/webview/step-detector`.
4. Prefill + retry + widget handling in `src/lib/webview/prefill-injector.ts`.
5. Allowlist enforcement in `src/lib/webview/allowlist-enforcer.ts`.
6. Cloudflare/captcha loop handling in `src/screens/WebViewRunnerScreen.tsx`.
7. Debug prefill events emitted from injected script and surfaced in native logs via `CLAIMLY_PREFILL_DEBUG`.

Current gap:

1. Prefill debug signals are logged but not persisted for learning.
2. No adapter runtime quality scoring pipeline.
3. No automated selector ranking from production outcomes.
4. No formal unknown-claim discover mode to bootstrap adapters from first runs.

## 4. Scope

### 4.1 In Scope

1. Runtime telemetry capture from WebView sessions.
2. Aggregation into field-level and adapter-level quality metrics.
3. Guardrail actions (auto demotion to safer mode, incident creation).
4. Candidate patch generation for adapter improvements.
5. Human-in-the-loop approval and rollout controls.
6. Unknown claim discover mode and draft adapter generation.

### 4.2 Out of Scope

1. Full autonomous filing/submit bot.
2. Auto-promoting machine patches directly to production.
3. OCR-heavy or full-document AI parsing in v1.

## 5. System Overview

End-to-end control loop:

1. User runs claim form in WebView.
2. Runtime emits structured events (step/prefill/allowlist/captcha/outcome).
3. Events are written to `adapter_runtime_events`.
4. Short-cycle jobs compute `adapter_field_stats` + adapter health scores.
5. Guardrails auto-demote risky flows and open incidents.
6. Patch engine proposes selector/url/match updates.
7. Reviewer approves or rejects patch candidates.
8. Release pipeline canary-rolls approved adapter updates.
9. Metrics monitor uplift/regression and trigger rollback if needed.

## 6. Learning Loops

### 6.1 Loop A: Immediate Runtime Loop (seconds)

Goal: maximize success in current session.

Actions:

1. Try ranked selector targets in order.
2. Run retries for delayed/SPA forms.
3. Use field-type-specific fallback logic for country/region/custom widgets.
4. Detect blocked navigation/captcha loops and offer safe fallback.
5. Emit detailed events for every hit/miss/fallback decision.

Output:

1. Better same-session completion chance.
2. Fine-grained telemetry for downstream learning.

### 6.2 Loop B: Short-Cycle Learning (minutes to hours)

Goal: turn telemetry into stable runtime improvements.

Actions:

1. Aggregate event outcomes by claim/version/step/field/selector/domain.
2. Recompute selector success rates with confidence thresholds.
3. Re-rank selector priority for each field.
4. Flag claims crossing warning/critical health thresholds.
5. Auto-demote risky claims from guided flow to safer track/discover mode.

Output:

1. Improved defaults for next sessions.
2. Fast reduction in repeated misses.

### 6.3 Loop C: Daily Ops Loop (human-in-the-loop)

Goal: durable adapter upgrades.

Actions:

1. Generate candidate adapter patches with expected uplift.
2. Surface diff, confidence, impacted users, and risk notes.
3. Reviewer approves/rejects.
4. Controlled rollout (canary -> broader -> full).
5. Automatic rollback on metric regression.

Output:

1. High-confidence adapter improvements with governance.

## 7. Telemetry Spec

## 7.1 Runtime Event Table

Table: `adapter_runtime_events`

Columns:

1. `id uuid primary key default gen_random_uuid()`
2. `created_at timestamptz not null default now()`
3. `user_id uuid null references auth.users(id) on delete set null`
4. `session_id text not null`
5. `claim_id text not null`
6. `adapter_version text not null`
7. `event_name text not null`
8. `step_id text null`
9. `url text null` (sanitized, see privacy rules)
10. `host text null`
11. `payload jsonb not null default '{}'::jsonb`
12. `app_version text null`
13. `platform text null` (`ios`/`android`/`web`)
14. `market_country text null` (`US`/`CA`/future)

Indexes:

1. `(created_at desc)`
2. `(claim_id, adapter_version, created_at desc)`
3. `(event_name, created_at desc)`
4. `(session_id, created_at asc)`
5. `(host, created_at desc)`

RLS:

1. Insert allowed for authenticated user (`user_id = auth.uid()`).
2. No direct read to client app by default.
3. Service role full access for scoring/ops.

Retention:

1. Hot retention: 180 days.
2. Optional rollup retention: 2 years.

## 7.2 Canonical Event Names

Canonical events used by learning/scoring:

1. `session_started`
2. `session_ended`
3. `step_detected`
4. `step_not_detected`
5. `prefill_target_found`
6. `prefill_target_missing`
7. `prefill_value_applied`
8. `prefill_value_rejected`
9. `prefill_fallback_applied`
10. `prefill_already_present`
11. `allowlist_blocked`
12. `captcha_page_detected`
13. `cloudflare_loop_detected`
14. `opened_in_external_browser`
15. `submit_attested`
16. `run_error`

## 7.3 Mapping from Existing Debug Events

Current debug events from `prefill-injector` map as:

1. `query_pick` -> `prefill_target_found`
2. `target_not_found` -> `prefill_target_missing`
3. `select_match` -> `prefill_value_applied`
4. `custom_match` -> `prefill_value_applied`
5. `select_no_match` -> `prefill_value_rejected`
6. `custom_no_match` -> `prefill_value_rejected`
7. `select_hidden_skip` -> `prefill_value_rejected`
8. `select_weak_match` -> `prefill_value_rejected`
9. `geo_fallback_pick` -> `prefill_fallback_applied`
10. `select_hidden_relaxed_accept` -> `prefill_fallback_applied`
11. `skip_keep_existing` -> `prefill_already_present`
12. `region_values_to_try` -> payload-only diagnostic (not scored directly)

Original debug name is preserved in payload as `debug_event`.

## 7.4 Payload Contract

Example payload shape:

```json
{
  "field_key": "identity.first_name",
  "selector": "input[name=\"first_name\"]",
  "selector_rank": 0,
  "field_kind": "generic",
  "debug_event": "query_pick",
  "attempt_index": 1,
  "step_url_hash": "sha256:...",
  "latency_ms": 143,
  "fallback_strategy": null
}
```

Guidelines:

1. `field_key` must be stable and deterministic per action.
2. `selector` should be stored as text; optionally include `selector_hash`.
3. Never include full field value in payload.
4. Include timings for performance diagnostics.

## 8. Client Runtime Instrumentation

## 8.1 Session Lifecycle

A WebView run creates one `session_id`:

1. Generated when `WebViewRunnerScreen` mounts.
2. Reused for all events in that run.
3. Closed on submit, exit, or fatal error.

Events emitted at:

1. Session start.
2. Every detected step transition.
3. Every prefill debug callback.
4. Allowlist blocks.
5. Captcha/cloudflare loops.
6. Browser fallback action.
7. User submit attestation.
8. Session end with summary.

## 8.2 Event Delivery

1. Primary: batched insert to Supabase every 2-5 seconds or on flush points.
2. Fallback: local buffer in AsyncStorage on network failure.
3. Retry: exponential backoff with jitter.
4. Hard cap: event buffer per session to prevent runaway memory.

## 8.3 URL Sanitization Rules

Before sending URL:

1. Strip query string by default.
2. Strip fragments.
3. Keep host + pathname only.
4. If query needed for debugging, allowlist only known safe keys.

## 8.4 Field Key Derivation

For each prefill action:

1. Use explicit source key if present (`identity.first_name`, `address.country`).
2. Else derive from deterministic tuple:
   - `step_id + action_index + normalized_first_selector`.
3. Persist same key across runs for accurate stats.

## 9. Data Artifacts and Aggregations

## 9.1 Field Stats

Table: `adapter_field_stats`

Primary key:

1. `claim_id`
2. `adapter_version`
3. `host`
4. `step_id`
5. `field_key`
6. `selector`

Columns:

1. `samples_total int not null default 0`
2. `target_found_count int not null default 0`
3. `value_applied_count int not null default 0`
4. `value_rejected_count int not null default 0`
5. `fallback_applied_count int not null default 0`
6. `already_present_count int not null default 0`
7. `submit_attested_sessions int not null default 0`
8. `last_success_at timestamptz null`
9. `last_seen_at timestamptz not null default now()`
10. `selector_rank_suggested int null`
11. `confidence_score numeric(6,5) null`

## 9.2 Adapter Health Snapshot

Table: `adapter_health_snapshots`

Primary use:

1. time-series score tracking per adapter version.
2. threshold checks and incidents.

Columns:

1. `claim_id text`
2. `adapter_version text`
3. `window_start timestamptz`
4. `window_end timestamptz`
5. `score numeric(5,2)`
6. `step_detection_rate numeric(6,5)`
7. `required_prefill_hit_rate numeric(6,5)`
8. `submit_attestation_rate numeric(6,5)`
9. `browser_fallback_rate numeric(6,5)`
10. `allowlist_block_rate numeric(6,5)`
11. `sample_sessions int`

## 9.3 Candidate Patch Queue

Table: `adapter_candidate_patches`

Columns:

1. `id uuid primary key`
2. `created_at timestamptz default now()`
3. `claim_id text not null`
4. `base_adapter_version text not null`
5. `patch_type text not null`
6. `patch_payload jsonb not null`
7. `confidence numeric(6,5) not null`
8. `expected_uplift numeric(6,5) null`
9. `impact_scope jsonb not null default '{}'::jsonb`
10. `status text not null default 'pending'` (`pending`, `approved`, `rejected`, `applied`)
11. `reviewed_by uuid null`
12. `reviewed_at timestamptz null`
13. `review_notes text null`

## 9.4 Release History

Table: `adapter_release_history`

Columns:

1. `id uuid primary key`
2. `claim_id text`
3. `adapter_version text`
4. `release_stage text` (`draft`, `qa`, `canary`, `live`, `rolled_back`)
5. `rollout_percent int`
6. `change_summary jsonb`
7. `triggered_by text`
8. `created_at timestamptz`

## 9.5 Incident Queue

Table: `adapter_incidents`

Columns:

1. `id uuid primary key`
2. `claim_id text`
3. `adapter_version text`
4. `severity text` (`warning`, `critical`)
5. `reason text`
6. `metric_snapshot jsonb`
7. `status text` (`open`, `acknowledged`, `resolved`)
8. `created_at timestamptz`
9. `resolved_at timestamptz null`

## 10. Scoring Model

Score range: 0 to 100.

Weighted formula:

1. 30% step detection success.
2. 30% required-field prefill success.
3. 20% submit attestation after WebView open.
4. 10% low allowlist block rate.
5. 10% low forced browser fallback rate.

Smoothing and confidence:

1. Minimum session sample threshold before score is actionable (default: 30).
2. Bayesian/Wilson smoothing for sparse selectors.
3. Domain-specific weighting when one claim uses multiple hosts.

Thresholds:

1. `Healthy`: > 65
2. `Warning`: 45 to 65
3. `Critical`: < 45 or submit-attestation drop > 30% week-over-week

## 11. Guardrails and Automated Actions

On warning:

1. Create review task.
2. Increase telemetry sampling.
3. Keep flow live unless trend worsens.

On critical:

1. Auto-demote claim mode from `guided_webview` to `track_only` or `discover_only`.
2. Open incident in `adapter_incidents`.
3. Notify operations channel.
4. Preserve user trust with explicit in-app fallback messaging.

On recovery:

1. Require sustained healthy window before re-promoting guided mode.

## 12. Unknown Claim Discover Mode

## 12.1 Purpose

Allow first-run learning for claims without strong adapter coverage.

## 12.2 Behavior

1. Load official claim URL in WebView with allowlist safety.
2. Run generic prefill for common fields only:
   - identity name
   - email
   - phone
   - address basics
3. Capture structural telemetry:
   - field candidates
   - labels
   - control type
   - URL/step transitions
4. Provide optional "tap-to-teach":
   - user marks a missed field meaning (for example `claim_id`, `vin_last7`).
5. Generate draft adapter candidate from captured run.

## 12.3 Discover Mode Constraints

1. No final submit automation.
2. No live promotion without review.
3. No raw sensitive value storage.

## 12.4 Snapshot Strategy

Support two snapshot classes:

1. Structural snapshot (default):
   - DOM metadata only (selectors, labels, types, visibility, order).
   - No input values.
2. Visual snapshot (optional, explicit):
   - image snapshot with local redaction pass before upload.
   - gated by policy and consent.

Default rollout should start with structural snapshots only.

## 13. Candidate Patch Engine

Patch types:

1. Selector reorder.
2. Selector add/remove.
3. Step match URL update.
4. Allowlist prefix/host candidate.
5. Fallback strategy update (custom widget path).

Patch generation rules:

1. Propose only when sufficient evidence exists.
2. Provide confidence and expected impact.
3. Attach representative telemetry examples.
4. Reject dangerous candidates automatically (unknown domains, low-confidence broad selectors).

## 14. Human Review and Release Governance

Review UI requirements:

1. Diff view: old vs candidate adapter.
2. Metrics view: before/after expected impact.
3. Risk view: affected market/country/claims volume.
4. One-click approve/reject with note.
5. Rollback shortcut.

Release gates:

1. `pending` -> `approved` by reviewer.
2. Canary at 5% traffic.
3. Promote to 25%, then 100% if metrics hold.
4. Auto-rollback on regression trigger.

Rollback triggers:

1. submit-attestation drop > 20% during canary.
2. required-field prefill hit drop > 15%.
3. browser fallback spike > 2x baseline.

## 15. Security, Privacy, and Compliance

Data minimization:

1. No plaintext secret/value telemetry.
2. No full email body storage.
3. URL sanitization before persistence.

PII controls:

1. Hash or truncate any accidental free-text diagnostic fields.
2. Block payload keys named `value`, `ssn`, `account`, `email_body`, `full_html`.
3. Run server-side payload validator before insert.

Access controls:

1. RLS enforced on runtime tables.
2. Service role only for scoring jobs and patch generation.
3. Access logs for review and release actions.

Retention:

1. Runtime events: 180 days raw.
2. Aggregates and releases: long-term.
3. Deletion path supports user data request compliance.

## 16. Observability and Dashboards

Required dashboards:

1. Adapter health board by claim/version.
2. Field miss hotspots (top failing selectors).
3. Allowlist/captcha friction monitor.
4. Unknown claim discover pipeline status.
5. Incident queue and mean time to recovery.

Alerts:

1. Critical adapter score drop.
2. Sudden spike in `prefill_target_missing`.
3. Cloudflare loop spikes by host.
4. Canary regression trigger.

## 17. QA and Test Strategy

## 17.1 Unit Tests

1. Event mapping from debug to canonical events.
2. URL sanitization logic.
3. Field-key derivation stability.
4. Scoring math and thresholds.

## 17.2 Integration Tests

1. WebView debug event -> persisted runtime event.
2. Aggregation job output correctness.
3. Guardrail auto demotion behavior.
4. Candidate patch generation output shape.

## 17.3 E2E Tests

1. Guided run with successful prefill and submit attestation.
2. Forced selector failure and fallback behavior.
3. Canary release and rollback simulation.
4. Discover mode run creates draft candidate.

Pre-release gates:

1. TypeScript clean build.
2. Telemetry insert path healthy.
3. Score pipeline stable.
4. Rollback path verified.
5. No auto-promotion bypass.

## 18. Implementation Plan

Phase 1: Instrumentation (v1)

1. Add runtime event client module and session tracking.
2. Persist canonical telemetry to `adapter_runtime_events`.
3. Emit non-prefill events from `WebViewRunnerScreen`.

Phase 2: Aggregation + Scoring (v1.1)

1. Build short-cycle aggregation job.
2. Write `adapter_field_stats` and `adapter_health_snapshots`.
3. Turn on warning/critical guardrail alerts.

Phase 3: Guardrails (v1.2)

1. Implement auto-demotion workflow.
2. Add incident queue and operator notifications.

Phase 4: Candidate Patches + Review (v1.3)

1. Generate `adapter_candidate_patches`.
2. Add reviewer workflow and release history.
3. Canary rollout + rollback automation.

Phase 5: Discover Mode (v1.4)

1. Add unknown-claim structural capture.
2. Add tap-to-teach labels for missed fields.
3. Auto-build draft adapters from discover runs.

## 19. Acceptance Criteria

1. Runtime telemetry coverage for >95% guided sessions.
2. Field-level selector stats available for every live adapter.
3. Auto guardrails demote critical regressions within one scoring cycle.
4. Candidate patches generated with confidence and diff metadata.
5. Reviewer can approve and canary rollout with automatic rollback.
6. Discover mode can generate a draft adapter artifact from first-run data.
7. No sensitive value leakage in telemetry payload audits.

## 20. Open Decisions

1. Minimum sample size per selector before runtime reordering.
2. Confidence threshold for automated selector suppression.
3. Whether visual snapshots are enabled in phase 1 or delayed.
4. Exact demotion target mode (`track_only` vs `discover_only`) by claim type.
5. Whether scoring cadence should be 15-min, hourly, or hybrid.

---

This document is the full adaptive learning source-of-truth for Claimly and should be used as the implementation guide for telemetry, scoring, guardrails, discover mode, and governed adapter evolution.
