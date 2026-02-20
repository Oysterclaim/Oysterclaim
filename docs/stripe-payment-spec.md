# Stripe Payment Integration – Final Specification

**Status:** Final – implement from this doc.  
**Scope:** First claim free → payment gate for second+ claims → card verify ($0.50 auth) → charge 20% when paid (Gmail OAuth or manual). All in-app.

---

## 1. Overview & Goals

| Goal | Description |
|------|--------------|
| First claim free | User adds one claim with zero payment. No card, no modal. |
| Second+ claims | Require a **verified** payment method. Show payment gate modal; verify card with $0.50 auth before adding to queue. |
| No decline risk | We only persist a card that passed verification. Fee charge later uses same card. |
| Charge when paid | When we detect payout (Gmail OAuth or user marks “Paid”), show in-app “Pay 20% fee” and charge saved card. |
| In-app only | Card entry, verification, and fee payment happen inside the app. No redirects. |

---

## 2. User Flows

### 2.1 First claim (no payment)

1. User taps **Add to queue** on any claim.
2. **Gate:** `queue.ids.length === 0` → no payment required.
3. `queue.add(claimId)` runs immediately. No modal.

### 2.2 Second claim (payment gate)

1. User has ≥1 claim in queue. Taps **Add to queue** on another claim.
2. **Gate:** `queue.ids.length >= 1 && !hasPaymentMethod()` → show **Payment gate modal**.
3. **Step 1 – Explain:** Title “Add payment method”, body “Your first claim was free. For more claims, add a payment method. We only charge 20% when you get paid.” Buttons: **Cancel** | **Add card** (primary).
4. **Step 2 – Card:** Stripe `CardField`, one button **“Verify & add to queue”**. Loading while backend verifies.
5. **Verify flow:** App creates PaymentMethod → calls backend Verify & attach → backend does $0.50 auth and release → app sets `hasPaymentMethod()`, calls `queue.add(claimId)`, closes modal.
6. **Cancel:** Close modal; claim not added.
7. **Verify failure:** Show “Card could not be verified. Try another card.” Modal stays open.

### 2.3 Charge when paid

1. **Trigger:** Claim status becomes `paid` (Gmail payout detection or user marks “Paid”).
2. **Fee UI:** One modal/screen: “You got paid. Pay your 20% fee: $X.XX” + **“Pay fee”**.
3. User taps **Pay fee** → app calls backend Charge fee → backend charges saved PM → app marks claim **fee_paid**, closes UI.
4. No redirects.

---

## 3. Gate Logic (Exact)

**Where:** Before every `queue.add(claimId)`:

- `src/screens/ClaimsScreen.tsx` – “Add to queue” pressable in the list item (around line 185).
- `src/screens/ClaimDetailsScreen.tsx` – “Add to queue” pressable (around line 66).

**Condition:**

```ts
const needsPaymentToAdd = queue.ids.length >= 1 && !(await hasPaymentMethod());
```

**Behavior:**

- If `!needsPaymentToAdd`: call `queue.add(claimId)` (and existing success/error handling).
- If `needsPaymentToAdd`: open `PaymentGateModal` with `claimId`. On modal **success** callback: call `queue.add(claimId)`, then close modal (and optional “Added to queue” feedback). On **cancel**: only close modal.

**Note:** `hasPaymentMethod()` is async; gate check must run in the same async path as the button handler (e.g. inside the existing `onPress` async function).

---

## 4. In-App UX & Copy

### 4.1 Payment gate modal

| Element | Copy / behavior |
|--------|------------------|
| Step 1 title | “Add payment method” |
| Step 1 body | “Your first claim was free. For more claims, add a payment method. We only charge 20% when you get paid.” |
| Step 1 buttons | “Cancel” (secondary), “Add card” (primary) |
| Step 2 | Stripe `CardField` only (no extra fields unless required for auth). |
| Step 2 CTA | “Verify & add to queue” (primary). Disable + loading during request. |
| Verify error | “Card could not be verified. Try another card.” (in modal, not Alert if you prefer). |
| Success | Close modal; then add to queue; optional toast/snackbar: “Added to queue”. |

### 4.2 Fee payment

| Element | Copy / behavior |
|--------|------------------|
| Title / message | “You got paid. Pay your 20% fee: $X.XX” |
| CTA | “Pay fee” (primary). Loading on tap. |
| Success | Close UI; set claim to fee_paid; optional “Fee paid” confirmation. |
| Error | Show in-app error; allow retry (and later: “Update card” flow). |

