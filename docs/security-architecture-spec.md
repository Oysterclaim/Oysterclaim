# Claimly Security Architecture Spec

Version: 1.0  
Date: 2026-02-21  
Status: Proposed high-assurance baseline

## 0. Implementation Checklist

### 0.1 Identity and Access

- [ ] Enforce email verification before sensitive actions (queue submit, payout, fee actions).
- [ ] Enforce MFA for admin/operator accounts.
- [ ] Adopt short-lived JWT access tokens and rotating refresh tokens.
- [ ] Enforce device/session binding checks for privileged actions.

### 0.2 OAuth and Third-Party Integrations

- [ ] Use OAuth Authorization Code + PKCE only.
- [ ] Enforce strict `state` and `nonce` validation.
- [ ] Use exact redirect URI matching per platform (iOS, Android, web).
- [ ] Block embedded OAuth in WebView; use external browser/session APIs.
- [ ] Store provider tokens encrypted server-side with key rotation policy.

### 0.3 Client Security

- [ ] Keep claim-scoped secret vault entries (`claim_id`, `pin`, etc.) isolated by claim.
- [ ] Add jailbreak/root/emulator risk signals and high-risk mode restrictions.
- [ ] Disable insecure WebView capabilities (mixed content, multi-window, file URL access).
- [ ] Add TLS cert pinning roadmap for mobile API calls.

### 0.4 Backend and Data Security

- [ ] Harden RLS on all user-facing tables with deny-by-default policy.
- [ ] Move privileged writes behind audited RPC or Edge Functions.
- [ ] Add row-level audit logs for auth, payout, release, and admin actions.
- [ ] Add payload schema validation at all ingest points.

### 0.5 Monitoring and Response

- [ ] Real-time anomaly alerts (auth failures, OAuth callback failures, vault errors, token abuse).
- [ ] Security incident runbook and severity matrix.
- [ ] Automated secrets/key rotation runbook.
- [ ] Quarterly breach simulation and rollback drill.

### 0.6 SDLC and Supply Chain

- [ ] SAST, dependency scanning, and secret scanning in CI.
- [ ] Enforce signed commits for privileged branches.
- [ ] Require code-owner review on auth, payment, vault, and RLS changes.
- [ ] Establish release gates with security checks.

## 1. Purpose

Define a full, defense-in-depth security architecture for Claimly across mobile app, WebView runtime, OAuth providers, Supabase backend, telemetry, and payment flows.

Goals:

1. Prevent account takeover and unauthorized data access.
2. Minimize blast radius if any component is compromised.
3. Protect sensitive data at rest, in transit, and in logs.
4. Preserve user trust with clear controls, auditing, and incident readiness.

## 2. Security Posture Target

Target posture: high assurance for consumer legal/financial workflows.

Required qualities:

1. Zero-trust between components and services.
2. Least privilege for every token, role, and function.
3. Strong defaults: deny by default, explicit allowlists.
4. Cryptographic controls everywhere secrets can exist.
5. Continuous detection and rapid containment.

## 3. Threat Model

### 3.1 Primary Threat Actors

1. Credential-stuffing attackers targeting user auth.
2. OAuth abuse attackers exploiting redirect/state misconfiguration.
3. Malicious scripts/pages loaded in WebView claim flows.
4. Insider misuse of privileged service credentials.
5. Supply-chain compromise via packages or CI secrets.
6. Device compromise (rooted/jailbroken device, malware overlays).

### 3.2 Highest-Risk Scenarios

1. OAuth callback mismatch causes auth loop and token leakage risk.
2. Sensitive values accidentally entering telemetry payloads.
3. Over-broad RLS policy exposing cross-user records.
4. Service-role key leakage enabling table-wide exfiltration.
5. Payment action abuse without proper user/action verification.

## 4. Data Classification and Handling

### 4.1 Data Classes

1. `Public`: claim catalog metadata, public help links.
2. `Internal`: adapter health metrics, non-sensitive operational logs.
3. `Sensitive`: profile fields, claim statuses, OAuth metadata.
4. `Restricted`: vault secrets, OAuth access/refresh tokens, payment identifiers.

### 4.2 Handling Rules

