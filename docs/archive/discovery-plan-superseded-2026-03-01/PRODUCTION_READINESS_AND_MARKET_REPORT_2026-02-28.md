# Claimly Native Production Readiness And Market Report
Consolidation note (March 1, 2026): consolidated discovery and rollout planning now lives in `docs/CLAIM_DISCOVERY_UNIFIED_MASTER_PLAN_2026-03-01.md`.
Date: February 28, 2026  
Repo snapshot: local workspace at `c:\Users\Ulofe\Downloads\claimly-native`

## Executive Verdict
Claimly is **ready for controlled beta/internal testing**, but **not ready for full public production launch** yet.

Reason:
1. Core flows are working and compile.
2. Key UX and runner reliability issues were addressed.
3. There are still release blockers in QA, ops, and consistency that can create user trust issues at scale.

## Scope Of This Audit
This report combines:
1. Current codebase inspection.
2. Local validation commands (`tsc`, smoke, audit).
3. Existing project handoff/readiness docs.
4. External market/compliance signals (linked in Sources).

## What Has Been Implemented (Confirmed)
## Product And UX
1. Claim cards show both `ID/No ID` and `Proof/No Proof`.
2. Profile page legal/account links use:
   - `https://tryclaimly.app/privacy`
   - `https://tryclaimly.app/terms`
   - `https://tryclaimly.app/delete-account`
3. Missing-ID flow in `SecretsGateModal` includes:
   - `I have my ID`
   - `I don't have/can't find ID`
   - `Send to admin`
   - `Download claim form`

## Claim Runner Reliability
1. External payout/provider handoff is implemented for known providers (`paypal.com`, `venmo.com`, `cash.app`, etc.) and related URI schemes.
2. Submission auto-detection has been hardened to reduce false positives:
   - URL + title confirmation signal required.
   - Additional navigation/time/stability gating.
3. WebView resilience includes retry/fallback paths and external browser fallback actions.

## Monetization / Launch Mode
1. Stripe is currently disabled by feature flag:
   - `ENABLE_STRIPE = false` in `src/lib/featureFlags.ts`.
2. Gmail OAuth remains enabled.

## Build / Release Plumbing
1. EAS config includes:
   - `preview` internal APK build.
   - `production` AAB build with auto increment.
2. `expo-updates` is configured in `app.config.js`.

## Validation Evidence (Today)
## Passing
1. TypeScript compile:
   - `npx tsc --noEmit` passed.

## Failing
1. Smoke suite:
   - `npm run smoke` failed with one real failure:
   - Mode mismatch for `visa-mastercard-discover-amex-antitrust-illinois-4b7d2f19`
     - claim catalog mode: `track_only`
     - adapter mode: `guided_webview`
2. Dependency audit:
   - `npm audit --omit=dev` reports 1 high severity vulnerability (`minimatch` ReDoS chain).

## Release Ops Gaps
1. No CI workflows found (`.github/workflows` missing).
2. No unit/integration/E2E framework detected (Jest/Vitest/Detox/Playwright absent).

## Readiness Scorecard (0-5)
1. Product UX clarity: **4/5**
2. Core filing flow capability: **4/5**
3. Reliability under real-world variance: **3/5**
4. Data quality and claim consistency: **3/5**
5. Security/privacy/compliance posture: **3/5**
6. Release engineering and QA automation: **2/5**
7. Market readiness and positioning: **3/5**

Overall: **3.1/5** (beta-ready, not broad-production ready).

## Production Blockers (Must Fix Before Public Launch)
## P0
1. Fix smoke failure mode mismatch for Visa/MC/Discover claim.
2. Add a CI gate with at minimum:
   - `npx tsc --noEmit`
   - `npm run smoke`
   - failure on non-zero exit.
3. Resolve/mitigate the high-severity audit finding or document accepted risk and compensating controls.

## P1
1. `ClaimsScreen` currently swallows add-to-queue errors in one path (`catch` is ignored), which can feel like "button did nothing".
2. WebView runner still relies on host allowlists for external payment handoff; unknown domains may still fail.
3. Remove/replace placeholder copy still visible to users:
   - `"PDF filing and miling coming soon."` typo and ambiguous state messaging.

## P2
1. Add crash/error observability (Sentry or equivalent).
2. Add explicit release runbook with go/no-go checklist and rollback steps.