---

## 5. Data Model

### 5.1 App (device)

**File:** `src/storage/payment.ts` (new).

| Key / concept | Type | Purpose |
|---------------|------|---------|
| `claimly_has_payment_method` | AsyncStorage, value `"true"` | Gate: skip payment modal when true. |
| Optional: `claimly_payment_method_id` | AsyncStorage, string | Backup PM id if backend doesn’t store it; only if needed for charge flow. |

**API:**

- `hasPaymentMethod(): Promise<boolean>`
- `setPaymentMethodVerified(): Promise<void>` (sets flag; optionally store PM id)
- Optional: `getPaymentMethodId(): Promise<string | null>`

**Recommendation:** Prefer backend as source of truth for charging. App only needs “has payment method” for the gate. Store PM id in app only if backend does not persist it per user.

### 5.2 Backend (Stripe + DB)

- **Per user:** Stripe Customer ID (create on first verify). Attach PaymentMethod; set as default. Store `user_id → stripe_customer_id` (and optionally default `payment_method_id`).
- **Per claim (when paid):** Payout amount if known; `fee_charged_at` or `fee_paid` flag so we don’t double-charge.

### 5.3 Queue status (app)

**File:** `src/types.ts`.

- **Current:** `QueueStatus = "queued" | "submitted_user" | "paid"`.
- **Change:** Add `"fee_paid"`:  
  `QueueStatus = "queued" | "submitted_user" | "paid" | "fee_paid"`.

**File:** `src/storage/queue.ts` – no schema change; same `statusById` map. Backend can mirror this or use a separate `fee_paid` table.

**Rule:** When fee is successfully charged, set that claim’s status to `"fee_paid"` and never show fee UI again for that claim.

---

## 6. API Contracts (Backend)

### 6.1 Verify & attach card

**Method:** `POST`.  
**Path:** e.g. `/api/payment/verify-card` or `/api/stripe/verify-card`.  
**Auth:** Required (session / JWT; identify `user_id`).

**Request body:**

```ts
{
  paymentMethodId: string;  // Stripe PM id, e.g. "pm_xxx"
  claimId?: string;         // Optional, for logging / idempotency
}
```

**Success (200):**

```ts
{
  ok: true;
  // Optional: customerId, paymentMethodId for app to store
}
```

**Errors:**

| Status | Meaning | App behavior |
|--------|---------|--------------|
| 401 | Unauthorized | Show generic error; user may need to sign in again. |
| 402 | Card declined / Stripe error | Show “Card could not be verified. Try another card.” |
| 4xx/5xx | Other | Show “Something went wrong. Try again.” |

**Backend logic (summary):**

1. Get or create Stripe Customer for `user_id`; store mapping.
2. Attach PaymentMethod to Customer; set as default.
3. Create PaymentIntent: amount 50 cents, `capture_method: "manual"`, confirm. Then cancel or release (do not capture).
4. Return 200.

### 6.2 Charge fee

**Method:** `POST`.  
**Path:** e.g. `/api/payment/charge-fee` or `/api/stripe/charge-fee`.  
**Auth:** Required.

**Request body:**

```ts
{
  claimId: string;
  amountCents?: number;  // Optional; backend can compute 20% of payout if not sent
}
```

**Success (200):**

```ts
{
  ok: true;
  amountChargedCents: number;
  // Optional: new status for claim, e.g. fee_paid
}
```

**Errors:**

| Status | Meaning | App behavior |
|--------|---------|--------------|
| 401 | Unauthorized | Show error; re-auth if needed. |
| 402 | Card declined / payment failed | Show “Payment failed. Try again or update your card.” |
| 409 | Fee already charged for this claim | Do not show fee UI again; mark as fee_paid locally if needed. |
| 400 | Claim not in “paid” or invalid | Show “Cannot charge fee for this claim.” |
| 4xx/5xx | Other | Show “Something went wrong. Try again.” |

**Backend logic (summary):**

1. Resolve user’s Stripe Customer and default PaymentMethod.
2. Ensure claim is in “paid” state and fee not already charged (idempotency).
3. Determine amount (request body or 20% of stored payout).
4. Create PaymentIntent; confirm and capture.
5. Record fee paid for this claim; return 200.

---

## 7. App API Usage (Stripe SDK)

