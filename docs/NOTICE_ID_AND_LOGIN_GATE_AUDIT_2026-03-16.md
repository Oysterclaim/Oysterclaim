# Notice ID / Login Gate Audit

Date: March 16, 2026
Repo: `C:\Users\Ulofe\Downloads\claimly-native`

## Purpose

This audit exists to answer a stricter question than the current app metadata:

- not just "which claims do we currently mark as notice-gated?"
- but "which claims in the local catalog actually behave like login / notice / PIN flows, and what recovery path exists when a user does not have the ID?"

This matters because a generic "Need a notice ID" gate is only useful if it reflects the real official flow for that settlement.

## Current state

Local catalog count:

- total claims in `TOP20_CLAIMS`: `74`
- explicitly marked `requires_notice_id: true`: `14`

Before this pass, the app only explicitly modeled `10`.

This audit added metadata for four more claims:

- `AAA`
- `Aetna`
- `District of Columbia title insurance`
- `Kittles`

## Confirmed explicit notice/login-gated claims

These are now explicitly modeled in `src/data/top20Claims.ts`:

1. `justplay-bipa-biometric-illinois-33e8f9a1`
2. `toyota-of-north-miami-unwanted-texts-996804c4`
3. `wells-fargo-free-trial-billing-fc314139`
4. `new-york-times-subscriptions-e3eb8652`
5. `capital-health-data-breach-f4f45114`
6. `kaiser-data-privacy-727ecb28`
7. `doordash-california-driver-restitution-3f4c2c91`
8. `tinder-age-discrimination-california-9ad65f2b`
9. `grubhub-delivery-fees-class-action-settlement-43b0088a`
10. `doordash-restaurant-listings-chicago-city-settlement-dc7edbdc`
11. `aaa-insurance-class-action-settlement-bd11e698`
12. `aetna-lgbtq-infertility-coverage-settlement-689b8e9e`
13. `district-of-columbia-title-insurance-settlement-177452ec`
14. `kittles-home-furnishings-data-breach-class-action-settle-3fc386cf`

## What was newly confirmed in this pass

### AAA

Official flow:

- login-style page
- asks for `Unique ID` and `PIN`
- also indicates users can contact the administrator or request a paper claim form

Result:

- should be modeled as notice-gated
- should allow a recovery path

### Aetna

Official flow:

- URL itself is `claim-form-login`
- login-style gate
- should not be treated like a generic open claim form

Result:

- should be modeled as notice-gated
- recovery path should be contact-admin based until a better direct alternate path is verified

### District of Columbia title insurance

Official flow:

- claims-administrator login page
- asks for `Claim Number` and `PIN`
- also appears to support alternate identity verification for some users

Result:

- should be modeled as notice-gated
- should allow a no-notice / alternate path

### Kittles

Official flow:

- claim-form-login flow
- claimant ID gate
- contact-admin path exists for users without the mailed credentials

Result:

- should be modeled as notice-gated
- should allow a recovery path

## Remaining likely suspects not yet fully modeled

These are not patched yet as explicit `id_requirements`, but they are strong candidates for later live review because the adapter layer already suggests gated credentials.

### High-priority adapter-backed suspects

1. `amazon-prime-d31838ae`
   - adapter contains `login_claim_id_pin`
   - likely there is an ID/PIN path even if the public flow is broader
   - needs live verification before promoting to hard metadata

2. `robinhood-order-flow-8bb59ae1`
   - adapter expects `class_member_id`
   - this may be a settlement-login shortcut, not necessarily a universal hard gate
   - needs live verification

3. `simpson-strong-tie-data-breach-9e2b99c6`
   - adapter expects `notice_id` + `pin`
   - strong candidate for explicit notice gate

4. `the-lampo-group-unwanted-texts-81affb2f`
   - adapter expects `notice_id` + `pin`
   - strong candidate for explicit notice gate

5. `first-commonwealth-federal-credit-union-data-breach-c76c3afd`
   - adapter expects `class_member_id`
   - likely gated, but still needs direct live confirmation

6. `word-and-brown-insurance-administrators-data-breach-2b1778ec`
   - adapter expects `unique_id` + `passcode`
   - strong candidate for explicit notice gate

## Important distinction

Not every extra required secret means "notice-gated settlement".

Examples:

- VIN last 7
- repair receipt / account number
- class-member identifier used only on one branch

So later passes should keep these buckets separate:

- true notice/login gate
- optional shortcut credential
- non-notice proof / eligibility input

## What the app should do with this later

The app should not only know that a claim needs an ID. It should know the recovery path.

Longer-term metadata shape should support:

- `requires_notice_id`
- `allows_filing_without_notice`
- `primary_label`
- `secondary_label`
- `no_notice_path_url`
- `no_notice_message`
- possible future fields:
  - admin email
  - admin phone
  - paper-form URL
  - alternate identity-verification mode

That would let the notice gate tell the truth per claim:

- `Use your Claim Number and PIN`
- `Request your ID from the administrator`
- `Download the paper claim form`
- `Continue with email + ZIP`

instead of one generic flow.

## Recommended next review pass

Audit these six adapter-backed suspects live:

1. Amazon Prime
2. Robinhood
3. Simpson Strong-Tie
4. Lampo Group
5. First Commonwealth FCU
6. Word & Brown / WBIA

Goal for each:

- confirm whether the official claim path truly requires notice credentials
- confirm whether there is a real alternate path
- patch `top20Claims.ts` only after that verification

## Bottom line

The app no longer undercounts notice/login-gated claims as badly as before.

Current tracked count:

- `14` explicit notice/login-gated claims out of `74`

But that is still probably not the final number.

There is a second bucket of adapter-backed suspects that should be treated as pending review rather than silently ignored.