1. `Restricted` never logged in plaintext.
2. `Restricted` always encrypted at rest and in transit.
3. `Sensitive` and `Restricted` require explicit access policies and audit trails.
4. Debug tooling must redact `Sensitive` and block `Restricted` keys.

## 5. Trust Boundaries

1. Mobile client boundary.
2. WebView third-party page boundary (untrusted content).
3. Supabase API boundary.
4. Edge Functions/service-role execution boundary.
5. External provider boundaries (Google OAuth, Gmail API, Stripe).

Principle:

1. Every boundary crossing requires validation, authentication, and least privilege.

## 6. Identity and Access Control

### 6.1 End-User Auth

1. Supabase auth with secure password policy and rate limiting.
2. Verified email required for payout-related actions.
3. Session refresh token rotation enabled.
4. Suspicious-login challenge path (device/location heuristic).

### 6.2 Admin and Operator Auth

1. Separate admin accounts; no shared credentials.
2. Mandatory MFA for admin roles.
3. Admin actions limited by scoped roles and RLS + function guards.
4. Full audit trail for adapter release and payout overrides.

### 6.3 Service Authentication

1. Service-role keys never shipped to client.
2. Edge Functions use least-privilege execution roles where possible.
3. Secrets sourced from managed secret store, not repo/env files in code.

## 7. OAuth Security Standard

### 7.1 Required Flow

1. Authorization Code with PKCE only.
2. External user-agent (system browser/auth session), never embedded WebView.
3. Exact redirect URI allowlist per platform and environment.
4. Enforce one-time `state` and cryptographic `nonce`.

### 7.2 Google/Gmail Controls

1. Request minimum scopes only.
2. Token storage encrypted server-side with envelope encryption.
3. Refresh tokens rotated/revoked on disconnect or suspicious behavior.
4. OAuth callback failures logged with sanitized reason codes.

### 7.3 Known Issue Class: Loop Back to Sign-In

If user selects Google account, sees verification number, then returns to sign-in:

1. Treat as redirect/state/session binding failure risk until proven otherwise.
2. Verify redirect URI parity across Google console, app config, and Supabase.
3. Verify PKCE `code_verifier` continuity through callback.
4. Verify system browser session handling and deep link routing.

## 8. Client Security Controls

### 8.1 Local Data and Vault

1. Profile in AsyncStorage is `Sensitive` and must avoid high-risk fields.
2. Claim secrets stored in SecureStore only.
3. Claim-scoped vault entries required (`claim_id`, `pin`, etc.) to prevent cross-claim reuse.
4. UI shows masked hints only; never plaintext recovery.

### 8.2 App Runtime Hardening

1. Disable debug logs and verbose telemetry in production builds.
2. Add runtime tamper signals (root/jailbreak/emulator/hook detection).
3. Block screenshots on restricted screens where platform support exists.
4. Ensure secure clipboard policy for restricted fields.

### 8.3 WebView Hardening

1. Domain allowlist and URL-prefix enforcement.
2. Block popups/new windows and unsafe navigation schemes.
3. Disable mixed content and file URL access.
4. Inject only trusted scripts; sanitize all bridge message payloads.
5. Never perform autonomous final submit action.

## 9. Backend and Database Security

### 9.1 RLS and Access

1. Deny-by-default RLS for all runtime and user data tables.
2. User reads/writes only own records (`auth.uid()` checks).
3. Service-role access only for scoring, patch generation, and controlled jobs.
4. No direct client access to operational or incident tables unless explicitly required.

### 9.2 API and Function Hardening

1. Schema-validate every request body.
2. Enforce strict content type and payload size limits.
3. Add per-IP and per-user rate limits for auth, submit, and payment endpoints.
4. Add idempotency keys for payout/charge operations.

### 9.3 Auditability

1. Immutable append-only audit logs for privileged actions.
2. Include actor, action, object, source IP/device fingerprint, timestamp.
3. Retain audit logs per compliance retention schedule.

## 10. Encryption and Key Management

1. TLS 1.2+ everywhere; prefer TLS 1.3.
2. At-rest encryption for database and object storage.
3. Envelope encryption for restricted server-side tokens.
4. Key rotation cadence:
   - application secrets: 90 days
   - signing keys: 90-180 days with overlap window
   - emergency rotation: immediate on suspected compromise
5. Split key access by role; no single operator can export all key material.

## 11. Privacy and Telemetry Security

