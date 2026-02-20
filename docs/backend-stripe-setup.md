# Backend Stripe setup (Supabase Edge Functions)

The app calls two Edge Functions for payment: **verify-card** and **charge-fee**. Use the Supabase CLI to deploy and set secrets.

## 1. Install Supabase CLI

- **Windows (scoop):** `scoop bucket add supabase https://github.com/supabase/scoop-bucket.git` then `scoop install supabase`
- **npm:** `npm install -g supabase`
- Or: https://supabase.com/docs/guides/cli

## 2. Login and link project

```bash
cd c:\Users\Ulofe\Downloads\claimly-native
npx supabase login
npx supabase link --project-ref nfgefnekyebjinpohqqt
```

Use the project ref from your Supabase URL (e.g. `nfgefnekyebjinpohqqt` from `https://nfgefnekyebjinpohqqt.supabase.co`).

## 3. Create payment tables

The linked project may already have other migrations. Add the Stripe payment tables by running the migration SQL in **Supabase Dashboard → SQL Editor**:

1. Open [Supabase Dashboard](https://supabase.com/dashboard) → your project → **SQL Editor**.
2. Paste the contents of `supabase/migrations/20260220000000_stripe_payment_tables.sql`.
3. Run the script.

This creates `stripe_customers` and `claim_fee_charges` with RLS.

## 4. Set secrets

Set your Stripe secret key (required). `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` are auto-injected by Supabase when the function runs.

```bash
npx supabase secrets set STRIPE_SECRET_KEY=sk_live_...
```

## 5. Deploy Edge Functions

```bash
npx supabase functions deploy verify-card
npx supabase functions deploy charge-fee
```

Or deploy all:

```bash
npx supabase functions deploy
```

## 6. App env

In `.env` set the functions base URL (no trailing slash):

```
EXPO_PUBLIC_CLAIMLY_API_URL=https://nfgefnekyebjinpohqqt.supabase.co/functions/v1
```

The app will call:

- `POST {EXPO_PUBLIC_CLAIMLY_API_URL}/verify-card`
- `POST {EXPO_PUBLIC_CLAIMLY_API_URL}/charge-fee`

## Endpoints (reference)

| Endpoint        | Method | Body                          | Auth        |
|----------------|--------|-------------------------------|-------------|
| `/verify-card` | POST   | `{ paymentMethodId, claimId? }` | Bearer JWT  |
| `/charge-fee`  | POST   | `{ claimId, amountCents? }`   | Bearer JWT  |

Both require `Authorization: Bearer <supabase_session_jwt>` (the app sends the user’s session token).
