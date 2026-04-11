# Claim Runner Reliability And Claim Flow Spec (Pre-Implementation)
Date: February 24, 2026  
Repo: `claimly-native`  
Status: Spec only (no implementation in this doc)

## Purpose
Capture a detailed, implementation-ready understanding of current filing issues before making changes one by one.

## Scope
- WebView reliability and navigation stability.
- Claim-specific URL/path correctness.
- PDF claim-form discovery/readiness.
- Notice/ID gating behavior.
- Prefill reliability on dynamic forms.
- Claim details copy updates.

## Non-Goals (for this phase)
- No code changes in this planning phase.
- No migration to external mail vendor yet (design discussion only).

## Inputs
### User-reported issues to address
1. Tinder form shows `an error has occurred`.
2. PDF flow should open in-app and be ready for known-PDF claims without loading delays.
3. Capital One appears track-only/done.
4. Wells Fargo has a claim form path referenced by page content; need to locate it.
5. Do not ask for VIN in gate; let user fill VIN in official form.
6. Ford has a PDF form.
7. Hyundai/Kia claim URL should be `https://www.acusettlement.com/hyundaikia/claim`.
8. WebView sometimes fails with: `domain: undefined code: -5 description: net::ERR_UNEXPECTED_PROXY_AUTH`.
9. DoorDash is ID-covered and page has a blue `(here)` PDF claim link, but app flow does not expose it.
10. Michael Kors prefill is visually filled but form still shows required errors (e.g., first name).
11. Panda Express required links do not open in WebView, blocking filing.
12. Kaiser Permanente may also have PDF claim path(s).
13. Balance of Nature should open directly to claim submit page, not first page.
14. Global PDF coverage needs audit.
15. Claim details page should replace generic boxes with short, useful eligibility/action text.
16. ID help flow should not rely on Gmail OAuth finder; use explicit two-path UX with admin-contact + PDF download fallback.

### Current code behavior (confirmed)
- Initial runner URL preference: `claim_form_url` -> `start_url` -> `landing_url`.
  - `src/screens/WebViewRunnerScreen.tsx` (`chooseInitialUrl`).
- PDF fallback is on-demand scan, currently triggered from no-notice gate path.
  - `src/screens/WebViewRunnerScreen.tsx` (`discoverNoNoticePdfForms`, `handleCheckPdfFallback`).
- Notice/secret gate only appears when adapter `required_secrets` are missing.
  - `src/screens/WebViewRunnerScreen.tsx` (required-secrets check + `showSecretsGate`).
- Top-level allowlist blocking is strict by host/prefix; blocked URLs show modal.
  - `src/lib/webview/allowlist-enforcer.ts`, `handleNavigationRequest`.
- WebView settings currently disable multiple windows.
  - `javaScriptCanOpenWindowsAutomatically={false}`
  - `setSupportMultipleWindows={false}`
  - `src/screens/WebViewRunnerScreen.tsx`.
- Claim details page uses generic `How it works` and `Mode` blocks.
  - `src/screens/ClaimDetailsScreen.tsx`.
- ID help currently leans on Gmail-connect/finder messaging and does not yet implement admin-contact + direct-PDF fallback as first-class options.
  - `src/components/SecretsGateModal.tsx`.

### Current claim/adapters that matter
- Hyundai/Kia currently points to `hyundaitheftsettlement.com`.
  - `src/data/top20Claims.ts`
  - `src/data/adapters/claim-21-hyundai-kia-vehicle-theft-settlement-5cf8d3a7.json`
- Ford currently requires `claim_id` + `vin_last7` as required secrets.
  - `src/data/top20Claims.ts`
  - `src/data/adapters/claim-06-ford-powershift-transmissions-e5c5052b.json`
- Capital One currently modeled as guided.
  - `src/data/top20Claims.ts`
  - `src/data/adapters/claim-14-capital-one-credit-reports-06b2bf95.json`