## Tracked Hardening Tasks (Next Sprint)
1. Fix claim/adapters consistency mismatch:
   - Align `visa-mastercard-discover-amex-antitrust-illinois-4b7d2f19` mode in catalog and adapter.
2. Remove silent failures:
   - Show user-facing error when `queue.add()` fails in `ClaimsScreen`.
3. Clean user copy issues:
   - Replace `"PDF filing and miling coming soon."` with final approved copy.
4. Improve payout/provider resilience:
   - Expand external browser handoff host list from real beta telemetry.
5. Add release gates in CI:
   - Require `npx tsc --noEmit` and `npm run smoke` on every merge.
6. Address dependency risk:
   - Resolve or document mitigation for the `npm audit` high vulnerability.
7. Add production observability:
   - Crash reporting + key flow metrics (runner start, submit attestation, provider handoff failures).
8. Add launch runbook:
   - One-page go/no-go and rollback procedure for Play releases.

## Private Metrics Portal Implementation Plan (One By One)
Goal: private metrics at `tryclaimly.app` with strong access control and fast time-to-value.

Step 1. Define v1 metrics contract (no code changes yet)
1. Lock the first KPI set:
   - runner sessions started
   - submit attestations
   - allowlist blocks
   - browser handoff count and rate
   - run errors
   - queue add failures
2. Define date windows and dimensions:
   - last 24h, 7d, 30d
   - by claim, platform, app version.
3. Exit criteria:
   - one agreed KPI dictionary in doc.

### KPI Dictionary V1 (Locked 2026-02-28)
Use windows: `24h`, `7d`, `30d`.  
Dimensions: `claim_id`, `platform`, `app_version`.

| KPI | Source | Formula (windowed) | Alert Threshold | Owner | Breach Action |
| --- | --- | --- | --- | --- | --- |
| runner_sessions_started | `adapter_runtime_events` | `count(distinct session_id where event_name='session_started')` | `< 70%` of prior 7d daily baseline | Eng | Check recent releases, app uptime, and routing regressions. |
| submit_attestation_rate | `adapter_runtime_events` | `distinct sessions with event_name='submit_attested' / runner_sessions_started` | `< 0.65` (7d) | Product + Eng | Inspect top failing claims, review runner errors and allowlist blocks. |
| allowlist_block_rate | `adapter_runtime_events` | `distinct sessions with event_name='allowlist_blocked' / runner_sessions_started` | `> 0.08` (24h) | Eng | Identify top blocked hosts, patch allowlist or provider handoff rules. |
| browser_handoff_rate | `adapter_runtime_events` | `distinct sessions with event_name='opened_in_external_browser' / runner_sessions_started` | `> 0.25` (24h) or sudden spike `> 2x` 7d avg | Eng | Verify host list quality and broken in-webview routes. |
| run_error_rate | `adapter_runtime_events` | `distinct sessions with event_name='run_error' / runner_sessions_started` | `> 0.10` (24h) | Eng | Segment by host/status code/app version and triage top claim breakpoints. |
| user_submitted_claims | `user_claim_submissions` | `count(distinct (user_id, claim_id) where last_submitted_at in window)` | `> 20%` drop vs prior 7d avg | Product Ops | Check top claim friction, support tickets, and UI messaging regressions. |
| queue_add_failure_rate | `app_events` | `count(event_name='queue_add_failed') / count(event_name='queue_add_attempted')` | `> 0.01` (7d) | Eng | Fix add-to-queue error path and release hotfix if needed. |

Notes:
1. `queue_add_failure_rate` requires instrumentation events:
   - `queue_add_attempted`
   - `queue_add_failed`
2. Use the same KPI thresholds in dashboard cards and alert rules.

Step 2. Create read model in Supabase
1. Use existing telemetry tables:
   - `app_events`
   - `adapter_runtime_events`
   - `user_claim_submissions`
   - `adapter_health_snapshots`
2. Add SQL views/materialized views for dashboard reads.
3. Exit criteria:
   - one SQL query returns each KPI under 1s for 30d window.

Step 3. Secure access before UI
1. Add admin-only access checks:
   - authenticated user must exist in `user_roles` with `admin`.
2. Keep an unguessable path only as a convenience layer, not as security.
3. Optional but recommended:
   - Cloudflare Access or equivalent edge auth gate.
4. Exit criteria:
   - non-admin users cannot fetch metrics endpoints.

