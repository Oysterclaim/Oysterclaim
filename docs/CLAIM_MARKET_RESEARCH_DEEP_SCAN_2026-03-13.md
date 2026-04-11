# Claim Market Research Deep Scan

Date: 2026-03-13

Repo: `C:\Users\Ulofe\Downloads\claimly-native`

## Purpose

Do a deeper research pass on the best currently actionable claims, not just what is already in `Browse`.

This pass combines:
- the live in-app catalog in `src/data/top20Claims.ts`
- existing internal discovery work in `docs/REAL_CLAIMS_DISCOVERY_LOG_2026-03-04.md`
- same-day web research against official or court-approved settlement pages where possible

## Main Take

The app already has a lot more real claims than the name `top20Claims.ts` suggests.

The problem is not only “we need more claims.”

It is:
- some stale claims are still shown as open
- some of the strongest open claims are buried, not ranked well, or not adapter-backed
- there are still several good external additions we should evaluate next
- some attractive-looking opportunities are not actually live claim-form settlements yet and should not be mixed into Browse as if they are ready

## Immediate Cleanup

These are still marked `open` in the live catalog but are already expired as of `2026-03-13`:

| Claim | Deadline | Current app state |
|---|---:|---|
| Balance of Nature Supplements Settlement | 2026-03-11 | open |
| Wells Fargo Free Trial / Recurring Billing Settlement | 2026-03-04 | open |
| New York Times Subscriptions Settlement | 2026-03-03 | open |
| Kaiser Privacy Breach Settlement | 2026-03-12 | open |

These should be closed or removed from Browse immediately.

## Strong Open Claims Already In The App

These are among the strongest current Browse candidates already present in `src/data/top20Claims.ts` and still open:

| Claim | Deadline | Why it is strong |
|---|---:|---|
| Amazon Prime Subscription Membership Settlement | 2026-07-27 | mass-market brand, easy consumer recognition |
| Robinhood Order Flow Settlement | 2026-07-13 | major brand, clear user memory trigger |
| Hyundai/Kia Vehicle Theft Settlement | 2027-03-31 | huge consumer impact and large vehicle-owner base |
| Toyota Airbag Control Unit Settlement | 2028-12-11 | long runway, major auto-owner population |
| American Express Antitrust Settlement (Illinois) | 2026-05-19 | strong financial brand, meaningful payout potential |
| Aetna LGBTQ+ Infertility Coverage Settlement | 2026-06-29 | very meaningful value for affected users, distinctive eligibility |
| Grubhub Delivery Fees Settlement | 2026-05-12 | recognizable consumer brand and straightforward claim story |
| Dollar General Shelf Pricing Settlement | 2026-04-13 | broad consumer relevance and simple pitch |
| Panda Express Data Breach Settlement | 2026-04-10 | recognizable national brand, breach payouts can be material |
| Northwell Health Pixel Tracking Settlement | 2026-04-20 | very strong health/privacy angle |
| PharMerica Data Breach Settlement | 2026-04-27 | meaningful data-breach economics |
| LA Times Website Tracking Settlement | 2026-05-20 | familiar brand, simple privacy narrative |

## Best External Candidates To Evaluate For Addition

These do not appear to be the clearest current Browse heroes in the app, but they stood out in research as strong opportunities.

### 1. SunTrust Overdraft Fees Settlement

Why it stands out:
- very large settlement size
- strong bank brand recognition
- clear consumer-money narrative
- Georgia-only, but still one of the strongest current banking claims

Status:
- settlement is active
- claim process is notice-driven and timing is tied to final approval
- official settlement site exists: `SunTrustOverdraftClassAction.com`

Sources:
- official notice PDF: https://suntrustoverdraftclassaction.com/Content/Documents/Notice.pdf
- Top Class Actions summary: https://topclassactions.com/lawsuit-settlements/open-lawsuit-settlements/240m-suntrust-overdraft-fees-class-action-settlement/

### 2. Uprise Data Breach Settlement

Why it stands out:
- data breach category performs well because eligibility is legible
- meaningful documented-loss upside
- current open claim window

Internal discovery source:
- `docs/REAL_CLAIMS_DISCOVERY_LOG_2026-03-04.md`

Tracked URLs:
- claim form: `https://uprisedatabreachsettlement.com/claim-form/`
- source page: `https://topclassactions.com/lawsuit-settlements/open-lawsuit-settlements/4-95m-uprise-data-breach-class-action-settlement/`

Needs same-day official recheck before production seeding.

### 3. HackerOne Data Breach Settlement

Why it stands out:
- recognizable security brand
- current open claim window in internal discovery log
- up-to-$5,000 framing is strong for users

Internal discovery source:
- `docs/REAL_CLAIMS_DISCOVERY_LOG_2026-03-04.md`

Tracked URLs:
- claim form: `https://www.hackeronesettlement.com/form/claim/`
- source page: `https://www.claimdepot.com/settlements/hackerone-data-breach-settlement`

Needs same-day official recheck before production seeding.

### 4. Everest Data Breach Settlement

Why it stands out:
- current open claim window in internal discovery log-
- typical breach economics with clear reimbursement framing

Internal discovery source:
- `docs/REAL_CLAIMS_DISCOVERY_LOG_2026-03-04.md`

Tracked URLs:
- claim form: `https://www.everestdatasettlement.com/form/claim`
- source page: `https://www.claimdepot.com/settlements/everest-data-breach-settlement`

Needs same-day official recheck before production seeding.

