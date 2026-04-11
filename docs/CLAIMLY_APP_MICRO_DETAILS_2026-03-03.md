# Claimly App Micro Detail Document (As Built on March 3, 2026)

## 1) Why this doc exists
This document describes the current Claimly app exactly as it exists in this repository right now: screens, flows, data models, adapters, prefill behavior, storage keys, telemetry, backend touchpoints, reliability patterns, and known risks.

This is a state-of-the-system document, not a pitch deck.

---

## 2) Product definition (current reality)
Claimly is a mobile-first claim filing assistant that does four core jobs:

1. Finds claims users can likely file.
2. Gets claims into a run list quickly.
3. Opens official claim forms and prefills as much as possible.
4. Tracks post-submit updates and payout signals (primarily through Gmail-derived events).

Core product feeling the app is attempting to create:
- "Enter key information once."
- "Open claim."
- "Most fields are already filled."
- "You mostly verify and submit."

---

## 3) Platform and codebase footprint
From repository scan:

- `src` files: 108
- Screens: 14
- Components: 9
- Hooks: 6
- Storage modules: 5
- Adapter JSON files: 31
- Supabase migrations: 83
- Supabase functions: 8 (+ `_shared`)

Tech stack:
- Expo + React Native (`expo ~54`, `react-native 0.81`, React 19)
- Navigation: `@react-navigation/native-stack`
- Web execution: `react-native-webview`
- Auth/data: Supabase (`@supabase/supabase-js`)
- Local storage: AsyncStorage + SecureStore
- Payments (currently kill-switched): Stripe RN SDK
- PDF handling: `pdf-lib`

---

## 4) App shell and route surface
`App.tsx` builds a main stack with:
- `Claims`
- `ClaimDetails`
- `MyClaims`
- `Run`
- `Profile`
- `WebViewRunner`
- `ClaimPdfViewer`

Global providers:
- `AuthProvider`
- `QueueProvider`
- `StripeProviderCompat`

Important flag state in `src/lib/featureFlags.ts`:
- `ENABLE_GMAIL_OAUTH = true`
- `ENABLE_STRIPE = false` (explicit beta kill-switch comment present)

Important navigation mismatch:
- `src/navigation/types.ts` still includes `Queue`, `ActiveClaims`, `ActiveClaimDetails`, `PaidHistory`, `Updates`.
- Those routes are typed and screens exist, but they are not mounted in the current main stack in `App.tsx`.

Implication:
- Several useful screens are currently dormant/unreachable from primary nav.

Auth/onboarding nuance:
- App boot currently gates primarily on onboarding completion.
- There is no dedicated sign-up/sign-in screen in the active first-run onboarding path.

---

## 5) User flow map (current)
### 5.1 First-time user flow
1. App starts in onboarding if `claimly_onboarding_completed_v1` is not true.
2. Onboarding steps:
   - Welcome
   - "Reality check" / market framing
   - "No paywall moment"
   - Basic profile capture (first/last/email + optional phone)
   - Optional Gmail connect (or skip)
   - Done
3. App lands in `Claims`.

Important current nuance:
- There is no standalone onboarding sign-in/sign-up screen in the current flow.
- Gmail OAuth is the optional account-linking moment.

### 5.2 Return user flow
1. Open `Claims`.
2. Add claims ("Start filing" -> queued).
3. Go to `Run`.
4. Open claim -> `WebViewRunner`.
5. Complete profile preflight and required secret gate if needed.
6. Form loads and prefills in official site.
7. User taps "I submitted" (or auto-detection marks submitted).
8. Status persists in queue and submission tracking tables/events.

### 5.3 Tracking flow
1. Gmail update events and payout signals poll in background hooks.
2. Lifecycle hooks synthesize active/paid status.
3. `MyClaims` currently surfaces simple recovered/active/paid summary.
4. Dedicated active/paid/update screens exist but are not wired in main stack.

---

## 6) Screen-by-screen micro details
## 6.1 `ClaimsScreen`
Primary discovery and claim intake surface.