### Step 3 Implementation Status (Completed 2026-02-28)
1. Added Edge Function endpoint: `supabase/functions/ops-metrics-snapshot/index.ts`.
2. Endpoint requires a valid authenticated user token and calls `public.ops_kpi_snapshot_v1(...)` using that user context.
3. Admin authorization is enforced by SQL (`current_user_is_admin()` inside `ops_kpi_snapshot_v1`), so non-admin users receive `403`.
4. Supported filters:
   - `window`: `24h` | `7d` | `30d`
   - `claim_id`
   - `platform`
   - `app_version`
5. Endpoint can be called from the private web route (unguessable URL optional), but security is role-based, not path-based.
6. Function gateway config added in `supabase/config.toml`:
   - `[functions.ops-metrics-snapshot] verify_jwt = false`
   - Function still validates JWT and admin role in code and SQL before returning data.

Step 4. Build minimal dashboard page
1. Add one private route on `tryclaimly.app` for v1 dashboard.
2. Show only core KPI cards + trend lines + top failing claims table.
3. Add filters:
   - date range
   - platform
   - claim.
4. Exit criteria:
   - page loads reliably and supports daily triage decisions.

### Step 4 Implementation Status (Completed 2026-02-28)
1. Added private static dashboard page:
   - `site/ops-metrics-2f8c9d4a.html`
2. Dashboard includes:
   - KPI snapshot cards
   - daily trend lines (submit attestation rate, run error rate, queue add failure rate)
   - top failing claims table
   - filters for window, claim, platform, app version
3. Dashboard auth/data flow:
   - admin signs in via Supabase auth on the page
   - page calls `ops-metrics-snapshot` Edge Function
   - function enforces admin-only role checks before returning data
4. Supporting updates:
   - `ops-metrics-snapshot` now returns snapshot + daily trends + top failing claims + filter lookup lists
   - `site/README.md` updated with hosting and usage notes

Step 5. Add drilldowns for actionability
1. Click-through from KPI to claim-level detail:
   - claim id
   - error type
   - host/domain
   - app version.
2. Add export CSV for weekly ops review.
3. Exit criteria:
   - you can identify top 3 breakpoints in under 5 minutes.

### Step 5 Implementation Status (Completed 2026-02-28)
1. Added admin-only SQL drilldown RPC:
   - `public.ops_kpi_drilldown_v1(...)`
   - migration: `supabase/migrations/20260228043000_ops_metrics_drilldown_v1.sql`
2. Drilldown rows include:
   - `claim_id`
   - `event_group` (`run_error`, `allowlist_blocked`, `browser_handoff`)
   - `error_type` (reason/source classification)
   - `host`/domain
   - `app_version`
   - `sessions_affected`, `events_count`, `last_seen_at`
3. `ops-metrics-snapshot` now returns drilldown data and lookup lists for the dashboard.
4. Dashboard upgrades in `site/ops-metrics-2f8c9d4a.html`:
   - clickable KPI cards that jump to drilldown with event-group focus
   - drilldown table with claim/error/host/version breakdown
   - CSV export button for weekly ops review

Step 6. Alerting (high ROI, low complexity)
1. Add threshold alerts for:
   - runner error spike
   - handoff failure spike
   - submission attestation drop.
2. Route alerts to email/Slack.
3. Exit criteria:
   - alerts fire in staging test and contain direct dashboard links.

### Step 6 Implementation Status (Completed 2026-02-28)
1. Added Edge Function endpoint: `supabase/functions/ops-metrics-alerts/index.ts`.
2. Added alert dispatch + cooldown history table:
   - migration: `supabase/migrations/20260228070000_ops_metrics_alerting_v1.sql`
   - table: `public.ops_alert_dispatch_log`
3. Added cron schedule:
   - job name: `ops-metrics-alerts-15m`
   - triggers every 15 minutes and calls `ops-metrics-alerts` with service-role auth.
4. Alert rules now implemented in function code:
   - runner error spike (`run_error_rate` 24h > 10%)
   - browser handoff spike (24h > 25% or >2x 7d baseline)
   - submit attestation drop (7d below floor or 24h sharp drop vs 7d baseline)
5. Alerts include direct dashboard URL:
   - default: `https://tryclaimly.app/ops-metrics-2f8c9d4a`
   - configurable by `OPS_METRICS_DASHBOARD_URL`.

Step 7. Hardening and retention
1. Add retention policy and table/index review.
2. Add basic audit logging for dashboard access.
3. Add fallback status page if metrics query path is degraded.
4. Exit criteria:
   - stable weekly operation with no manual SQL dependence.