- **Create PaymentMethod (client):** Use `@stripe/stripe-react-native` `createPaymentMethod` with `CardField` (or equivalent). Get `paymentMethod.id` and send to backend.
- **No card details** are sent to your backend; only the Stripe PaymentMethod id.

**Env:** Publishable key in app (e.g. `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY`). Secret key only on backend.

---

## 8. Files & Code Changes

### 8.1 New files

| File | Purpose |
|------|---------|
| `src/storage/payment.ts` | `hasPaymentMethod()`, `setPaymentMethodVerified()`, optional `getPaymentMethodId()`. AsyncStorage keys above. |
| `src/components/PaymentGateModal.tsx` | Two-step modal: explain → card (Stripe CardField). Props: `visible`, `claimId`, `onSuccess`, `onCancel`. Calls backend verify; on success calls `setPaymentMethodVerified()` then `onSuccess(claimId)`. |
| `src/components/FeePaymentModal.tsx` (or screen) | “You got paid. Pay your 20% fee: $X” + “Pay fee”. Props: `visible`, `claimId`, `amountCents`, `onSuccess`, `onCancel`. Calls backend charge-fee; on success updates queue status to `fee_paid` and calls `onSuccess()`. |

### 8.2 Modified files

| File | Change |
|------|--------|
| `src/types.ts` | Add `"fee_paid"` to `QueueStatus`. |
| `src/screens/ClaimsScreen.tsx` | Before `queue.add(item.claim_id)`: if `queue.ids.length >= 1 && !(await hasPaymentMethod())`, open `PaymentGateModal` with `claimId`; on success call `queue.add(claimId)` and close. Otherwise call `queue.add` as now. |
| `src/screens/ClaimDetailsScreen.tsx` | Same gate before `queue.add(claim.claim_id)`: open modal with `claim.claim_id`; on success `queue.add(claim.claim_id)` and close. |
| `App.tsx` (or root) | Wrap app (or subtree that contains payment UI) in `StripeProvider` from `@stripe/stripe-react-native` with publishable key. |
| `package.json` | Add dependency: `@stripe/stripe-react-native`. |
| Queue persistence | When fee is paid, call `queue.setStatus(claimId, "fee_paid")`. Ensure `queue.ts` and `QueueContext` accept `"fee_paid"` (they will once `QueueStatus` is extended). |

### 8.3 Optional / later

| Item | Purpose |
|------|---------|
| Manual “Mark as paid” | Button or action that sets status to `paid` and triggers fee flow (same as Gmail). |
| Gmail payout detection | When we detect “paid” email, set status to `paid` and trigger same fee modal. |
| Update card flow | If charge fails (e.g. expired card), allow user to re-enter card (re-use PaymentGateModal or similar). |

---

## 9. Config & Environment

| Variable | Where | Purpose |
|----------|--------|---------|
| `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY` | App (.env / app.config) | StripeProvider; creating PaymentMethod on client. |
| Backend base URL | App (existing pattern) | For `POST .../verify-card` and `POST .../charge-fee`. |
| Stripe secret key | Backend only | Create Customer, PaymentIntent, capture. |

---

## 10. Implementation Checklist

Use this order. Tick when done.

### Phase A – App: storage & gate

- [ ] **A1** Add `src/storage/payment.ts`: `hasPaymentMethod()`, `setPaymentMethodVerified()`. AsyncStorage key `claimly_has_payment_method`. Optionally `getPaymentMethodId` / `setPaymentMethodId` if you store PM id.
- [ ] **A2** In `src/types.ts`: add `"fee_paid"` to `QueueStatus`.
- [ ] **A3** In `ClaimsScreen.tsx`: in the “Add to queue” handler, `if (queue.ids.length >= 1 && !(await hasPaymentMethod()))` then set state to show PaymentGateModal with `claimId`; else `queue.add(claimId)`. On modal success: `queue.add(claimId)`, close modal.
- [ ] **A4** In `ClaimDetailsScreen.tsx`: same gate and modal; on success `queue.add(claim.claim_id)` and close modal.

### Phase B – App: Stripe & modal

- [ ] **B1** Install `@stripe/stripe-react-native`. Add `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY` to env.
- [ ] **B2** Wrap app (or relevant subtree) in `StripeProvider` with publishable key (e.g. in `App.tsx`).
- [ ] **B3** Create `src/components/PaymentGateModal.tsx`: two steps (explain → card), Stripe `CardField`, “Verify & add to queue”. Props: `visible`, `claimId`, `onSuccess`, `onCancel`. On Verify: create PaymentMethod, POST to backend verify-card with `paymentMethodId` and `claimId`; on 200 call `setPaymentMethodVerified()` then `onSuccess(claimId)`; on 402 show “Card could not be verified. Try another card.”; on other errors show retry message.
- [ ] **B4** Wire modal visibility and callbacks in `ClaimsScreen` and `ClaimDetailsScreen` (state for `paymentGateClaimId` and `showPaymentGate`).

