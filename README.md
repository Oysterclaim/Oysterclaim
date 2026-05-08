# Oyster — Open-source settlement claim tracker (React Native / Expo)

Oyster is an open-source React Native app (Expo + TypeScript) for **discovering class action settlements**, **tracking claims**, and **filing on official settlement sites**.

It’s built to help users:
- Browse settlement opportunities by brand
- Add claims to a personal list and mark status (queued/submitted/paid)
- Jump to official claim forms to file in a browser

## How filing works
This build opens the **official claim URL** in the system browser (Safari/Chrome) and lets the user file directly on the settlement administrator’s site.

## Getting started

### Prerequisites
- Node.js + npm
- Expo CLI (installed automatically via `npx expo`)

### Install

```bash
npm install
```

### Run (development)

```bash
npx expo start
```

## Configuration
Copy `.env.example` to `.env` and fill in `EXPO_PUBLIC_*` values as needed (Supabase, OAuth, etc.). Restart the dev server after changes.

## Tech stack
- React Native + Expo
- TypeScript
- React Navigation
- Supabase (optional; controlled via `EXPO_PUBLIC_*` env vars)

## Contributing
Issues and PRs are welcome. Please avoid adding secrets or credentials to the repo.

