# Claimly Security Implementation Ticket List

Version: 1.0  
Date: 2026-02-21  
Status: Execution backlog derived from `docs/security-architecture-spec.md`

## 0. Usage

This ticket list is the implementation companion to the security architecture spec.

Rules:

1. `P0` tickets are release blockers for production hardening.
2. `P1` tickets are required for operational maturity.
3. `P2` tickets are advanced hardening and resilience.

Definition of Done (global):

1. Code merged with tests.
2. Monitoring/alerts configured where applicable.
3. Runbook/docs updated.
4. Security review sign-off recorded.

## 1. P0 - Immediate Hardening (Release Blockers)

### SEC-001 - OAuth PKCE/State/Nonce Enforcement

- Priority: `P0`
- Area: Auth/OAuth
- Goal: Eliminate callback loop and state mismatch risks.
- Scope:
  1. Enforce Authorization Code + PKCE only.
  2. Validate one-time `state` and `nonce` on callback.
  3. Ensure exact redirect URI parity across app + Supabase + provider console.
  4. Add sanitized callback failure reason logging.
- Acceptance:
  1. OAuth sign-in success rate >= 98% in staging and production over 7 days.
  2. Failed callbacks include reason code without sensitive data.
  3. Replay/mismatched `state` rejected.

### SEC-002 - OAuth Must Use External Browser Session

- Priority: `P0`
- Area: Mobile Client
- Goal: Block embedded OAuth in WebView.
- Scope:
  1. Ensure OAuth login never starts inside claim WebView.
  2. Use system browser/auth session APIs only.
  3. Add guard to reject OAuth URL loads in app WebView.
- Acceptance:
  1. OAuth endpoints cannot load in `WebViewRunnerScreen`.
  2. Auth flows pass on iOS, Android, web.

### SEC-003 - RLS Hardening Audit

- Priority: `P0`
- Area: Supabase
- Goal: Confirm deny-by-default and per-user isolation.
- Scope:
  1. Enumerate all user-facing tables and policies.
  2. Remove broad `auth.role()`/public read leaks.
  3. Add policy tests for cross-user access denial.
- Acceptance:
  1. Cross-user reads/writes are denied in test suite.
  2. Security review signs off on all RLS policies.

### SEC-004 - Telemetry Redaction and Rejector

- Priority: `P0`
- Area: Telemetry
- Goal: Prevent sensitive value leakage.
- Scope:
  1. Enforce blocked keys: `value`, `ssn`, `account`, `pin`, `email_body`, `full_html`.
  2. Strip URL query/fragment by default.
  3. Add server-side payload schema validator + reject path.
- Acceptance:
  1. Unit/integration tests cover redaction and rejection.
  2. Payload violations are rejected and counted in metrics.

### SEC-005 - Service Role Secret Containment

- Priority: `P0`
- Area: Backend/Infra
- Goal: Reduce blast radius of privileged key misuse.
- Scope:
  1. Confirm service-role key is never exposed to client.
  2. Rotate active service secrets.
  3. Add explicit function allowlist for service-role operations.
- Acceptance:
  1. Secret scanning shows no leaked service keys.
  2. Rotation completed and documented.

### SEC-006 - Payment Endpoint Authorization + Idempotency

- Priority: `P0`
- Area: Stripe/Edge Functions
- Goal: Prevent charge abuse and duplicate charging.
- Scope:
  1. Require authenticated user context on all payment actions.
  2. Enforce ownership checks server-side.
  3. Add idempotency key for create/charge flows.
- Acceptance:
  1. Duplicate requests do not create duplicate charges.
  2. Unauthorized attempts fail with audited events.

### SEC-007 - Incident Alert Baseline

- Priority: `P0`
- Area: Monitoring
- Goal: Detect top exploit/abuse signals early.
- Scope:
  1. Alerts for OAuth callback failures and login anomalies.
  2. Alerts for telemetry rejection spikes and service-role misuse patterns.
  3. On-call routing + escalation policy.
- Acceptance:
  1. Alert test triggers verified in staging.
  2. On-call acknowledgement path documented.

## 2. P1 - Operational Maturity

### SEC-008 - Admin MFA and Privileged Access Controls

- Priority: `P1`
- Area: IAM
- Goal: Protect operator/admin workflows.
- Scope:
  1. Mandatory MFA for admin/operator roles.
  2. Separate privileged roles with least privilege.
  3. Monthly access review workflow.
