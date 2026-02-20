# Gmail OAuth & Payout Tracking

**Status: Implemented (auth + Gmail connect).** Payout detection job (backend) still to do.

**Summary of what we've discussed (is this fine?)**  
Real login (Google + email/password, Supabase). Gmail connect in-app only (in-app browser, no leaving app). Backend does payout detection (Option A); token stored server-side. Onboarding: "Track your claims seamlessly" + one [Connect Gmail] button. No log-out in the app so users can't easily double-claim. All of the above is still discussion; nothing implemented yet.

---

## Purpose

- Let users **connect Gmail** so Claimly can detect when they receive **payout emails** (e.g. from settlement administrators).
- **One-button setup** on onboarding: "Track your claims seamlessly" → [Connect Gmail] → user stays in app, completes OAuth, we notify when paid.

---

## Decisions (so far)

### 1. OAuth inside the app

- **In-app browser only** — User must not leave the app. Use an in-app browser (e.g. WebView or auth session in-app browser) for the Google OAuth consent screen. No redirect to system Safari/Chrome and back.

### 2. Real payout detection (Option A)

- **Backend does the work** — Token is stored server-side (encrypted). A backend job (or triggered function) uses the Gmail API to look for payout-related emails (e.g. from known settlement domains, keywords like "claim", "settlement", "check", "payment").
- When we detect a likely payout email, we send a **push notification** to the user (e.g. "You may have been paid for [Claim X]").
- This way tracking works even when the app is closed and we can improve detection rules in one place.

### 3. Real login (chosen direction — still discussing)

- **Supabase** is in use; login may be required if the user isn’t already logged in (e.g. via existing CLI/auth flow).
- **Real login** — not anonymous. Users sign in with **Google** or **email + password** (Supabase Auth). One account per user; profile and Gmail token live under that account.
- Gmail token (refresh token) and linkage to the user stored in Supabase (e.g. user row or `connected_accounts` / `gmail_tokens` table). Backend payout detection runs per user. Exact schema TBD.
- Gmail OAuth stays **in-app browser only**; "Connect Gmail" can happen after login (onboarding or later). Exact flow TBD.

### 4. No log-out (anti–double-claim)

- **No user-facing log-out** — Once a user is logged in, we do not offer a "Log out" option in the app. Account is sticky to the device/session. This reduces the risk of **double claiming** (same person filing the same claim under multiple accounts or identities).
- One account per person; no easy way to switch to a different identity from the app. If someone needs to change account (e.g. signed in with wrong email), that can be an exceptional/support path (e.g. contact support, or a one-time account-recovery flow), not a normal in-app control.
- Still discussing; exact UX and edge cases TBD.

---

## Open / to decide

- **Login methods**: Google and email + password (Supabase Auth). When does the user log in? Before onboarding, after profile, or only when they tap "Connect Gmail"? If "Connect Gmail" triggers login: not logged in → Supabase login (in-app) → then Gmail OAuth (in-app), still one mental "set up" flow.
- **Scope**: Use minimal read-only Gmail scope (e.g. `gmail.readonly`) and document that we only look for payout-related emails.
- **Copy**: Onboarding Gmail step — "Track your claims seamlessly" + one line (e.g. "We'll notify you when you're paid.") and a single [Connect Gmail] button; [Skip for now] optional.
- **Where the backend runs**: Supabase Edge Function vs separate worker/cron. Edge Function can call Gmail API with stored refresh token; need to handle token refresh and rate limits.
- **Detection rules**: How we identify "payout" emails (domains, keywords, thread labels) — to be specified when we implement.

---

## V1: No login, device-only storage

V1 has **no user login** — profile and data live on the device only. That conflicts with "backend does payout detection" (Option A), which needs the token on a server. Here are the options and what's best.

### Option 2 — Device-only token, app does the checking

- **Flow**: User taps [Connect Gmail] → in-app OAuth → we store **refresh token only on device** (e.g. SecureStore / Keychain). No backend, no account.
- **Detection**: When the app is open (or in background if the OS allows), the app calls Gmail API with the stored token and looks for payout-like emails. On match → local notification (or in-app badge).
- **Pros**: No login, no server, token never leaves the device (good for privacy). Fits v1 "everything on device."
- **Cons**: Detection only runs when the app runs (or background tasks run). Less reliable than a server that runs daily; users who rarely open the app might miss timely "you were paid" alerts.

**Best for**: V1 if you want real payout detection without any backend or account. Trade-off: best effort, not guaranteed 24/7.

### Option 3 — Anonymous backend (no login UX)

- **Flow**: App has a **stable anonymous ID** (e.g. generated once, stored on device). User taps [Connect Gmail] → in-app OAuth → we send **anonymous_id + refresh_token** to our backend. Backend stores token by anonymous_id and runs a job (e.g. Supabase Edge Function or cron) that checks Gmail for payout emails. Push: register device for push (e.g. Expo Push), associate push token with same anonymous_id.
- **Pros**: Real Option A (backend detection, works when app is closed). User never sees a login screen — "account" is implicit (anonymous device).
- **Cons**: Backend now stores tokens and must be secured; you need push setup and a clear privacy/ToS. If user clears app data, anonymous_id is lost (new device from our perspective unless we try to re-link and match by Gmail address).

**Best for**: V1 if you want reliable payout detection and are okay running a small backend and storing tokens server-side keyed by anonymous device. No "login" in the UI.

### Option 4 — Defer Gmail to v2 (when you add login)

- **Flow**: Keep [Connect Gmail] as "Coming soon" in v1. When you add Supabase (or other) login in v2, implement full Option A: user has account, Gmail token stored server-side, backend does detection.
- **Pros**: Simple v1, no half-measures. One clear model: account = Supabase user, token in DB, backend job.
- **Cons**: No payout tracking in v1.

**Best for**: V1 if you prefer to ship without Gmail and do it "right" once you have real accounts.

### Recommendation for v1 (device-only, no login)

| If you want… | Choose |
|--------------|--------|
| Payout tracking in v1, no backend, no login, token never leaves device | **Option 2** (device-only token; app checks when it can). |
| Payout tracking in v1, reliable "when you're paid" even when app is closed, no login screen | **Option 3** (anonymous backend; token on server keyed by device ID). |
| Simplest v1; add Gmail when you have real login | **Option 4** (defer; keep "Coming soon"). |

- **Option 2** is the only way to do Gmail in v1 with **strict** "device-only, no server token."
- **Option 3** is best if you're okay with a minimal backend and no login UI but want real 24/7-style detection.
- **Option 4** is best if you'd rather not build Gmail until v2 and Supabase auth.

Supabase in the earlier section applies when you have login (v2) or when you use Option 3 (anonymous backend can still use Supabase for token storage and Edge Functions for the job).

---

## Summary

| Topic              | Choice / direction                          |
|--------------------|---------------------------------------------|
| OAuth UX           | In-app browser only; don’t leave the app    |
| Who detects payouts| Backend (Option A) when token is server-side; app when token is device-only (Option 2). |
| Token storage      | Server-side (Option A / 3) or device-only (Option 2). Supabase when we have login or anonymous backend. |
| Auth               | Real login: Google + email/password (Supabase Auth). Still discussing. |
| Log-out            | No user-facing log-out; account sticky to reduce double-claim risk. |
| Status             | Discussion only; no implementation yet      |
