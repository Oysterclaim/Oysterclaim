# "Continue with Google" – one client, two redirects

You only have **one** Google OAuth client (the Gmail one). You use the **same** Client ID and Client Secret for Supabase "Sign in with Google". You just add Supabase’s redirect URL to that same client.

---

## 1. Google Cloud Console (your existing client)

1. Go to [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services** → **Credentials**.
2. Open your **OAuth 2.0 Client ID** (the one you use for Gmail / tryclaimly).
3. Under **Authorized redirect URIs**, you should already have:
   - `https://tryclaimly.app/auth/gmail` (for Gmail in the app)
4. **Add one more** redirect URI (for Supabase “Sign in with Google”):
   - `https://nfgefnekyebjinpohqqt.supabase.co/auth/v1/callback`  
   (Use your real project ref if different: it’s in your Supabase project URL.)
5. Save.

So that **one** client now has two redirect URIs: one for Gmail, one for Supabase.

---

## 2. Get Client ID and Client Secret

Still in **Credentials** → your OAuth 2.0 Client ID:

- **Client ID** – copy it (looks like `xxxxx.apps.googleusercontent.com`).
- **Client secret** – if you don’t see it, click the client, then create or copy the secret.

You’ll paste these into Supabase in the next step.

---

## 3. Supabase Dashboard (Google provider)

1. Go to [Supabase Dashboard](https://supabase.com/dashboard) → your project.
2. **Authentication** → **Providers** → **Google**.
3. Turn **Google** **ON**.
4. Paste:
   - **Client ID** = the one from step 2 (same as your Gmail client).
   - **Client Secret** = the one from step 2 (same client).
5. Save.

Supabase will use the redirect URI you added in step 1 (`https://...supabase.co/auth/v1/callback`) when the user clicks “Continue with Google”.

---

## 4. Supabase redirect allowlist

1. In the same project: **Authentication** → **URL Configuration**.
2. Under **Redirect URLs**, add (if not already there):
   - `claimly://auth/callback`
3. Save.

So:

- **Google Cloud**: one client, two redirect URIs (tryclaimly + Supabase).
- **Supabase**: Google provider = that client’s ID + secret; Redirect URLs include `claimly://auth/callback`.

After this, “Continue with Google” in the app should open Google, then redirect back to the app.

---

## 5. Troubleshooting: 500 error or "loads forever" after picking account

If you see **Google's "500. That's an error"** (or the page loads forever after you click an account), check:

1. **Redirect URI in Google Cloud must match exactly**
   - In **Credentials** -> your OAuth client -> **Authorized redirect URIs** you must have exactly:
     - `https://nfgefnekyebjinpohqqt.supabase.co/auth/v1/callback`
   - No trailing slash, no typo, same protocol (https). Use your real Supabase project ref if different.

2. **Client type**
   - The OAuth client used for Supabase must be a **Web application** client (not "Desktop" or "Android"). Supabase runs a web OAuth flow; Google must have the Supabase callback URL as a **Web** redirect URI.

3. **PKCE (S256)**
   - The app polyfills Web Crypto so Supabase can use S256 instead of `plain`. If you previously saw "Code challenge method will default to use plain" in the console, restart the app after the polyfill so new sign-in attempts use S256.

4. **Retry**
   - After fixing redirect URI or client type, try sign-in again in a normal browser (e.g. copy the sign-in link and open on PC) to confirm the 500 is gone before testing in the app.