- Acceptance:
  1. 100% privileged users MFA-enabled.
  2. Access review log exists for each cycle.

### SEC-009 - Immutable Audit Log for Sensitive Actions

- Priority: `P1`
- Area: Compliance/Backend
- Goal: Non-repudiation for high-risk actions.
- Scope:
  1. Capture actor/action/object/source/timestamp for auth, payout, release, admin actions.
  2. Append-only storage semantics.
  3. Read path for incident investigations.
- Acceptance:
  1. All privileged actions emit audit entries.
  2. Tamper-evidence checks in place.

### SEC-010 - Vault and Secret UX Hardening

- Priority: `P1`
- Area: Mobile/Vault
- Goal: Keep secrets encrypted, claim-scoped, and non-recoverable in plaintext.
- Scope:
  1. Verify claim-scoped storage behavior in all capture/prefill paths.
  2. Show masked hints only in profile.
  3. Add tests for no cross-claim secret reuse.
- Acceptance:
  1. Cross-claim prefill isolation tests pass.
  2. No plaintext secret rendering paths in profile UI.

### SEC-011 - CI Security Gates

- Priority: `P1`
- Area: SDLC
- Goal: Block insecure changes before merge.
- Scope:
  1. Add SAST, dependency scan, secret scan in CI.
  2. Enforce code-owner reviews for auth/oauth/vault/payment/RLS paths.
  3. Add branch protection for security-critical files.
- Acceptance:
  1. Failing security scans block merge.
  2. Protected paths require approved reviewer.

### SEC-012 - Security Incident Runbooks

- Priority: `P1`
- Area: Ops
- Goal: Fast containment and recovery.
- Scope:
  1. Runbooks for token compromise, OAuth abuse, RLS leak, payment abuse.
  2. Include key rotation + session invalidation steps.
  3. Add quarterly tabletop schedule.
- Acceptance:
  1. First tabletop executed and documented.
  2. MTTR targets defined and measured.

## 3. P2 - Advanced Hardening

### SEC-013 - Device Trust Signals

- Priority: `P2`
- Area: Mobile Security
- Goal: Reduce abuse from compromised devices.
- Scope:
  1. Root/jailbreak/emulator detection signals.
  2. Risk-based restrictions for sensitive flows.
  3. Alerting on high-risk session rates.
- Acceptance:
  1. Risk signals visible in telemetry dashboard.
  2. High-risk policy behavior documented and tested.

### SEC-014 - Certificate Pinning Rollout

- Priority: `P2`
- Area: Mobile Transport Security
- Goal: Mitigate on-path TLS interception risk.
- Scope:
  1. Implement pinning for primary API hosts.
  2. Add safe fallback and rotation strategy.
  3. Staged rollout with kill switch.
- Acceptance:
  1. Pinning enabled for target hosts without auth regression.
  2. Rotation drill completed.

### SEC-015 - Quarterly External Pen Test Program

- Priority: `P2`
- Area: Assurance
- Goal: Independent validation of controls.
- Scope:
  1. External application and API penetration testing.
  2. Include OAuth, WebView bridge, RLS, payment endpoints.
  3. Track findings to closure.
- Acceptance:
  1. Report delivered and triaged.
  2. Critical/high findings remediated within SLA.

## 4. Suggested Execution Order

Sprint 1:

1. SEC-001 OAuth PKCE/State/Nonce Enforcement
2. SEC-002 OAuth External Browser Enforcement
3. SEC-003 RLS Hardening Audit
4. SEC-004 Telemetry Redaction and Rejector

Sprint 2:

1. SEC-005 Service Role Secret Containment
2. SEC-006 Payment Authorization + Idempotency
3. SEC-007 Incident Alert Baseline
4. SEC-010 Vault and Secret UX Hardening

Sprint 3:

1. SEC-008 Admin MFA and Access Controls
2. SEC-009 Immutable Audit Logs
3. SEC-011 CI Security Gates
4. SEC-012 Incident Runbooks

Then schedule P2 items.

## 5. Tracking Fields (for Jira/Linear)

Use these fields per ticket:

1. `Ticket ID` (e.g., SEC-001)
2. `Priority` (`P0/P1/P2`)
3. `Owner`
4. `Status`
5. `Blocked By`
6. `Risk if Delayed`
7. `Acceptance Evidence` (test link, dashboard, runbook, PR)

---

This ticket list should be maintained as the operational execution plan for Claimly security hardening.
