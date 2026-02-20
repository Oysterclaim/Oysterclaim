# Onboarding Design

## Goal

- **First launch only**: Show onboarding when the user has never completed it.
- **Collect**: name, email, address, phone → save to Profile.
- **Optional**: "Connect Gmail to track payments" (skip allowed).
- **Explain value**: What Claimly does, how easy it is.
- **No paywall moment**: Reassure that the app is free to use (fee only when they get paid).

---

## First-launch check

Use an explicit flag so we don't rely on "profile has data" (which could be cleared).

- **Storage**: e.g. `claimly_onboarding_completed_v1` in AsyncStorage (`true` when done).
- **App startup**: Before showing main app, check this flag. If not set → show onboarding stack. When user finishes last step → set flag, then navigate to main app (Claims).
- **Result**: Onboarding shows only on first launch (or after app reinstall / cleared data).

---

## Implemented flow (order of screens/steps)

| Step | Screen / moment | Purpose |
|------|-----------------|--------|
| 0 | **Welcome** | Logo "claimly". Punch: "Class action money is out there. Most of it stays there." Art: `problem-art/money.png`. Sub: "We find the claims. We fill the forms. You tap submit and wait for a check." Expandable "How it works" (3 bullets); tap to expand. [Next]. |
| 1 | **Claims missed** | Title: "Claims go unclaimed every year." Left-aligned stats: "In the US Alone — **$35 billion**" and "The average adult — **$400**" (amounts large + green). Image: `problem-art/dashboard-collage.png`. "How about you?" [Next]. |
| 2 | **No paywall** | "Simple as that." / "No paywall moment" / "no pay no fee". Art: `problem-art/handshake.png`. [Next]. |
| 3 | **Your info** | Form: first name, last name, email, phone, street, city, state/region, postal code, country. Save to Profile. Next → step 4. |
| 4 | **Connect Gmail (optional)** | Connect / Skip; Connect shows "Coming soon". Either path → step 5. |
| 5 | **You're set** | "You're all set." [Get started] → `setOnboardingCompleted()`, then main app (Claims). |

---

## Implementation notes

- **Profile**: Reuse existing `ProfileData` and `writeProfile()`. No new profile fields.
- **Onboarding state**: New helper (e.g. `src/storage/onboarding.ts`): `hasCompletedOnboarding()`, `setOnboardingCompleted()`.
- **App entry**: In `App.tsx`, use a small "gate" that:
  - Reads `hasCompletedOnboarding()` (async).
  - If `true` → render current main stack (Claims as initial route).
  - If `false` → render onboarding stack (no header, full-screen steps).
- **Onboarding stack**: Single flow `OnboardingFlow` with steps 0–5: Welcome (logo, punch, money art, expandable "How it works") → Claims missed (left-aligned stats, big green $ amounts, collage, "How about you?") → No paywall ("Simple as that.", handshake art) → Profile (form) → Gmail (Connect / Skip) → Done (Get started → set flag, main app).

**Gmail OAuth & payout tracking**: See **docs/gmail-oauth-and-tracking.md**. Chosen direction: **in-app browser only** (user never leaves the app), **Option A** (backend does real payout detection; token stored server-side), **Supabase** for auth (login if not already logged in) and for storing the Gmail token. Onboarding copy: "Track your claims seamlessly" + one button [Connect Gmail]; still discussing implementation.

---

## Copy (as implemented)

- **Welcome**: "Class action money is out there. Most of it stays there." / "We find the claims. We fill the forms. You tap submit and wait for a check." Expandable "How it works" (3 bullets); "Tap for more (1 of 3)" → "You got it. 👉" when fully expanded.
- **Claims missed**: "Claims go unclaimed every year." "In the US Alone — $35 billion" / "The average adult — $400" (numbers big + green). "How about you?"
- **No paywall**: "Simple as that." / "No paywall moment" / "no pay no fee"
- **Profile**: Form only; advance when first name, last name, email are filled.
- **Gmail**: Connect shows "Coming soon"; [Skip] allowed.
- **Done**: "You're all set." [Get started]

---

## Layout and assets

- **Problem art**: Project root `problem-art/` — `money.png` (welcome), `handshake.png` (no paywall), `dashboard-collage.png` (claims missed). Not under `assets/`.
- **Claims-missed step**: Stats left-aligned; dollar amounts use `statAmount` (e.g. 28px, green `colors.secondary`); space between the two stat lines; "How about you?" left-aligned under the collage.
- **Dots**: Step indicators (three dots) on steps 0, 1, 2 only.

## Resolved / open

- **Gate**: Enabled in `App.tsx` — `hasCompletedOnboarding()` on startup; returning users skip onboarding.
- **Value screens**: Three before profile — Welcome, Claims missed, No paywall.
- **Profile**: Single long form; advance when first name, last name, email are non-empty.
- **Gmail**: Placeholder ("Coming soon"); real OAuth can be added later.
- **Animation**: No step animation for MVP.
