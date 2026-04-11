# Brand Picker P0 Verification Brief
Date: 2026-03-03
Seed: `docs\brand_picker_seed_v1_2026-03-03.json`

## Scope
1. Verify top-priority brands first (5 rows).
2. Confirm URL health, redirects, form accessibility, deadline validity.
3. Set final route mode and result in the checklist CSV.

## P0 Queue
1. USC | university-of-southern-california-covid-tuition-ef9b1c49 | claim: https://uscremotelearninglawsuit.com/ | info: https://uscremotelearninglawsuit.com/
2. First Commonwealth FCU | first-commonwealth-federal-credit-union-data-breach-c76c3afd | claim: https://forms.ksacms.com/efiling/fr/eform/fcfcusettlement_claimform/new | info: https://fcfcusettlement.com/
3. Word & Brown | word-and-brown-insurance-administrators-data-breach-2b1778ec | claim: https://www.wbiasettlement.com/Login | info: https://www.wbiasettlement.com/
4. Wells Fargo | wells-fargo-cares-act-forbearance-california-9d86eb69 | claim: https://www.caresactlitigation.com/ | info: https://www.caresactlitigation.com/
5. ZOA Energy | zoa-energy-preservatives-8960d047 | claim: https://forms.ksacms.com/efiling/fr/singlepage/gershzon_v_zoa/new?form-version=1 | info: https://zoasettlement.com/

## Completion Definition
1. `check_result` filled (`pass`, `warn`, or `fail`).
2. `check_route_mode_final` set (`adapter`, `generic`, `external_only`, `track_only`).
3. `notes` includes blocker/reason if not pass.

