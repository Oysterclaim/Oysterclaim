# OAuth redirect page for tryclaimly.app

**Supabase "Continue with Google":** Supabase redirects to **https://tryclaimly.app/auth/gmail** with the session in the **URL hash** (fragment): `#access_token=...&refresh_token=...`. Your page must redirect to the app and preserve the hash.

- Redirect to **`claimly://auth/callback`** + **`window.location.hash`** (so the app receives the tokens).

---

## 1. Add this route at `/auth/gmail`

You need a page/route at **`/auth/gmail`** that:

- When Supabase sends the user here with a hash (`#access_token=...&refresh_token=...`), redirect to **`claimly://auth/callback`** + the same hash.
- So the app can read the tokens and complete sign-in.

---

## 2. Option A — Static HTML (if you can serve a file at `/auth/gmail`)

Create **`public/auth/gmail/index.html`** (or whatever your static root is) with:

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Redirecting…</title>
  <script>
    // Supabase puts tokens in the hash; pass it through to the app
    var hash = window.location.hash || '';
    var search = window.location.search || '';
    window.location.replace('claimly://auth/callback' + hash + search);
  </script>
</head>
<body>
  <p>Redirecting back to the app…</p>
</body>
</html>
```

Ensure the URL **https://tryclaimly.app/auth/gmail** (with or without trailing slash) serves this file.

---

## 3. Option B — Next.js (App Router)

Create **`app/auth/gmail/page.tsx`**:

```tsx
import { redirect } from "next/navigation";

export default function GmailAuthPage() {
  if (typeof window !== "undefined") {
    const q = window.location.search || "";
    window.location.replace("claimly://auth/callback" + q);
    return <p>Redirecting back to the app…</p>;
  }
  redirect("claimly://auth/callback");
}
```

For Next.js, a server component can't do `window.location`. Use a client component that runs in the browser:

**`app/auth/gmail/page.tsx`** (client):

```tsx
"use client";

import { useEffect } from "react";

export default function GmailAuthPage() {
  useEffect(() => {
    const q = typeof window !== "undefined" ? window.location.search || "" : "";
    window.location.replace("claimly://auth/callback" + q);
  }, []);
  return <p>Redirecting back to the app…</p>;
}
```

---

## 4. Option C — Next.js (Pages Router)

Create **`pages/auth/gmail.tsx`**:

```tsx
import { useEffect } from "react";

export default function GmailAuthPage() {
  useEffect(() => {
    const q = window.location.search || "";
    window.location.replace("claimly://auth/callback" + q);
  }, []);
  return <p>Redirecting back to the app…</p>;
}
```

---

## 5. Option D — Vite / React (e.g. React Router)

Add a route for `/auth/gmail` that renders a component which does:

```tsx
useEffect(() => {
  const q = window.location.search || "";
  window.location.replace("claimly://auth/callback" + q);
}, []);
return <p>Redirecting back to the app…</p>;
```

---

## Checklist

1. **Google Cloud Console** → Your OAuth client → **Authorized redirect URIs** → add:  
   **`https://tryclaimly.app/auth/gmail`**

2. **tryclaimly.app** → Route `/auth/gmail` that redirects to **`claimly://auth/callback`** + current query string.

3. **claimly-native** `.env` → set:
   - `EXPO_PUBLIC_GMAIL_REDIRECT_URI=https://tryclaimly.app/auth/gmail`
   - `EXPO_PUBLIC_GOOGLE_GMAIL_CLIENT_ID=...`

Flow: app opens in-app browser → user signs in with Google → Google redirects to tryclaimly.app/auth/gmail → that page redirects to claimly://auth/callback → app receives the code. User never leaves the in-app browser until the app takes over.