- DoorDash currently has no required secrets and no ID gate metadata.
  - `src/data/top20Claims.ts`
  - `src/data/adapters/claim-23-doordash-california-driver-restitution-3f4c2c91.json`
- Balance adapter currently uses `/submit-claim`.
  - `src/data/adapters/claim-22-balance-of-nature-supplements-7df3b2e6.json`

## Live URL Findings (Feb 24, 2026)
These were validated via network fetch from this workspace. Some sites are anti-bot protected (403 in CLI), so final verification must happen in device WebView.

### Confirmed
- Hyundai corrected URL is live:
  - `https://www.acusettlement.com/hyundaikia/claim` (200)
- DoorDash has a blue `here` link to PDF claim form:
  - `https://cw.simpluris.com/docs/public/downloads/DSC2/CLAIM_FORM`
  - Resolves to signed S3 PDF URL (`application/pdf`).
- Michael Kors has a blue `here` link to PDF claim form:
  - `https://cw.simpluris.com/docs/public/downloads/MMC3/CLAIM_FORM`
  - Resolves to signed S3 PDF URL (`application/pdf`).
- Panda claim page has both:
  - Web claim path: `https://prgbreachsettlement-claimform.azurewebsites.net/`
  - PDF claim form: `https://prgbreachsettlement.com/media/fb5bls4q/claim-form.pdf`
- Kaiser Privacy has a direct PDF:
  - `https://media.kaiserprivacysettlement.com/wp-content/uploads/2025/12/30091404/Kaiser_Claim_Form.pdf`
- Tinder known PDF candidate (provided for planning):
  - `https://www.tindersettlement.com/Content/Documents/Claim%20Form.pdf`
  - Currently blocked in CLI fetch due anti-bot; must verify in device WebView/browser.
- Balance of Nature:
  - `/submit-claim` resolves to site 404 page.
  - Working submit path from homepage nav is `/claim`.
  - PDF claim form also published.
- Capital One homepage shows no obvious submit claim/form entry at scan time.

### Limited by anti-bot in CLI (needs in-app verification)
- Tinder (403).
- Wells Fargo free trial settlement (403).
- Ford/KCC endpoints (403).
- Tinder PDF endpoint from this environment (403).

## Gap Analysis And Spec Requirements
## 1) WebView Stability (Platform-Level)
### Problem
- Intermittent load failures (`ERR_UNEXPECTED_PROXY_AUTH`, other `net::ERR*`) can strand users.

### Spec
- Add retry policy for transient network errors.
  - Retry same URL up to 2 times with backoff (e.g., 1s, 2.5s).
  - If start URL still fails, attempt ordered fallback URLs.
- Add explicit degraded-state controls:
  - `Retry` button in-runner error panel.
  - `Open in browser` fallback CTA.
- Expand telemetry payload to include:
  - domain/host, error code, description, retry count, fallback outcome.
- Keep user state and queue status intact across retries.

### Acceptance
- No hard dead-end for transient `net::ERR*`.
- User always has at least one viable continuation path.

## 2) PDF Strategy (Known Links Ready, Not Scan-Only)
### Problem
- PDF availability currently depends on runtime scan and specific gate branch.
- Claims with known PDFs should not require repeated scan delays.

### Spec
- Add curated PDF registry keyed by `claim_id`:
  - canonical PDF URL(s),
  - optional web-form URL,
  - whether notice ID is needed,
  - source confidence timestamp.
- On runner open, preload PDF metadata for claims in registry.
- Keep scanner as fallback only for unknown/changed links.
- Open PDFs in-app consistently; if unsupported, fallback to external browser as explicit user action.
- Prepare schema hooks for future physical-mail provider integration (no implementation yet).

### Acceptance
- Known-PDF claims surface ready links immediately.
- PDF open path does not depend on manual "scan" clicks.

## 2.1 Notice/ID Help UX Revision (Discussion Decision)
### Problem
- Existing helper path assumes Gmail OAuth finder behavior.
- Desired product behavior is simpler and explicit when ID is missing.