1. Default telemetry denylist for keys: `value`, `ssn`, `account`, `pin`, `full_html`, `email_body`.
2. URL sanitization strips query and fragments by default.
3. Hash/truncate accidental free text diagnostics.
4. Server-side validator rejects non-compliant telemetry payloads.
5. Telemetry retention minimized; raw events auto-expire.

## 12. Payments Security (Stripe)

1. Never store PAN/CVC in Claimly systems.
2. Use Stripe SDK tokenization only.
3. Require authenticated user + server-side authorization for charge actions.
4. Use idempotency keys for charge endpoints.
5. Add fraud/risk checks before fee charge finalization.

## 13. Monitoring, Detection, and Alerting

### 13.1 Required Alerts

1. OAuth callback failure spike.
2. Login failure anomaly by IP/device.
3. RLS denial spikes on sensitive tables.
4. Sudden telemetry payload rejection increase.
5. Unauthorized service role usage indicators.

### 13.2 Security Dashboards

1. Auth health and account takeover indicators.
2. OAuth success/failure funnel.
3. Vault usage and secret capture anomalies.
4. Privileged action audit stream.
5. Payment risk events.

## 14. Incident Response

Severity levels:

1. `SEV-1`: confirmed data exposure or active compromise.
2. `SEV-2`: credible exploit path with user impact risk.
3. `SEV-3`: isolated issue with low immediate risk.

Response targets:

1. Detect-to-triage: < 15 minutes for `SEV-1`.
2. Triage-to-containment: < 30 minutes for `SEV-1`.
3. Customer/regulatory notification workflow defined and rehearsed.

Containment playbooks:

1. Key/token rotation.
2. Session invalidation.
3. Feature kill-switch and rollback.
4. Forensic log preservation.

## 15. Secure SDLC and Supply Chain

1. Mandatory PR review for auth/oauth/webview/vault/payment/RLS code.
2. CI gates:
   - TypeScript/build checks
   - lint and unit tests
   - SAST
   - dependency vulnerability scan
   - secret scanning
3. Pin dependency versions and review high-risk updates.
4. Release artifacts signed and traceable to commit/build.

## 16. Security Testing Strategy

### 16.1 Automated

1. Auth and OAuth state/nonce tests.
2. RLS policy regression tests.
3. Telemetry scrubber unit/integration tests.
4. WebView bridge payload fuzz tests.
5. Payment endpoint auth/idempotency tests.

### 16.2 Manual

1. Quarterly penetration test.
2. OAuth misconfiguration tabletop exercise.
3. Red-team scenario for service-role leakage.
4. Incident drill with rollback + communication path.

## 17. Compliance and Governance Baseline

1. Privacy-by-design controls in product requirements.
2. Data retention/deletion policy with user-request workflow.
3. Access review every 30 days for privileged roles.
4. Vendor security review for OAuth/email/payment providers.

## 18. Phased Rollout Plan

Phase 1 (Immediate hardening):

1. OAuth PKCE/state/redirect hardening and callback diagnostics.
2. Claim-scoped vault enforcement and profile masking verification.
3. RLS audit and telemetry validator enforcement.
4. Security alert baseline.

Phase 2 (Operational maturity):

1. CI security gates and signed release flow.
2. Admin MFA and privileged action auditing.
3. Incident runbooks and regular drills.

Phase 3 (Advanced controls):

1. Mobile runtime attestation and stronger device risk scoring.
2. Certificate pinning rollout.
3. Continuous threat modeling and red-team cadence.

## 19. Acceptance Criteria

1. No plaintext restricted data in logs/telemetry audits.
2. OAuth success flow stable with verified state/nonce checks.
3. Cross-user and cross-claim secret isolation verified.
4. RLS policy tests pass for all sensitive tables.
5. Security alerts fire in staging simulations.
6. Incident runbook exercised at least once per quarter.

## 20. Open Decisions

1. Strictness level for device trust checks (warn vs block).
2. Timeline for cert pinning enforcement by platform.
3. Exact retention period for audit logs by data class.
4. Whether to enforce MFA for all users or only privileged roles.
5. Which controls must be release blockers vs warning-only.

---

This document is the security source-of-truth for Claimly and should be used alongside product and adaptive-learning specs for implementation, operations, and audit readiness.
