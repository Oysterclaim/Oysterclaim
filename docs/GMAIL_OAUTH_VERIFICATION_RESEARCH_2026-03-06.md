# Gmail OAuth Verification Research
**Date:** March 6, 2026  
**Goal:** Reduce rejection risk and maximize first-pass approval probability.

## Key findings from Google docs
1. `https://www.googleapis.com/auth/gmail.readonly` is listed by Google as a **restricted** Gmail scope.
2. Restricted-scope apps go through stricter verification, and server-side storage/processing may trigger a required third-party security assessment.
3. Verification timelines are not instant for external apps:
   - basic verification often starts around ~10 business days
   - restricted-scope paths can extend to multiple weeks
4. Reviewers expect clear, consistent artifacts:
   - homepage explains app and why data access is needed
   - privacy policy is public and detailed
   - demonstration video shows real in-app flow and scope usage
   - scope justification is specific and non-generic
5. Mobile OAuth should use secure system browser/session patterns and correct redirect URI setup.

## What this means for Claimly
1. "Instant verification" is unlikely with public external `gmail.readonly`.
2. Best path is one-pass completeness:
   - exact and consistent disclosure copy,
   - accurate flow video,
   - correct redirect and domain configuration,
   - minimal scope footprint.

## One-pass controls now in this repo
1. In-app Gmail disclosure modal with Limited Use statement.
2. In-app disconnect action that removes stored token and attempts Google revoke.
3. Privacy policy updated to explicit Gmail data-use scope and retention/deletion behavior.
4. Homepage text updated to explain Gmail need for claim-detail extraction.
5. Hosted OAuth bridge route added at `site/auth/gmail/index.html`.
6. `.env.example` updated to default to `https://tryclaimly.app/auth/gmail`.

## Sources
1. OAuth app verification overview:
   - https://support.google.com/cloud/answer/9110914
2. OAuth verification requirements:
   - https://support.google.com/cloud/answer/13463073
3. OAuth verification FAQs and timing:
   - https://support.google.com/cloud/answer/13807380
4. Gmail API scope classifications:
   - https://developers.google.com/workspace/gmail/api/auth/scopes
5. Google API Services User Data Policy / Limited Use:
   - https://developers.google.com/terms/api-services-user-data-policy
6. OAuth native app guidance:
   - https://developers.google.com/identity/protocols/oauth2/native-app
