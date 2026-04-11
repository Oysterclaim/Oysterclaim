# Track-Only Live URL Verification (March 7, 2026)

## What was verified live (HTTP 200)
- `visa-mastercard-discover-amex-antitrust-illinois-4b7d2f19`
  - Claim URL: `https://www.claimform.amexantitrust.com/`
- `google-play-store-antitrust-0303b989`
  - Claim URL: `https://googleplaystateagantitrustlitigation.com/`
- `facebook-user-privacy-settlement-2023-c0f9a8e1` (closed)
  - Claim URL: `https://www.facebookuserprivacysettlement.com/`
- `capital-one-credit-reports-06b2bf95`
  - Claim URL: `https://www.creditreportingsettlement.com/`

## Rows flipped in catalog (live-only reliability)
- `infiniti-cvt-settlement-2626f85f`
  - Old claim URL returned blocked (`403`) or dead alternatives.
  - New claim URL fallback: `https://www.claimdepot.com/settlements/nissan-infiniti-cvt-issues` (`200`).
- `suntrust-overdraft-fees-settlement-9fcbf1eb`
  - Old claim URL was not reliably usable.
  - New claim URL fallback: `https://www.claimdepot.com/settlements/preliminary-suntrust-overdraft-class-action` (`200`).

## Still unresolved (no trustworthy direct form found in live pass)
These remain on ClaimDepot search links by design to avoid shipping broken/non-matching form URLs:
- `hackerone-data-breach-settlement-ce65b973`
- `everest-data-breach-settlement-f0692705`
- `eqisum-data-breach-settlement-81a102d4`
- `southern-california-edison-utility-collections-settlemen-1a9b4405`
- `powerschool-data-breach-settlement-726a8e28`
- `cathay-bank-data-breach-settlement-0e1186e1`
- `smith-s-employee-data-breach-settlement-9c24321b`
- `ideal-barber-supply-data-breach-settlement-65de23da`
- `lifelock-data-breach-settlement-7d055e14`
- `choose-health-adr-practices-settlement-c5226145`
- `gamefowl-feed-antitrust-settlement-95d5738d`
- `uprise-data-breach-settlement-d6b8b1b8`
- `aadhaar-data-breach-settlement-490cf3b7`
- `easypost-data-breach-settlement-2661b81b`

## Notes
- This pass was intentionally strict: only keep URLs that are live and clearly tied to the same claim row.
- If needed, next pass can do manual row-by-row legal notice verification using settlement administrator PDFs and court notices.