### Step 7 Implementation Status (Completed 2026-02-28)
1. Added hardening/retention migration:
   - `supabase/migrations/20260228082000_ops_metrics_hardening_retention_v1.sql`
2. Added dashboard access audit table:
   - `public.ops_dashboard_access_log`
   - stores access outcome (`ok`/`unauthorized`/`forbidden`/`error`) and request context
3. Added retention cleanup function + schedule:
   - function: `public.ops_metrics_cleanup_retention_v1(keep_days)`
   - cron job: `ops-metrics-retention-daily` (runs daily at 03:25 UTC)
   - currently cleans old rows in:
     - `ops_alert_dispatch_log`
     - `ops_dashboard_access_log`
4. Added index hardening for main ops query sources:
   - `adapter_runtime_events`
   - `app_events`
   - `user_claim_submissions`
5. Added access-audit writes in:
   - `supabase/functions/ops-metrics-snapshot/index.ts`
6. Added fallback status page:
   - `site/ops-metrics-status-2f8c9d4a.html`
7. Added worker route mapping:
   - `workers/ops-metrics-route.ts`
   - supports:
     - `/ops-metrics-status-2f8c9d4a`
     - `/ops-metrics-status-2f8c9d4a.html`
8. Fallback checks validate expected liveness behavior without admin login:
   - Supabase auth health endpoint (`200`)
   - `ops-metrics-snapshot` unauth response (`401` expected, confirms function reachability)
   - `ops-metrics-alerts` unauth response (`401` expected, confirms function reachability)

### Step 7 Live Deployment Status (2026-02-28)
1. Cloudflare worker `claimly-ops-metrics-route` deployed with route triggers:
   - `tryclaimly.app/ops-metrics-2f8c9d4a*`
   - `tryclaimly.app/ops-metrics-status-2f8c9d4a*`
2. Verified live responses:
   - `https://tryclaimly.app/ops-metrics-2f8c9d4a` serves dashboard page
   - `https://tryclaimly.app/ops-metrics-status-2f8c9d4a` serves fallback status page

Stop rules to avoid diminishing returns:
1. Ship after Step 4 for immediate value.
2. Do not build advanced forecasting before alerting and drilldowns are stable.
3. Add new charts only if they change weekly product decisions.

## User Problems Most Likely In Production (If Launched Today)
1. Some users may be unable to complete payout provider steps if provider host is not yet on handoff list.
2. Some users may think "Add to queue" failed silently.
3. Some legitimate submissions may not auto-mark if user does not tap `I submitted` and page signals are weak.
4. Inconsistent claim-mode metadata can cause confusing UX for specific claims.

## Market Assessment
## Market Signal
1. Class action activity remains high.  
   - Duane Morris 2025 review reports 1,441 decisions analyzed and notes top settlement totals of about $42B for 2024.
   - Duane Morris 2026 review reports 1,761 decisions analyzed and notes top settlement totals of about $79B for 2025.
   Inference: persistent litigation/settlement volume supports ongoing consumer demand for claim discovery/filing assistance.

2. Fraud/scam risk around settlements is real and visible to consumers.  
Inference: trust, verification, and transparent official-source routing are product-critical, not optional.

## Competitive Landscape (Practical)
1. DIY/manual route:
   - Users find notices themselves and file directly.
   - Weakness: low follow-through and missed deadlines.
2. Aggregator/content sites:
   - Good for discovery, weak on end-to-end completion.
3. Law-firm-led mass claims:
   - Strong legal backing, slower/high-friction consumer UX.
4. Claimly's best wedge:
   - "Discovery + guided completion + status tracking" in one mobile flow.

## Strategic Positioning Recommendation
1. Position as **"trusted filing copilot"** rather than automation magic.
2. Lead trust messages with:
   - official URL transparency,
   - clear user-submits-finally wording,
   - secure handling language,
   - anti-scam education.
3. Keep beta pricing simple while Stripe is off:
   - free beta access,
   - capture conversion intent events for later monetization tuning.

## Login Friction Strategy (Decision)
Decision: use **progressive auth**, not hard login at app entry.

Why this is better for Claimly:
1. Lower top-of-funnel dropoff:
   - users can browse claims first, then decide to commit.
2. Keeps required trust/compliance controls:
   - account needed only when data must persist or sensitive actions happen.
