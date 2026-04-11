# OAuth Redirect Page for tryclaimly.app

Use this for Supabase + Google OAuth mobile callback hardening.

## Required hosted route
Serve this URL:

- `https://tryclaimly.app/auth/gmail`

That route must redirect to the mobile app callback:

- `claimly://auth/callback`

Preserve both query string and hash fragment when redirecting.

## Required behavior
When user lands on `https://tryclaimly.app/auth/gmail?...#...`, the page must immediately redirect to:

- `claimly://auth/callback?...#...`

In this repo, use:

- `site/auth/gmail/index.html`

## Required configuration
1. Google Cloud Console -> OAuth 2.0 client -> Authorized redirect URIs:
   - `https://tryclaimly.app/auth/gmail`
2. Supabase Auth -> URL Configuration -> Redirect URLs:
   - `https://tryclaimly.app/auth/gmail`
3. App env:
   - `EXPO_PUBLIC_GMAIL_REDIRECT_URI=https://tryclaimly.app/auth/gmail`

## Why this matters for verification
- Uses a verified hosted domain in OAuth flow.
- Keeps app callback path consistent for reviewer testing.
- Reduces callback mismatch errors during verification run.