What it does:
- Displays filtered claim catalog (`TOP20_CLAIMS`).
- Shows discovery candidates from `user_claim_candidates` in three tiers:
  - `confirmed`
  - `likely`
  - `watchlist`
- Supports search over claims.
- Filters claims by user location eligibility (region/city) using profile data.
- Handles add-to-queue with Stripe gate logic (currently inactive due feature flag).
- Pushes users to `Run` immediately after add.

Micro behavior:
- Discovery candidate cards show evidence summary (merchant/domain/date heuristics).
- "Start confirmed" bulk action files all confirmed guided claims to queue.
- If Gmail disconnected, discovery CTA shows "Connect Gmail."
- App copy is intentionally short in key places:
  - "Find claims"
  - "Find. Start. Track."
  - "Matches"
  - "No matches yet"

Telemetry (`app_events`) from this screen includes:
- `queue_add_attempted`
- `queue_add_skipped_already_queued`
- `queue_add_payment_gated`
- `queue_add_succeeded`
- `queue_add_failed`
- `discovery_candidates_load_failed`
- `discovery_candidates_loaded`
- `discovery_first_match_ready`
- `discovery_file_all_confirmed_tapped`
- `discovery_file_all_confirmed_started`
- `discovery_file_all_confirmed_blocked_payment`
- `discovery_feedback_reported`
- `discovery_connect_gmail_cta_tapped`
- `discovery_connect_gmail_success`

---

## 6.2 `ClaimDetailsScreen`
Single-claim detail/qualification view.

What it does:
- Shows eligibility guidance and next step text from `getClaimDetailGuidance`.
- Shows requirements chips:
  - ID required or not
  - Proof required or not
- Opens official form (prefers in-app runner).
- Adds claim to queue and routes to `Run`.
- Can trigger post-card Gmail connect prompt (if Stripe path enabled later).

---

## 6.3 `RunScreen`
Primary execution hub (currently the central "do the work" page).

What it does:
- Pulls queued claims and groups by status:
  - Ready
  - Submitted
  - Paid
- Shows top-level execution pills:
  - Ready X
  - Done Y
- Shows total "Up to $X" for queued claim set.
- Surfaces "Next" claim with single "Continue" CTA.
- Shows a profile completion nudge card only when profile is incomplete.
- Allows manual "I filed" status mark.

Micro copy currently aligned with short-copy direction:
- "Run"
- "File and track."
- "Ready / Done"
- Profile nudge card:
  - Badge: `One-time`
  - Title: `Complete profile`
  - Percent shown as strong visual cue (e.g., `50%`)

This screen already reflects the simplification direction away from queue friction.

---

## 6.4 `WebViewRunnerScreen` (core engine)
Most complex screen in the app; this is where claim completion happens.

### Core responsibilities
- Load adapter (or generic fallback adapter).
- Resolve initial/start/fallback URLs.
- Enforce URL allowlist and block unsupported top-frame navigations.
- Detect step context from URL.
- Run multi-pass prefill and capture.
- Gate entry when profile required fields or secrets are missing.
- Handle Cloudflare/CAPTCHA loop cases.
- Retry transient errors with backoff.
- Detect likely completion and auto-mark submitted (guarded).
- Persist learned snapshots and learned prefill actions.

### Runner gating behavior
1. Build prefill inventory from adapter `field_inventory` or `steps.prefill_actions`.
2. Hard-gate only:
   - Base required profile fields:
     - first name
     - last name
     - email
     - phone
   - Plus adapter fields explicitly marked `required: true` in `field_inventory`.
3. Check required secrets from adapter.
   - Non-blocking secret types: `vin`, `vin_last7`.
4. Show gates:
   - `ProfilePreflightModal`
   - `SecretsGateModal`

### Prefill behavior
- Merges:
  - Adapter step actions
  - Learned actions from prior snapshots
  - Default fallback action set (12 broad common mappings)