3. Better perceived value before signup:
   - users see claim relevance before entering credentials.

Recommended auth gates:
1. No login required:
   - browse claims
   - search/filter claims
   - view claim details
2. Login required:
   - add claim to queue
   - start/run guided filing
   - connect Gmail
   - submission tracking history
   - payout tracking or future payment actions

Implementation notes:
1. Keep Google OAuth as primary CTA and email/password as secondary.
2. On gated action, show a lightweight auth interstitial:
   - "Create account to save progress and track filing."
3. After successful auth, return user to original action context.

Success metrics to track:
1. Claim detail -> add-to-queue conversion rate.
2. Auth start -> auth success rate.
3. Time-to-first-queued-claim.
4. Week-1 retention for users who completed first queue action.

## Google Play / Compliance Reality
1. Internal testing tracks do not replace full policy readiness.
2. Production release must have accurate declarations (including Data safety forms) aligned with real app behavior.
3. OAuth and financial/identity adjacent flows raise the bar for trust/compliance review quality.

## 30-Day Launch Plan (Recommended)
## Week 1: Stabilize Launch Gates
1. Fix smoke mismatch.
2. Fix silent queue-add error path.
3. Replace remaining placeholder/typo copy.
4. Expand external provider host coverage from observed beta logs.

## Week 2: QA + Automation
1. Add CI workflow with required checks.
2. Add deterministic regression tests for:
   - auth signup/signin messaging,
   - queue add/remove,
   - runner URL handoff logic,
   - submission tracking transitions.

## Week 3: Trust + Compliance
1. Finalize Play Console Data safety submission.
2. Verify privacy/terms/delete-account pages are live and aligned with app behavior.
3. Add in-app trust cues and anti-scam guidance.

## Week 4: Controlled Scale
1. Expand from internal to wider closed test cohort.
2. Gate full production launch on metric thresholds below.

## Go/No-Go Metrics
Ship public only if all are true for at least 7 consecutive days:
1. Crash-free sessions >= 99.5%.
2. Runner completion (start -> user submit attestation) >= 65% on top claims.
3. Queue add failure rate < 1%.
4. Payment/provider handoff failure < 2% of provider attempts.
5. Support tickets about "wrong status / could not submit / stuck page" trending downward week-over-week.

## What Adds The Extra +0.5 (From ~7.5 To ~8.0)
After core hardening tasks are done, these are the specific improvements that raise confidence further:

1. CI reliability gates (+0.15)
   - Every merge must pass:
     - `npx tsc --noEmit`
     - `npm run smoke`
   - No manual bypass for release branches.

2. Production observability (+0.20)
   - Add crash reporting and flow metrics for:
     - runner starts
     - submit attestations
     - payout/browser handoff failures
     - queue-add failures
   - Add alerting thresholds so regressions are caught quickly.

3. Verified beta stability window (+0.15)
   - 2-4 weeks of clean tester data meeting launch gates:
     - crash-free sessions >= 99.5%
     - queue add failure < 1%
     - handoff failure < 2%
     - support ticket trend improving

Why this matters:
1. 7.5 means "functionally solid and mostly stable."
2. 8.0 means "operationally dependable under real user volume."

## Final Recommendation
Do **not** do broad public production launch today.  
Proceed with:
1. Internal/closed beta expansion.
2. Fast blocker fixes.
3. CI + compliance hardening.
4. Public launch only after launch-gate metrics are green.

## Sources
1. Duane Morris Class Action Review 2025 press release (filing/settlement signal):  
   `https://www.duanemorris.com/pressreleases/duane_morris_class_action_review_2025_a_comprehensive_analysis_of_class_action_litigation_0125.html`
2. Duane Morris Class Action Review 2026 press release (updated filing/settlement signal):  
   `https://www.duanemorris.com/pressreleases/duane_morris_class_action_review_2026_comprehensive_analysis_class_action_litigation_0126.html`
3. FTC consumer advisory on fake settlement websites (trust/scam risk signal):  
   `https://consumer.ftc.gov/equifax-data-breach-beware-fake-settlement-websites`
4. Google Play testing tracks (internal/closed/open behavior and caveats):  
   `https://support.google.com/googleplay/android-developer/answer/9845334`
5. Google Play Data safety requirements:  
   `https://support.google.com/googleplay/android-developer/answer/10787469`
6. Android guidance for declaring data use:  
   `https://developer.android.com/privacy-and-security/declare-data-use`

