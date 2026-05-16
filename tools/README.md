# tools

Standalone automation, scrapers, and ops utilities. **Not shipped in the mobile app.**

| Folder | Purpose |
|--------|---------|
| `scrapers/` | Settlement directory ingest (e.g. Top Class Actions) |
| `ops/` | Audits, HIBP checks, brand-domain enrichment, health checks |
| `qa/` | Smoke tests and manual QA helpers |

Run from the **repository root**, for example:

```bash
node tools/ops/audit-web-claim-filing.cjs
node tools/scrapers/ingest-tca.mjs --limit 30 --dry-run
npm run smoke -w oysterclaim-mobile
```

Android build-time patches live under `scripts/android/` (invoked by `apps/mobile` postinstall).
