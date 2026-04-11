# Claim Catalog Deep Check

Date: 2026-03-13

Repo audited: `C:\Users\Ulofe\Downloads\claimly-native`

Primary source checked:
- `src/data/top20Claims.ts`
- `src/screens/BrowseClaimsScreen.tsx`
- `src/data/adapters/*.json`

## Summary

The live Browse catalog in this repo currently contains `65` claims.

The main problems are:
- several claims are already expired but still marked `open`
- several strong claims already exist in the repo as adapters but are not surfaced in the live catalog
- the catalog includes many entries with no adapter support while some better adapter-backed claims are missing

This means Browse is not just missing coverage. It is also carrying stale claims and inconsistent quality.

## Claims Already Expired But Still Marked Open

As of `2026-03-13`, these claims are past deadline and should not still be shown as open:

| Claim | Claim ID | Deadline | Current status |
|---|---|---:|---|
| Balance of Nature Supplements Settlement | `balance-of-nature-supplements-7df3b2e6` | 2026-03-11 | open |
| Wells Fargo Free Trial / Recurring Billing Settlement | `wells-fargo-free-trial-billing-fc314139` | 2026-03-04 | open |
| NY AG v. New York Times Subscriptions Settlement | `new-york-times-subscriptions-e3eb8652` | 2026-03-03 | open |
| Kaiser Privacy Breach Settlement | `kaiser-data-privacy-727ecb28` | 2026-03-12 | open |

Already closed and correctly marked:

| Claim | Claim ID | Deadline | Current status |
|---|---|---:|---|
| Facebook User Privacy Settlement | `facebook-user-privacy-settlement-2023-c0f9a8e1` | 2023-08-25 | closed |

## Very Soon To Expire

These are still open, but they are extremely time-sensitive and should be reviewed immediately if they stay in Browse:

| Claim | Claim ID | Deadline |
|---|---|---:|
| JustPlay Biometric Privacy (BIPA) Settlement | `justplay-bipa-biometric-illinois-33e8f9a1` | 2026-03-16 |
| Legacy Health Privacy Class Action Settlement | `legacy-health-privacy-class-action-settlement-46c4a865` | 2026-03-16 |
| California DoorDash Driver Restitution | `doordash-california-driver-restitution-3f4c2c91` | 2026-03-18 |
| Michael Kors Outlet Pricing Settlement | `michael-kors-outlet-pricing-1178b6ae` | 2026-03-20 |
| SiriusXM TCPA Telemarketing Settlement | `siriusxm-tcpa-telemarketing-6ed7b7b9` | 2026-03-21 |

## Strong Claims In Repo But Missing From Live Browse Catalog

There are `41` adapter files in `src/data/adapters`.

At least `17` adapter-backed claims are not present in `src/data/top20Claims.ts`, which means they are not available in the live Browse flow even though this repo already contains claim-specific implementation work for them.

Notable missing examples:

| Claim | Claim ID | Why it stands out |
|---|---|---|
| 23andMe Data Breach | `23andme-data-breach` | major national brand, broad consumer recognition |
| Beef Antitrust | `beef-antitrust` | broad grocery / consumer eligibility signal |
| Hyundai/Kia Airbag Control Unit | `hyundai-kia-airbag-control-unit` | large vehicle-owner population |
| Mitsubishi Airbag Control Unit | `mitsubishi-airbag-control-unit` | clear auto-owner eligibility path |
| Wells Fargo CARES Act Forbearance (California) | `wells-fargo-cares-act-forbearance-california-9d86eb69` | strong bank brand recognition |
| USC COVID Tuition | `university-of-southern-california-covid-tuition-ef9b1c49` | large named institution |
| First Commonwealth FCU Data Breach | `first-commonwealth-federal-credit-union-data-breach-c76c3afd` | already adapter-backed |
| Word & Brown Data Breach | `word-and-brown-insurance-administrators-data-breach-2b1778ec` | already adapter-backed |
| Simpson Strong-Tie Data Breach | `simpson-strong-tie-data-breach-9e2b99c6` | already adapter-backed |
| ZOA Energy | `zoa-energy-preservatives-8960d047` | consumer packaged-goods claim, easier to understand |

Other adapter-backed claims missing from the live catalog:
- `branford-manor-2318a026`
- `the-lampo-group-unwanted-texts-81affb2f`
- `amazon-prime-ftc`
- `robinhood-order-flow`
- `new-york-times-subscription`
- `kaiser-privacy`
- `toyota-airbag-control-unit`

Some of these are duplicates or older variants and should not all be revived blindly, but the gap proves the current live catalog is not aligned with the repo’s stronger claim inventory.

## Catalog Quality Mismatch

The inverse problem also exists.

Many claims in the live catalog do not have a matching adapter file in `src/data/adapters`, including a large number of newer additions. Examples:

- `pharmerica-data-breach-class-action-settlement-6d9e0b25`
- `grubhub-delivery-fees-class-action-settlement-43b0088a`
- `nissan-north-america-data-breach-settlement-867e5f34`
- `legacy-health-privacy-class-action-settlement-46c4a865`
- `northwell-health-pixel-tracking-class-action-settlement-871c22b7`
- `aetna-lgbtq-infertility-coverage-settlement-689b8e9e`
- `g-skill-ddr-4-desktop-class-action-settlement-e513acd4`

This is not automatically wrong, but it creates a messy browse experience:
- some claims are surfaced without equivalent runner/adaptation support
- some adapter-backed claims are hidden
- stale claims remain visible after expiry

## What This Means

The current Browse catalog is too inconsistent to trust as a curated surface.

Right now it has all three failure modes at once:
- stale claims still visible
- strong missing claims not surfaced
- uneven implementation depth across what is shown

## Recommended Next Pass

1. Remove or close the four already-expired `open` claims immediately.
2. Review all claims with deadlines on or before `2026-03-21` and decide whether they still deserve top-level Browse visibility.
3. Reconcile `src/data/top20Claims.ts` against `src/data/adapters/*.json`.
4. Promote the best adapter-backed missing claims into Browse first.
5. De-duplicate older aliases and alternate IDs before adding more.
6. Add a verification field or `last_verified_at` style tracking so this does not drift again.

## Best Candidate Set For Promotion Next

If the goal is to improve Browse quickly with stronger recognizable claims, the best first review set is:

- `23andme-data-breach`
- `beef-antitrust`
- `hyundai-kia-airbag-control-unit`
- `mitsubishi-airbag-control-unit`
- `wells-fargo-cares-act-forbearance-california-9d86eb69`
- `university-of-southern-california-covid-tuition-ef9b1c49`
- `first-commonwealth-federal-credit-union-data-breach-c76c3afd`
- `word-and-brown-insurance-administrators-data-breach-2b1778ec`

Those are not necessarily the final ranking, but they are the clearest examples of good claim inventory already sitting in this repo and not being used properly.