### 5. Cathay Bank Data Breach Settlement

Why it stands out:
- recognizable financial institution
- data breach + bank is a strong match for user attention

Internal discovery source:
- `docs/REAL_CLAIMS_DISCOVERY_LOG_2026-03-04.md`

Tracked URLs:
- claim form: `https://cathaybankdatabreachsettlement.com/form/claim`
- source page: `https://www.claimdepot.com/settlements/cathay-bank-data-breach-settlement`

Needs same-day official recheck before production seeding.

### 6. Southern California Edison Utility Collections Settlement

Why it stands out:
- recognizable utility brand
- strong California consumer relevance
- differentiated category from the current Browse mix

Internal discovery source:
- `docs/REAL_CLAIMS_DISCOVERY_LOG_2026-03-04.md`

Tracked URLs:
- claim form: `https://www.utilitycollectionssettlement.com/form/claim`
- source page: `https://www.claimdepot.com/settlements/southern-california-edison-utility-collections-settlement`

Needs same-day official recheck before production seeding.

### 7. Infiniti CVT Settlement

Why it stands out:
- auto claims work well when the brand/defect is understandable
- fits Browse’s `Auto` rail cleanly

Internal discovery source:
- `docs/REAL_CLAIMS_DISCOVERY_LOG_2026-03-04.md`

Tracked URLs:
- claim form: `https://www.infiniticvtsettlement.com/form/claim`
- source page: `https://www.claimdepot.com/settlements/infiniti-cvt-settlement`

Needs same-day official recheck before production seeding.

### 8. PowerSchool Data Breach

Why it stands out:
- potentially enormous affected population
- highly recognizable breach story
- very strong discovery potential if a real administrator-hosted settlement opens

Important caution:
- today’s web check did not clearly confirm a live official settlement claim form
- current public results point more to breach notices and lawsuit activity than a clean, court-authorized live claim form

Sources:
- PowerSchool breach information: https://www.powerschooldatabreach.com/
- NYSED breach notice context: https://www.nysed.gov/data-privacy-security/powerschool-data-breach

Conclusion:
- high-interest watchlist item
- not ready to treat as a standard open settlement claim in Browse yet

## Best “Promote More Aggressively” Set From The Current App

These are already in the app and feel strong enough to rank higher or surface more prominently:

- `hyundai-kia-vehicle-theft-settlement-5cf8d3a7`
- `robinhood-order-flow-8bb59ae1`
- `amazon-prime-d31838ae`
- `visa-mastercard-discover-amex-antitrust-illinois-4b7d2f19`
- `aetna-lgbtq-infertility-coverage-settlement-689b8e9e`
- `grubhub-delivery-fees-class-action-settlement-43b0088a`
- `panda-express-data-breach-b0f10a74`
- `pharmerica-data-breach-class-action-settlement-6d9e0b25`
- `northwell-health-pixel-tracking-class-action-settlement-871c22b7`
- `dollar-general-shelf-pricing-b8b0306b`

These are stronger Browse candidates than some of the short-run or already-expired rows currently mixed into the rails.

## Good But More Niche / Region-Limited / Notice-Gated

These may still be valuable, but they should not be mistaken for broad national Browse heroes:

- DoorDash driver restitution (`CA`)
- Toyota HVAC (`CA`)
- Toyota of North Miami TCPA (`FL` / Miami-area)
- JustPlay BIPA (`IL`)
- Tinder age discrimination (`CA`)
- Aetna infertility settlement (`CA`, specific eligibility)
- DoorDash restaurant listings (`Chicago restaurants`)
- Target wage transparency (employment-specific)

These should stay, but with clearer eligibility logic and lower default visibility outside the right profile context.

## Research Standard Going Forward

When we say “best claims,” we should separate them into three buckets:

### A. Real open claim forms

These are the best Browse candidates.

### B. Notice-driven or gated official settlements

These are still valuable, but the UI should explain they may require a claim number, PIN, or settlement notice.

### C. Lawsuit / intake / watchlist opportunities

These are good for future discovery or notifications, but they should not be presented as if they are ready-to-file settlements.

## Recommended Next Move

1. Close the four expired-open claims immediately.
2. Re-rank Browse so the strongest current claims are surfaced earlier.
3. Do a production verification pass on the eight external candidates above.
4. Only after same-day official verification, promote the best of those into the live catalog.
5. Keep PowerSchool and similar mass-interest matters in a watchlist / notifications bucket until they become true settlement-admin claim programs.

## Source Notes

Official or court-approved sources checked today:
- https://www.geisingerdatasettlement.com/
- https://capitalhealthdatabreachsettlement.com/
- https://www.nghdatabreachlitigation.com/
- https://www.pmcsettlement.com/
- https://www.numotionsettlement.com/
- https://suntrustoverdraftclassaction.com/Content/Documents/Notice.pdf

Reference sources used today to confirm official settlement-site pointers or current status:
- https://topclassactions.com/lawsuit-settlements/open-lawsuit-settlements/240m-suntrust-overdraft-fees-class-action-settlement/
- https://topclassactions.com/lawsuit-settlements/open-lawsuit-settlements/2m-aetna-infertility-treatments-class-action-settlement
- https://www.classaction.org/news/2m-aetna-settlement-resolves-class-action-over-alleged-discrimination-against-lgbtq%2B-couples-seeking-fertility-treatments

Internal repo research sources:
- `docs/REAL_CLAIMS_DISCOVERY_LOG_2026-03-04.md`
- `src/data/top20Claims.ts`
