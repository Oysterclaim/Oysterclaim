# tryclaimly.app – static pages

This folder contains pages to host at **https://tryclaimly.app**.

## Files

- **privacy.html** – Privacy Policy. Host at `https://tryclaimly.app/privacy` (or `/privacy.html` depending on your server).

## Hosting

1. **Vercel / Netlify:** Add this folder as the root of a small static site, or copy `privacy.html` into your existing tryclaimly.app project and add a route for `/privacy`.
2. **Static server:** Serve the folder and open `https://your-domain/privacy.html`, or configure the server to serve `privacy.html` for path `/privacy`.
3. **Existing tryclaimly.app repo:** Copy `privacy.html` into the appropriate path (e.g. `public/privacy.html` or the route that serves `/privacy`).

The app links to **https://tryclaimly.app/privacy** from Profile → Legal → Privacy Policy. Ensure that URL returns this page.

## Terms of Service

The privacy policy links to `https://tryclaimly.app/terms`. Add a `terms.html` (or equivalent) when you publish Terms of Service.