- Pulls profile values + claim-scoped secrets.
- Injects prefill + capture scripts.
- Runs in multiple timed passes:
  - Normal: 3 passes (approx 850ms, 1850ms, 3200ms)
  - Single-pass mode for selected claim IDs (currently Michael Kors override set)

### Value normalization and fallback
Prefill engine (`prefill-injector.ts`) tries alternate representations for:
- Country (US/USA/United States variants)
- Region/state/province aliases
- Phone formats
- Postal formats

Autofill denylist prevents dangerous fields:
- Signature/attestation/consent
- Payment/card/bank related selectors
- Checkbox/radio attestation controls

### Secret capture and profile learning
From page interactions it captures:
- Secret-like values (PIN, claim ID, VIN, etc.) when user inputs trusted events.
- Profile-like values (name/contact/address fields) when empty profile fields can be learned.

Storage behavior:
- Secrets saved in SecureStore via vault module.
- Profile deltas persisted with debounce.
- Learned profile field notice persisted (`claimly_profile_learned_notice_v1`).

### Snapshot + adaptive learning
Runner captures structural DOM snapshots (`CLAIMLY_ADAPTER_SNAPSHOT`) with:
- Field candidates
- Action candidates
- URL/host/path/title
- Summary counts

Snapshots are:
- Stored locally (`claimly_adapter_form_snapshots_v1`)
- Uploaded best-effort to `adapter_form_snapshots`
- Used to derive learned smart prefill actions in future sessions

### Submission marking
Manual:
- Overlay button "I submitted" -> confirmation alert -> status update + tracking write

Automatic:
- Auto-detection only marks when strong conditions are met:
  - Completion-like URL tokens
  - Completion-like page title tokens
  - Progress beyond initial URL
  - Navigation history present
  - Session age and URL stability thresholds met
  - Not on captcha page
  - Queue status still queued

### Reliability patterns
- Transient retry backoff: 1s then 2.5s
- Retryable HTTP statuses include 408/425/429/5xx set
- Fallback URL chain if start URL fails
- Cloudflare loop detection and "open in browser" escape hatch
- `_blank` and `window.open` are redirected into same WebView when safe

### Security patterns
- Top-frame allowlist enforced per adapter
- Subframe requests are allowed (required for many CAPTCHAs/widgets)
- Common CAPTCHA hosts auto-allowed
- OAuth authorization URLs are blocked inside claim WebView
- External handoff URLs (PayPal/Venmo/etc.) intentionally pushed to system browser

---

## 6.5 `ProfileScreen`
User-owned data + secret vault management.

What it does:
- Edits profile fields:
  - first/last name
  - email/phone
  - street/city/region/postal/country picker
- Validates address before save.
- Lists saved vault entries (metadata only).
- Allows secret deletion by type + scope.
- Links legal pages.
- Supports account delete request link.
- Includes temporary `Reset onboarding` action for rapid flow testing.

Important implementation nuance:
- `storage/profile.ts` enforces `LAUNCH_COUNTRY = "US"` in read/write normalization.
- UI currently exposes country picker, but storage normalization is US-locked.
- This can create mismatch between visible UI affordance and persisted behavior.

---

## 6.6 `MyClaimsScreen`
Simplified lifecycle summary:
- Recovered total
- Active preview
- Paid preview
- "Find more claims" CTA

Uses `useClaimLifecycle()` aggregate model.

---

## 6.7 `ClaimPdfViewerScreen`
In-app PDF viewer with WebView.

What it does:
- Opens PDF URL in WebView.
- Shows loading overlay.
- Handles HTTP/error states.
- Provides retry and browser fallback.

---

## 6.8 Dormant but built screens
These screens are implemented and typed but not currently mounted in `App.tsx`:
- `QueueScreen`
- `ActiveClaimsScreen`
- `ActiveClaimDetailsScreen`
- `PaidHistoryScreen`
- `UpdatesScreen`

Notable:
- `QueueScreen` still has "Run queue" mental model.
- `ClaimsScreen` nav already points to `Run`, not `Queue`, indicating product direction has already shifted.

