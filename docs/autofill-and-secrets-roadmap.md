# Autofill & Secrets: Making It Work Across the Board

## Where We Are Today

### Prefill (autofill)
- **Source of truth:** Profile (name, address, email, phone, country, region, postalCode) + Vault (claim_id, pin, vin, vin_last7, etc.).
- **Per-claim config:** Each adapter defines `prefill_actions` per step: **target** (byName, byId, or bySelector) + **value** (profile key, secret type, or constant).
- **Runtime:** We inject JS that finds the element, sets value, and dispatches input/change (and we handle `<select>` by value/text).
- **Capture:** For any `prefill_action` with `source: "secret"`, we attach change/blur listeners and post the value to the app → save to vault.

### Why it doesn’t “work across the board”
1. **Field names differ per settlement.** One form uses `FirstName`, another `first_name`, another `GivenName`. If the adapter has only one, we miss the others.
2. **One selector per field.** No fallbacks: if `byName: "Country"` doesn’t exist (e.g. it’s `country` or `CountryCode`), we fill nothing.
3. **Custom UI.** Dropdowns might be divs + ARIA, not `<select>`. We only handle native inputs/selects.
4. **Capture depends on adapters.** We only capture when that field is in `prefill_actions` with `source: "secret"`. New or unmapped fields (e.g. “VIN” with a different name) never get saved.
5. **No visibility.** User doesn’t see what we filled or what we couldn’t find, so debugging is guesswork.

---

## Goals

- **Prefill:** Same profile/vault data fills as many fields as possible on every claim form, with minimal per-claim config.
- **Secrets:** Whatever the user types in “secret-like” fields is saved and reused on other claims that need the same type.
- **Across the board:** New or lightly-configured claims still get useful prefill and capture, not only the ones we’ve fully mapped.

---

## Direction: Hybrid (Adapters + Heuristics)

Keep adapters as the **primary** source of “what to fill and where,” but add **fallbacks and heuristics** so we don’t depend on every field name being perfect.

---

## Pillar 1: Prefill – More Resilient and Consistent

### 1.1 Multiple selectors per logical field (adapters)

- **Today:** One target per action, e.g. `{ "byName": "FirstName" }`.
- **Change:** Allow an array of targets; try each until one matches.

```json
{
  "value": { "source": "profile", "key": "identity.first_name" },
  "targets": [
    { "byName": "FirstName" },
    { "byName": "first_name" },
    { "byId": "firstName" },
    { "bySelector": "input[placeholder*='First']" }
  ]
}
```

- **Runtime:** In `generatePrefillScript`, loop over `targets`, build a combined selector (e.g. `input[name="FirstName"], input[name="first_name"], #firstName, ...`) and run one “set value” block. First match wins, or we try each in order in the injected script.
- **Benefit:** One adapter can support multiple form designs; less breakage when a site changes a field name.

### 1.2 Canonical field set in adapters

- Define a **canonical list** of fields we always try to fill on a “claim form” step when the adapter marks it as such:  
  First name, Last name, Email, Phone, Street, City, State/Region, Postal code, Country.
- **Adapter responsibility:** For each, provide at least one target (or a list of targets as above). New claims start from this template; we only add/override where the form differs.
- **Benefit:** Consistency across claims and a clear checklist when adding a new adapter.

### 1.3 (Later) Heuristic prefill without adapter

- After adapter-driven prefill runs, optionally run a **second pass**: for each profile key (e.g. “email”), try a small set of common selectors (`input[name="email"]`, `input[type="email"]`, `#email`, etc.). Only fill if the field is still empty (don’t overwrite user or adapter).
- **Benefit:** Brand-new or partially-mapped claims still get some prefill; adapters then refine.

---

## Pillar 2: Secrets – Capture More, Reuse Everywhere

### 2.1 Capture by label/name heuristics (not only adapter)

- **Today:** We only capture when the field is listed in `prefill_actions` with `source: "secret"`.
- **Change:** In the injected script, also attach listeners to inputs that **look like** secret fields:
  - Match by **name/id/placeholder/label** (case-insensitive): e.g. `vin`, `claim id`, `pin`, `passcode`, `claim number`, `unique id`, `member id`, etc.
- When we see a match, post to the app with a **suggested type** (e.g. `vin`, `claim_id`, `pin`). App maps to vault type (reuse existing mapping) and saves.
- **Benefit:** Even if the adapter doesn’t declare that field, we still capture and store it; next time we can prefill it from vault if the adapter adds a secret action for that type.

### 2.2 One vault type, many form names

- We already map multiple adapter types to one vault type (e.g. `unique_id`, `notice_id`, `claim_number` → `claim_id`). Keep that.
- **Document** the canonical list: what vault types we have and what form labels/names we treat as that type (for both prefill and capture). Adapters can use any of those names; heuristics use the same list.
- **Benefit:** Same secret works across claims and across different form labels.

### 2.3 Adapter: multiple targets per secret

- Same as 1.1: for each secret prefill action, allow **targets** (array). E.g. VIN might be `VIN`, `VehicleIdentificationNumber`, `vin`, `VinNumber`.
- **Benefit:** One adapter works with more form variants; capture already saves to one vault type, so prefill just needs to find the field.

---

## Pillar 3: Visibility and Maintenance

### 3.1 (Optional) Prefill report

- After injection, inject a tiny script that reports back: “filled: [FirstName, Email, …]; not found: [Country, State].” App can show a one-liner: “We filled 5 fields; 2 didn’t match.”
- **Benefit:** User knows what happened; we can spot missing selectors and add them to the adapter.

### 3.2 Adapter health / coverage

- Simple checklist per adapter: for the main claim step, do we have at least one target for each of: first name, last name, email, (optional) phone, address line, city, state/region, postal code, country? Which secrets does this claim need, and do we have targets for them?
- **Benefit:** Clear “completeness” so we can improve adapters systematically.

---

## Implementation Order (Suggested)

| Priority | What | Why |
|----------|------|-----|
| 1 | **Multiple targets per prefill action** (adapters + injector) | Biggest win: one adapter survives field renames and supports multiple forms. |
| 2 | **Canonical field set + template** | Every claim form step tries the same logical fields; adapters only add/override. |
| 3 | **Capture by heuristics** (name/id/placeholder/label → vault type) | Secrets get saved even when the adapter doesn’t list that field; works “across the board.” |
| 4 | **Multiple targets per secret** in adapters | Same as 1 for secret fields; reuse vault, fewer broken prefills. |
| 5 | (Later) Heuristic prefill for empty fields | Nice-to-have for new claims. |
| 6 | (Later) Prefill report in UI | Helps debugging and adapter updates. |

---

## Summary

- **Prefill:** Stay adapter-driven, but add **multiple selectors per field** and a **canonical field set** so we’re consistent and resilient. Optionally add a second-pass heuristic for empty fields later.
- **Secrets:** Keep **one vault type per logical secret** and **adapter-driven prefill**, but add **heuristic capture** so any “secret-like” field saves to the vault and works across claims. Use **multiple targets** for secret fields in adapters.
- **Across the board:** Heuristic capture + multi-selector adapters + canonical fields means new or lightly-configured claims still get useful behavior; we then refine with adapter updates instead of starting from zero.

If you want to go deeper next, we can either (a) spec the exact “targets” array format and injector changes, or (b) define the heuristic secret field names and the mapping table (form label → vault type).