### Spec
- Replace ID help entry choices with exactly two options:
  1. `I have ID`
  2. `I don't have/can't find ID`
- In `I don't have/can't find ID`, show two actions:
  1. `Send to admin`
     - Open external Gmail compose screen.
     - Pre-fill admin recipient address, subject, and short template body (claim name + user context).
  2. `Download claim form`
     - Download/open official PDF claim form on device.
     - Show short note: PDF prefill and mailing workflow is coming soon.
- Keep manual Gmail search guidance available as optional helper text (not primary branching path).
- Remove dependency on Gmail OAuth as a requirement for this branch.

### Product Note (Future)
- "PDF fill + mailing" remains future scope:
  - later allow dynamic PDF fill,
  - then handoff to mailing service.
- For now: download only, with clear "coming soon" messaging.

### Acceptance
- User can proceed through missing-ID path without connecting Gmail.
- User always sees admin-contact and PDF-download options.

## 3) Claim-Specific Specs
## 3.1 Tinder
### Problem
- Error on claim start flow.

### Spec
- Add resilient start chain:
  - payment selection path,
  - verification/no-notice path,
  - landing page fallback,
  - direct PDF fallback path using: `https://www.tindersettlement.com/Content/Documents/Claim%20Form.pdf`.
- Improve blocked/error diagnostics for this host family.

### Acceptance
- Claim launches reliably or shows deterministic fallback options (including PDF fallback).

## 3.2 Hyundai/Kia URL correction
### Problem
- Catalog/adapter URL mismatch with expected live filing route.

### Spec
- Update claim URLs to:
  - `https://www.acusettlement.com/hyundaikia/claim`
- Expand allowlist to include needed host(s), including redirect target if used.

### Acceptance
- Runner opens the corrected claim path directly.

## 3.3 Capital One should be track-only
### Problem
- Mode currently modeled as guided despite no actionable form discovered.

### Spec
- Change to track-only unless form path is verified later.
- Update user-facing copy to reflect monitoring/updates behavior.

### Acceptance
- No misleading "guided filing" for Capital One.

## 3.4 Wells Fargo form path discovery
### Problem
- Current login route may not be best/no-notice filing entry.
- CLI blocked by anti-bot, so web scraping from this environment is incomplete.

### Spec
- Perform in-app capture session to map actual claimant path(s) from settlement page references.
- Add alternate no-notice/claim form routes once confirmed.

### Acceptance
- User can reach actionable claim path from runner without dead-end login loops.

## 3.5 Ford VIN gate removal + PDF support
### Problem
- App currently blocks on VIN as required secret pre-gate.
- User wants VIN handled on official form, not in Claimly gate.

### Spec
- Remove VIN from required pre-gate secrets for Ford.
- Keep VIN as optional prefill if already known, never blocking.
- Add Ford PDF route(s) once verified.

### Acceptance
- No VIN hard-stop before entering official form.

## 3.6 DoorDash ID + PDF `(here)` flow
### Problem
- Current model has no ID gate metadata.
- Page has explicit PDF `(here)` link that is not represented in flow.

### Spec
- Add claim ID/no-notice metadata for DoorDash flow as supported by official page.
- Add known PDF link:
  - `https://cw.simpluris.com/docs/public/downloads/DSC2/CLAIM_FORM`
- Allow redirect destinations (signed S3 URLs) via prefix allowlist strategy.
- Ensure no-notice branch visibly offers PDF route.

### Acceptance
- DoorDash no-notice users can open PDF path in-app.

## 3.7 Michael Kors prefill correctness
### Problem
- Fields appear prefilled visually, but form still reports required errors.

### Spec
- Harden prefill event sequence for Form.io/reactive forms:
  - ensure value setter + input/change + blur/focusout sequencing,
  - avoid race with validation initialization.
- Add "prefill verified" heuristic for required fields:
  - if value present but required error remains, trigger one additional event pass.

### Acceptance
- Prefilled required fields clear validation state reliably.