---

## 7) Components and modal system (micro)
Key components:
- `ProfilePreflightModal`:
  - Inline missing-field completion
  - Copy includes "Last time putting these in."
- `SecretsGateModal`:
  - Notice-ID decision path
  - Required secret entry
  - No-notice fallback paths
  - Admin contact helper
  - PDF fallback checks and prefilled PDF generation entrypoint
- `ConnectGmailModal`:
  - Reusable connect prompt variants
- `AllowlistBlockModal`:
  - Unsupported page handling
- `WebViewOverlay`:
  - Step instructions
  - "I submitted" / "Not now" controls
- `PaymentGateModal` and `FeePaymentModal`:
  - Present, but primary path disabled by Stripe flag

---

## 8) Data contracts and storage keys
### 8.1 Core domain types
From `src/types.ts`:
- Claim modes: `guided_webview | track_only`
- Claim status: `open | closed`
- Queue status: `queued | submitted_user | paid | fee_paid`

### 8.2 AsyncStorage and secure storage keys
Profile:
- `claimly_profile_v1`
- `claimly_profile_learned_notice_v1`

Queue:
- `claimly_queue_v1`

Vault:
- Index: `claimly_vault_index_v1`
- Secret keys: `claimly_vault_secret_${type}` or `${type}__${claimId}`

Onboarding:
- `claimly_onboarding_completed_v1`

Payments:
- `claimly_has_payment_method`
- `claimly_payment_method_id`

Telemetry/session:
- `claimly_app_events_session_v1`
- `claimly_submission_tracking_session_v1`
- `claimly_oauth_attempts_v1`
- `claimly_oauth_security_session_v1`
- `claimly_adapter_runtime_events_buffer_v1`
- `claimly_adapter_form_snapshots_v1`

---

## 9) Claim catalog and adapter system
## 9.1 Current catalog (`TOP20_CLAIMS`)
Actual count is 22 (filename is legacy naming).

Current breakdown:
- 20 guided claims
- 2 track-only claims

Additional catalog stats:
- Claims with `id_requirements`: 11
- Claims requiring notice ID: 10
- Claims allowing no-notice filing path: 4
- Claims with `proof_required: true`: 8
- Region-restricted claims: 7
- City-restricted claims: 2

## 9.2 Adapter assets
Adapter JSON files present: 31

Adapter JSON breakdown:
- Guided: 25
- Track-only: 6
- With `field_inventory`: 18
- Without `field_inventory`: 13
- Total steps across adapters: 59
- Total declared prefill actions: 97
- Total required secret entries: 24

## 9.3 Adapter registry mismatch
`src/lib/adapters/index.ts` currently registers 23 adapters (requires + register calls = 23), not all 31 JSON files.

Diffs:
- Catalog missing in registry: none
- Registry not in catalog: `google-play-store-antitrust-0303b989`
- JSON present but not registered: 8 claim adapters (legacy/overflow set)

Interpretation:
- Runtime can serve all current catalog claims.
- There is adapter/data drift and partial deactivation in registry.

---

## 10) Discovery intelligence pipeline
Claim discovery hook (`useClaimCandidates`) reads `user_claim_candidates` with 60s polling.

Screen behavior:
- Builds `discoveryByTier` map from candidates + in-catalog claims.
- Filters by profile location gates.
- Sorts by eligibility score descending per tier.
- Supports feedback reporting when mismatch is detected.

User-facing tier framing:
- Confirmed: high confidence
- Likely: review now
- Watchlist: need more proof

This is the current top-of-funnel anti-dropoff mechanism for claim relevance.

---

## 11) Gmail and payout tracking system
### Gmail connection
- OAuth via Supabase provider flow with secure callback checks.
- Refresh token persisted into `gmail_tokens`.
- Connection state checked in `useGmailConnected`.

### Update events
`useGmailUpdates` polls `gmail_update_events` with unread count.