### Phase C – Backend

- [ ] **C1** Implement POST verify-card: auth, get/create Stripe Customer, attach PM, $0.50 auth + release, return 200/402/4xx.
- [ ] **C2** Implement POST charge-fee: auth, resolve Customer/PM, idempotency check, create PaymentIntent and capture, record fee paid, return 200/402/409/4xx.
- [ ] **C3** Store `user_id → stripe_customer_id` (and optionally default PM id) in your DB.

### Phase D – Fee flow (app)

- [ ] **D1** Create `FeePaymentModal` (or screen): message “You got paid. Pay your 20% fee: $X.XX”, “Pay fee” button; POST charge-fee with `claimId` (and optional `amountCents`); on success call `queue.setStatus(claimId, "fee_paid")` and close.
- [ ] **D2** Trigger fee UI when a claim’s status becomes `paid`: e.g. from Queue/ClaimDetails or from Gmail flow – set `paid` then show FeePaymentModal for that claim (and pass payout amount or let backend compute).
- [ ] **D3** Ensure fee UI is not shown when status is already `fee_paid` (filter in UI).

### Phase E – Payout & polish

- [ ] **E1** (Optional) Manual “Mark as paid”: set status to `paid` and open FeePaymentModal for that claim.
- [ ] **E2** (Optional) Gmail payout detection: when email indicates paid, set status to `paid` and trigger same FeePaymentModal.
- [ ] **E3** Handle charge-fee 402 (e.g. “Update card” or retry); optionally clear `hasPaymentMethod` and prompt to re-add card.
- [ ] **E4** Update privacy policy: payment processed by Stripe; we store only “card on file” reference; used for 20% fee when claim is paid.

---

## 11. Testing Checklist

- [ ] First claim: add to queue with no modal.
- [ ] Second claim without payment method: modal appears (explain → card).
- [ ] Cancel modal: claim not added.
- [ ] Valid card: verify succeeds, claim added, modal closes; second add (third claim) does not show modal.
- [ ] Declined card: error message in modal; modal stays open; user can try another card or cancel.
- [ ] Network error during verify: retry possible.
- [ ] Mark claim paid (or simulate): fee modal shows correct amount; Pay fee succeeds; status becomes fee_paid; fee modal not shown again for that claim.
- [ ] Charge-fee 409 (already charged): app does not show fee again; no double charge.
- [ ] Queue status `fee_paid` displays correctly in Queue screen (e.g. “Fee paid” chip or label).

---

## 12. Edge Cases (Reference)

| Case | Behavior |
|------|----------|
| User has payment method, adds 2nd claim | No modal; add to queue directly. |
| User cancels payment modal | Modal closes; claim not added. |
| Card declined on verify | “Card could not be verified. Try another card.” Modal open. |
| Network error during verify | Retry message; allow “Verify & add to queue” again. |
| Double-tap Add to queue | `queue.add` is idempotent (already in queue). |
| Fee charge fails (e.g. expired card) | Show error; allow retry; later: “Update card” flow. |
| Fee already paid | Do not show fee UI; backend 409 if called again. |
| Payout amount unknown | Use `payout_up_to` from adapter or default; or confirm amount with user before charging. |

---

## 13. Privacy & Policy

- Card data never touches your server; Stripe handles it. You store Stripe Customer ID and/or PaymentMethod id and a local “has payment method” flag.
- Update privacy policy: payment method information is processed by Stripe; we store only a reference (“card on file”) and use it to charge the agreed 20% fee when a claim is paid. No raw card numbers stored on your systems.

---

## 14. Summary

- **First claim:** Free; no card.
- **Second+ claim:** Gate → PaymentGateModal (explain → card) → verify with $0.50 auth → add to queue. All in-app.
- **When paid:** Status `paid` → FeePaymentModal “Pay 20% fee: $X” → charge saved card → status `fee_paid`. No redirects.
- **No decline risk:** Card verified at add time; fee uses same saved method.
- **Single doc:** This spec + checklists above are the final reference for implementation.
