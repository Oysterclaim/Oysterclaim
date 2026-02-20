# Sign up fix – spec

## What’s going wrong

1. **Supabase “Confirm email” is on (default)**  
   `signUp()` creates the user but returns **no session** until they confirm. We show “Check your email” and **don’t** call `onAuthenticated()`, so they stay on the auth screen. It feels like “sign up did nothing.”

2. **Errors are vague**  
   We only show `err.message`. Supabase can return `"Signup requires a valid password"`, rate limits, or “Email not confirmed” on sign-in. We should map these to clear, actionable messages.

3. **No password rules in UI**  
   If Supabase rejects weak passwords, we don’t hint at min length or rules, so users get a generic error.

4. **`onAuthenticated` is a no-op**  
   We pass `() => {}`. That’s fine because `onAuthStateChange` updates session and re-renders the app, but we should still call it when we have a session so any future logic (e.g. analytics) runs.

---

## Fix plan

### 1. Support “no email confirmation” (recommended for MVP)

- **In Supabase:**  
  **Dashboard → Authentication → Providers → Email → turn OFF “Confirm email”.**
- **In app:**  
  No code change needed: `signUp()` will return a session and we call `onAuthenticated()` and they go into the app.  
  If you leave “Confirm email” ON, the app now tells them to confirm then sign in and switches to sign-in mode.

If you want to **keep** email confirmation, see (2).

### 2. If you keep “Confirm email” on

- After sign up when `user && !session`:
  - Show: “We sent a confirmation link to [email]. Open it, then come back and **Sign in**.”
  - Switch to **sign-in** mode and prefill email so they can sign in after confirming.
- Do **not** call `onAuthenticated()` until they have a session (after sign-in post-confirm).

### 3. Better error handling (always)

- Map known Supabase auth errors to short, user-friendly messages:
  - `Signup requires a valid password` → “Password must be at least 6 characters.”
  - `Email rate limit` / `Signup rate limit` → “Too many attempts. Try again in a few minutes.”
  - `User already registered` → “An account with this email already exists. Sign in instead.”
  - `Email not confirmed` → “Check your email and open the confirmation link, then sign in.”
- If we don’t recognize the code/message, show the original message but prefix with “Sign up failed: ” so it’s clear it’s a sign-up error.

### 4. Password hint (optional)

- Under the password field, add: “At least 6 characters” (or whatever Supabase is configured for).
- Optionally validate length before calling `signUp()` and show the same message so we don’t rely only on Supabase’s error.

### 5. Config check (optional)

- If `EXPO_PUBLIC_SUPABASE_URL` or `EXPO_PUBLIC_SUPABASE_ANON_KEY` is missing, show a single “Server not configured” (or “Misconfiguration”) message instead of a generic error when sign up/sign in fails.

---

## Implementation order

1. **Implement (3) – error mapping** in `AuthScreen` for both sign-up and sign-in.
2. **Implement (2) – post–sign-up UX** when `user && !session`: switch to sign-in, prefill email, and show the “We sent a confirmation link…” copy.
3. **Add (4) – password hint** under the password field.
4. **Doc (1)** in README or a short “Auth setup” doc: “To get sign up working without confirmation, disable Confirm email in Supabase.”

Result: sign up either logs them in right away (confirmation off) or clearly tells them to confirm then sign in (confirmation on), and errors are clear instead of vague.