Event model supports:
- `claim_received`
- `claim_approved`
- `claim_denied`
- `deadline_reminder`
- `settlement_update`
- `payout_detected`

### Payout signals
`usePayoutSignals`:
- Filters payout_detected events
- Parses amount from metadata variants (`amount_cents`, `amount`, etc.)
- Produces per-claim latest payout signal

### Lifecycle merge
`useClaimLifecycle` composes:
- Queue state
- Gmail events
- Payout signals

Outputs:
- Active claims
- Paid claims
- Total recovered cents
- `byClaimId` map

---

## 12) Telemetry and observability
## 12.1 App-level events
`emitAppEvent()` writes to `app_events` with sanitized properties and blocked-key filtering (secret/password/token-like keys removed).

## 12.2 Runner telemetry
`adapter_runtime_events` captures:
- Session lifecycle
- Step detection
- Allowlist blocks
- CAPTCHA/cloudflare loop
- Prefill outcomes
- Run errors/retries
- Submission attestations

Canonical event types include:
- `session_started`, `session_ended`
- `step_detected`, `step_not_detected`
- `prefill_target_found`, `prefill_target_missing`
- `prefill_value_applied`, `prefill_value_rejected`
- `prefill_fallback_applied`, `prefill_already_present`
- `allowlist_blocked`, `captcha_page_detected`, `cloudflare_loop_detected`
- `opened_in_external_browser`
- `submit_attested`
- `run_error`

Runner debug_event payload markers include:
- `prefill_inventory_snapshot`
- `prefill_pass_injected`
- `prefill_coverage_snapshot`
- `profile_field_captured`
- `profile_preflight_saved`
- `profile_preflight_cancelled`
- `smart_prefill_bootstrap_loaded`
- `smart_prefill_snapshot_learned`
- `adapter_snapshot_captured`

## 12.3 Current operations assets
- Supabase functions include:
  - `exchange-google-token`
  - `gmail-sync-user`
  - `gmail-sync-batch`
  - `unclaimed-property-scan`
  - `ops-metrics-snapshot`
  - `ops-metrics-alerts`
  - `verify-card`
  - `charge-fee`
- Ops web artifacts exist under `/site` plus worker route under `/workers`.

---

## 13) Payments posture (current)
Payment model exists but is intentionally not active:
- Stripe feature flag off (`ENABLE_STRIPE=false`)
- Payment modals and APIs are still implemented
- Fee model logic is present in lifecycle/paid flows

Meaning:
- App can collect and model statuses around payouts
- Fee collection path is paused in current product mode

Near-term planned change (discussed, not live yet):
- Claim 1 remains free (no card required).
- Stripe gate appears when user starts claim 2.
- Value message stays explicit and short:
  - "No charge now."
  - "20% only if paid."
  - "No subscription."

---

## 14) Security and privacy posture
Strengths:
- SecureStore for secret plaintext values
- AsyncStorage only holds vault metadata hints
- OAuth callback validation with attempt TTL and flow markers
- Constant-time comparison in OAuth validation
- Event payload sanitization strips sensitive keys
- Claim WebView blocks OAuth redirects and unsupported host escapes

Gaps/risks:
- Many operational surfaces are best-effort with silent catch blocks
- Some flow-critical telemetry also runs best-effort (acceptable but reduces diagnostics quality)
- UX can still progress even when key integrations fail, which is good for continuity but can hide setup gaps

---

## 15) Quality signal from automation
Executed `npm run smoke` in this workspace.

Result:
- Claims in catalog: 22
- Adapter files loaded: 31
- Warnings: 1
- Failures: 0

Warning:
- Catalog filename still `top20Claims.ts` while containing 22 claims.

Interpretation:
- Structural integrity for active catalog/adapter pairing is currently healthy.

---

## 16) Where the app is strong right now
1. Core loop exists and works end-to-end: discover -> queue/run -> file -> track.
2. Runner is materially advanced versus typical "just open WebView" implementations.
3. Prefill system is layered (adapter + defaults + learned snapshots + capture feedback).
4. Secret handling is scoped and safe by design (claim-level vs global fallback).
5. Telemetry model is deep enough to tune conversion and reliability.
6. Product copy is moving toward shorter, clearer execution language in key run/profile moments.

