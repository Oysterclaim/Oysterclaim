# Adapter Scaffolds

These JSON files are starter drafts for new claim adapters.

- They are intentionally **not** registered in `src/lib/adapters/index.ts` yet.
- This keeps current runtime behavior stable while we iterate selector mappings.
- Once a scaffold has validated selectors and instructions, promote it by:
  1. Renaming/moving to a numbered `claim-XX-...json` file in `src/data/adapters/`.
  2. Registering it in `src/lib/adapters/index.ts`.
  3. Running full claim-flow QA in Expo Go/device.
