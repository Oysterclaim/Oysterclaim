# Contributing to OysterClaim

Thanks for helping improve the open-source settlement filing app.

## Repository layout

| Path | What it is |
|------|------------|
| `src/`, `App.tsx` | React Native / Expo application source (moving toward `apps/mobile` over time) |
| `apps/mobile/` | Mobile workspace (Android flavors, EAS, postinstall) |
| `scripts/android/` | Android dependency patch scripts (build only) |
| `tools/` | Scrapers, audits, and ops scripts (not in the APK) |
| `supabase/` | Migrations and Edge Functions |
| `scraped_data/` | Local HTML/JS captures (gitignored) |

## Prerequisites

- Node.js 20+ and npm
- For Android builds: JDK 17, Android SDK
- [Supabase CLI](https://supabase.com/docs/guides/cli) (optional, for backend work)

## Local setup

1. Clone the repo and install dependencies from the **root**:

   ```bash
   npm install
   ```

2. Copy environment template:

   ```bash
   cp .env.example .env
   ```

3. Fill in at minimum:

   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY`

   See `.env.example` for Stripe, Gmail, HIBP, and ops secrets (Edge Function secrets are set via `supabase secrets set`, not in the app `.env`).

4. Start the dev server:

   ```bash
   npm start
   ```

   Or from `apps/mobile`: `npx expo start`.

## Supabase (local database + functions)

```bash
cd supabase
supabase start          # local Postgres + Studio
supabase db reset       # apply migrations (destructive locally)
supabase functions serve
```

Use the anon/service keys printed by `supabase status` in your `.env` when developing against local Supabase.

## Quality checks

Before opening a PR:

```bash
npm run lint
npm run format
```

Git hooks (Husky) run ESLint and Prettier on staged files automatically.

## Releases (F-Droid / Play)

1. Bump `expo.version` and `android.versionCode` in `apps/mobile/app.config.js` and matching fields in `apps/mobile/android/app/build.gradle`.
2. Update `fdroid/metadata/com.oysterclaim.app.fdroid.yml`.
3. Commit, then tag and push:

   ```bash
   git tag -a v1.0.5 -m "Release version 1.0.5"
   git push origin v1.0.5
   ```

See [`fdroid/RELEASE_TAGS.md`](fdroid/RELEASE_TAGS.md) and [`fdroid/ENVIRONMENT.md`](fdroid/ENVIRONMENT.md).

## Pull requests

- One logical change per PR when possible
- Link related issues
- Do not commit `.env`, `credentials.json`, or `scraped_data/`
- Run `npm run smoke -w oysterclaim-mobile` for user-facing mobile changes when feasible

## Reporting bugs

Use the [bug report template](.github/ISSUE_TEMPLATE/bug_report.md). Include OS version, build flavor (Play / F-Droid), and steps to reproduce.

## License

Contributions are accepted under the project’s GPL-3.0-only license unless otherwise noted.