---

## 17) Where dropoff/confusion risk still exists
1. Navigation mismatch:
   - Legacy screens exist but are not mounted; product surface can feel inconsistent internally.
2. Queue vs Run conceptual overlap:
   - Queue screen still exists in code and language, while actual flow is trending Run-first.
3. Profile completeness ambiguity:
   - Users can hit filing friction when profile prefill is incomplete.
   - This is partially solved by preflight modal, but still reactive.
4. Country UX mismatch:
   - Profile UI shows country picker while storage logic is US-locked.
5. Adapter registry drift:
   - 31 JSON adapters exist but only 23 registered; governance and coverage clarity can degrade over time.
6. Dormant lifecycle screens:
   - Active/Paid/Updates value exists but is not part of mounted user journey.

---

## 18) Practical roadmap to make "mostly filled every time" inevitable
1. Make Run the sole filing launcher.
   - Remove Queue from active nav and route table usage.
   - Keep queue as internal data state, not a user destination.
2. Promote profile completeness before any run.
   - Keep preflight.
   - Add proactive profile completion banner in Claims and Run before first filing session.
3. Expand hard-required profile fields per claim inventory intentionally.
   - Base required set is currently identity+email+phone.
   - For claims where address is always needed, mark in `field_inventory.required=true`.
4. Normalize cross-claim field sharing aggressively but safely.
   - Keep claim-scoped no-global fallback for `claim_id` and `pin`.
   - Allow global fallback for contact/address fields and non-ID secrets where sensible.
5. Consolidate adapter lifecycle governance.
   - Either register all maintained adapters or archive dead ones.
   - Keep registry and JSON set in lockstep.
6. Keep learning loop always-on.
   - Preserve snapshot capture + learned prefill.
   - Review and merge high-confidence learned selectors into adapters regularly.
7. Surface setup gaps in plain language.
   - Continue short-copy pattern:
     - "Last time putting these in."
     - "Find more claims."
     - "Open Run."
   - Avoid long, technical gate explanations in main path.
8. Add explicit "small wins" copy throughout execution.
   - Example progression:
     - "Match found."
     - "Claim added."
     - "Profile saved. Autofill ready."
     - "Claim filed."
     - "Tracking started."
9. Align monetization copy with trust-first positioning.
   - Keep claim 1 free.
   - Gate claim 2 with clear language only:
     - "No charge now."
     - "20% only if paid."
     - "No subscription."

---

## 19) Strategic assessment
This app is not just an idea anymore; it already has:
- A functioning claim intake and execution engine.
- A real reliability layer around hostile third-party web flows.
- A prefill intelligence foundation that can compound over time.
- A path to reduce user typing to review-only in many claims.

The key to compounding from here is product focus, not net-new complexity:
- Unify around Run.
- Push profile completion earlier and harder.
- Keep adapter and registry governance clean.
- Expand structured inventory coverage until the "mostly filled" promise is consistently true.

---

## 20) Immediate change set (next build target)
This is the active direction discussed after this build snapshot.

1. Keep the flow trust-first.
   - First claim free.
   - No subscription language.
   - Fee shown only as "20% only if paid."
2. Add a visible end-of-claim-1 conversion moment.
   - "First claim done."
   - "You paid $0 today. No subscription."
   - CTA: "Run next claim"
3. Gate claim 2 with concise fee copy.
   - "No charge now."
   - "20% only if paid."
   - "If payout is $0, your fee is $0."
4. Add small-win feedback moments in-run.
   - "Match found."
   - "Claim added."
   - "Autofill on."
   - "Claim filed."
   - "Tracking started."
5. Keep copy short and avoid subscription-style words.
   - Avoid: "Plan", "Membership", "Upgrade", "Trial".

---

Do I believe in the app: Yes.