## 3.8 Panda Express link interoperability
### Problem
- Filing requires links that currently don't open in WebView.

### Spec
- Allowlist required hosts for Panda flow:
  - `prgbreachsettlement-claimform.azurewebsites.net`
  - PDF host/path URLs.
- Improve handling for `target=_blank`/window-open flows to keep user in filing experience.

### Acceptance
- All required Panda filing links are navigable from runner.

## 3.9 Kaiser PDF audit
### Problem
- Kaiser Privacy already has direct PDF.
- Kaiser OON PDF availability not confirmed from static page scan.

### Spec
- Keep Kaiser Privacy PDF in curated registry.
- Perform deeper OON endpoint discovery (bundle/API-driven) before classifying.

### Acceptance
- Kaiser claims each have explicit "web form vs PDF" classification.

## 3.10 Balance path correction
### Problem
- Adapter currently uses `/submit-claim` but live route resolves to `/claim`.

### Spec
- Update Balance start/claim-form URL to `/claim`.
- Keep PDF claim form link in registry.

### Acceptance
- Balance runner starts on valid claim submission path.

## 4) Claim Details Card Copy (replace generic boxes)
### Problem
- `How it works` and `Mode` are generic and not claim-helpful.

### Spec
- Replace those two boxes with short claim-specific text:
  - Box 1: "Who is eligible"
  - Box 2: "What to do next"
- Keep same layout/height constraints.
- Add compact metadata fields to catalog entries (or derived mapping):
  - `eligibility_short`
  - `next_step_short`

### Acceptance
- Claim details show concise claim-specific guidance, no generic boilerplate.

## 5) Proposed Implementation Order (One-By-One)
1. Foundation hardening:
   - WebView error/retry system + telemetry expansion.
2. URL correctness quick wins:
   - Hyundai/Kia URL fix.
   - Balance `/claim` path fix.
   - Capital One track-only reclassification.
3. ID help UX redesign:
   - Two-option gate + admin compose + download PDF path.
4. PDF infrastructure:
   - Curated PDF registry + in-app-ready behavior.
5. Flow corrections:
   - DoorDash ID/PDF no-notice branch.
   - Panda link allowlist/window-open handling.
   - Ford VIN gate removal.
6. Prefill correctness:
   - Michael Kors validation-state fix.
7. Anti-bot constrained claims:
   - Tinder and Wells path hardening using in-app instrumentation.
8. UX copy upgrade:
   - Replace generic claim detail boxes with short claim-specific guidance.

## 6) QA / Acceptance Matrix
- Runner stability:
  - No terminal dead-end on transient WebView errors.
- URL correctness:
  - Hyundai and Balance open correct live pages.
- Claim mode correctness:
  - Capital One not shown as guided filing.
- PDF readiness:
  - DoorDash, Michael Kors, Panda, Kaiser Privacy PDFs are directly available.
- Gate behavior:
  - Ford no longer blocks for VIN pre-entry.
- ID help behavior:
  - Two-option flow present.
  - Missing-ID branch exposes "Send to admin" and "Download claim form".
- Prefill:
  - Michael Kors required markers clear when values are actually filled.
- UX:
  - Claim details show concise eligibility/action content.

## 7) Open Decisions To Confirm Before Implementation
1. Track-only policy for Capital One: immediate switch vs conditional feature flag.
2. DoorDash ID requirements exact wording and whether both notice and no-notice are required paths.
3. Ford login policy: keep optional claim ID gate or remove all pre-gate for Ford.
4. In-app PDF rendering approach:
   - Embedded PDF WebView vs native file viewer handoff.
5. Physical mail service integration:
   - provider, API contract, and compliance handling for PII/documents.
6. Admin-contact routing details:
   - single global admin email vs claim-specific admins,
   - required compose template fields.

## 8) Notes
- This spec intentionally separates understanding from implementation.
- Some claim sites actively block non-browser traffic; for those, in-app instrumentation-based discovery is part of implementation.

