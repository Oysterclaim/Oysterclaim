# Claimly OAuth One-Hit Resubmission Pack
**Date:** March 6, 2026

## 1) Primary scope justification text (use verbatim in submission)
Claimly uses Gmail read-only access to detect settlement-related emails and extract claim details (such as claim IDs, PINs, deadlines, administrator links, and payout confirmations) so we can prefill filing fields and make claim filing effortless.

We do not send, modify, or delete email, and we do not use Gmail data for advertising.

## 2) Where this is now reflected
1. In-app pre-connect disclosure:
   - `src/components/ConnectGmailModal.tsx`
   - `src/components/GmailDataUseModal.tsx`
2. In-app disconnect control:
   - `src/screens/HubScreen.tsx`
   - `src/lib/gmailConnection.ts`
3. Privacy policy:
   - `site/privacy.html`
4. Homepage messaging:
   - `site/index.html`

## 3) Video script (2-3 minutes)
1. Start on homepage:
   - Show Claimly value and why Gmail read-only access is requested.
2. Open app and navigate to Gmail connect:
   - `Hub` -> `Connections` -> `Connect Gmail`.
3. Show in-app Gmail disclosure:
   - Tap `How Claimly uses Gmail data`.
   - Briefly show:
     - what data is read,
     - what is extracted/stored,
     - what Claimly never does,
     - Limited Use disclosure.
4. Continue to OAuth consent:
   - Tap `Continue with Google`.
   - Show Google consent screen naturally in flow.
5. Show post-connect behavior:
   - Return to app and show connected status.
   - Explain that Claimly reads settlement-related emails to extract claim details and update filing/payout tracking.
6. Show disconnect behavior:
   - Tap `Disconnect Gmail`.
   - Confirm in alert.
   - Show status updates to disconnected and explain scans stop + token deleted.
7. End:
   - Show privacy policy URL and in-app path to disconnect/review data-use details.

## 4) Submission checklist
1. OAuth consent configuration:
   - app name, logo, support email are final
   - authorized domain matches hosted policy/homepage URLs
2. Public links:
   - homepage URL
   - privacy policy URL
   - terms URL
   - account deletion/request URL
3. Scope review:
   - justify only `gmail.readonly`
   - keep language specific to claim detection and filing assistance
4. Tester instructions:
   - include test account steps to connect/disconnect Gmail
   - include exact navigation path in app
5. Consistency check:
   - no stale UI in video
   - policy copy matches in-app disclosure and submission text

## 5) Verification realities (important)
1. `gmail.readonly` is a **restricted Gmail scope** and receives stricter review.
2. External apps requesting restricted scopes can require a third-party security assessment when they store or transmit restricted-scope data server-side.
3. Review is not instant:
   - basic scope verification commonly starts around ~10 business days
   - restricted scope/security-assessment paths can take multiple weeks

## 6) Fastest route to one-pass approval
1. Keep only one restricted scope: `gmail.readonly`.
2. Ensure hosted redirect is exactly:
   - `https://tryclaimly.app/auth/gmail`
3. Keep URLs public and stable:
   - `https://tryclaimly.app/`
   - `https://tryclaimly.app/privacy`
   - `https://tryclaimly.app/terms`
   - `https://tryclaimly.app/delete-account`
4. Use one exact narrative everywhere (submission text, app disclosure, privacy policy, video).
5. Provide clear tester steps and test account credentials with pre-seeded emails showing detection and disconnect behavior.

## 7) Reviewer architecture note (include in tester instructions)
1. OAuth opens in secure auth session (system browser context), not an embedded WebView.
2. Redirect chain:
   - Google -> `https://tryclaimly.app/auth/gmail` -> `claimly://auth/callback` -> app session completion.
