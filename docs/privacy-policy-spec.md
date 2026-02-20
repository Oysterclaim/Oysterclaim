# Claimly Privacy Policy – Specification

This doc specifies what the Claimly privacy policy must cover and how it maps to the product. Use it to draft the legal text and to keep the in-app policy (e.g. links, consent) consistent.

---

## 1. Purpose of the policy

- **Who it’s for:** Claimly app users (and visitors to any Claimly website).
- **What it does:** Explains what data we collect, why, where it’s stored, who we share it with, how long we keep it, and what rights users have.
- **Where it appears:** Link in app (e.g. Profile or sign-up/onboarding), and on any marketing/landing site. One canonical URL (e.g. `https://tryclaimly.app/privacy` or `/legal/privacy`) so in-app and web point to the same policy.

---

## 2. Data we collect and use (map to product)

### 2.1 Account and identity (when auth is enabled)

| Data | Where stored | Purpose |
|------|----------------|--------|
| Email, password (hashed) or OAuth identity | Supabase Auth | Sign-in, account recovery, linking data to a user |
| Session tokens | Supabase / device | Keep user logged in |

**Policy must say:** We use Supabase for authentication. If you sign in with Google, we receive your email and basic profile from Google per their OAuth scope. We do not use your account data for advertising.

### 2.2 Profile (filing and contact info)

| Data | Where stored | Purpose |
|------|----------------|--------|
| First name, last name | Device (AsyncStorage) | Prefill claim forms |
| Email, phone | Device (AsyncStorage) | Prefill forms, contact |
| Street, city, region, postal code, country | Device (AsyncStorage) | Prefill claim forms |

**Policy must say:** Profile data is stored on your device so we can prefill settlement claim forms. We do not upload your full profile to our servers unless a feature explicitly syncs it (e.g. future “sync across devices”). You can edit or clear it in Profile at any time.

### 2.3 Sensitive / vault data

| Data | Where stored | Purpose |
|------|----------------|--------|
| Claim IDs, PINs, account numbers, SSN last 4, VIN, etc. | Device only (SecureStore) | Prefill claim forms; never sent to our servers in plaintext |

**Policy must say:** Sensitive details (claim IDs, PINs, etc.) are stored only on your device in an encrypted store. We never transmit or store these on our servers. You can delete them from the vault in Profile.

### 2.4 Claims and queue

| Data | Where stored | Purpose |
|------|----------------|--------|
| List of claim IDs you added to your queue | Device (AsyncStorage) | Show “Your claims” and status |
| Status per claim (e.g. queued, submitted, paid) | Device (AsyncStorage) | Track what you’ve filed and remind you |

**Policy must say:** Your claim list and status are stored on your device so we can show your queue and deadlines. We do not send this list to our servers unless we add an optional sync feature later (we’d ask consent and update the policy).

### 2.5 Gmail (optional, when feature is on)

| Data | Where stored | Purpose |
|------|----------------|--------|
| Gmail OAuth refresh token | Supabase table `gmail_tokens` (per user_id) | Read your email to detect settlement payout emails and update status |

**Exact scope for Google verification / fast-track:** We request **only** this scope:

- **`https://www.googleapis.com/auth/gmail.readonly`** – Read-only access to Gmail (view messages and metadata). We do **not** request send, modify, or delete.

**What we use it for:** To detect settlement-related emails (e.g. “Your claim has been paid”) so we can update your claim status in the app. We do not use it for advertising, marketing, or selling data. We do not read email beyond what’s needed for that purpose.

**Policy must say:** If you connect Gmail, we request read-only access (Gmail read scope). We store a secure token and use it only to detect settlement payout emails and update your claim status. We do not read email for advertising. You can revoke access in your Google account or in the app when we add that control.

### 2.6 Onboarding and preferences

| Data | Where stored | Purpose |
|------|----------------|--------|
| “Onboarding completed” flag | Device (AsyncStorage) | Avoid showing onboarding again |

**Policy must say:** We store a simple flag on your device to remember that you’ve completed setup. No server sync required.

### 2.7 Usage of third-party sites (filing)

When you file a claim, you use in-app WebViews or links to settlement administrators’ sites. Those sites have their own privacy policies.

**Policy must say:** Filing may open third-party websites (e.g. settlement administrators). We may prefill forms with your profile/vault data that you choose to submit to those sites. Your use of those sites is governed by their privacy policies, not ours.

---

## 3. What we do *not* do

- **No selling data:** We do not sell your personal data.
- **No advertising use:** We do not use your data for third-party advertising or ad profiling.
- **No server-side profile/vault:** Profile and vault data live on device unless we add an explicit sync feature (with consent and policy update).

---

## 4. Third parties and subprocessors

| Party | Role | Data they get |
|-------|------|----------------|
| Supabase | Auth, DB (e.g. gmail_tokens when used) | Account/session data; Gmail token if you connect Gmail |
| Google | OAuth (sign-in, optional Gmail) | We receive email/profile or Gmail access per your consent |
| Settlement administrators | External sites you visit to file | Whatever you submit on their forms (we may prefill from profile/vault) |
| Hosting / infra | App distribution, optional analytics/crash | As needed (e.g. Expo, app stores); no sensitive vault data |

**Policy must say:** We use Supabase for authentication and (when you connect Gmail) to store a secure Gmail token. We use Google for sign-in and optional Gmail. When you file a claim, you may submit data to settlement administrators; they are independent data controllers. We list key subprocessors and will update the policy if we add or change them.

---

## 5. Retention and security

- **On device:** Profile, queue, vault, onboarding flag – until you delete the app data or use in-app delete (e.g. clear vault, clear profile).
- **Supabase:** Account and session as long as the account exists; Gmail token until you revoke or delete account. Specify that we retain for as long as needed to provide the service and comply with law, then delete or anonymize.
- **Security:** We use standard practices (HTTPS, SecureStore for secrets, no logging of vault contents). No guarantee of “perfect” security; we describe measures and recommend you protect your device and account.

---

## 6. User rights

- **Access:** You can see profile and queue in the app; vault shows hints only, not full secrets.
- **Correction:** Edit profile in Profile; update or remove vault items.
- **Deletion:** Delete vault items; clear profile; delete account (when we add it) and we delete account data and Gmail token from our systems. Device data is removed when you uninstall or clear app data.
- **Opt-out of Gmail:** Revoke in Google account or (when we add it) in app.
- **Export:** (Optional for v1.) We may add “export my data” later; policy can reserve the right to provide export in a reasonable format.

**Jurisdiction-specific:**  
- **California (CCPA/CPRA):** Right to know, delete, correct, opt-out of “sale”/sharing (we don’t sell; state that).  
- **EU/UK (GDPR):** Legal bases (contract, consent for Gmail), right to access, rectification, erasure, portability, object, restrict processing; right to complain to a supervisory authority. Mention international transfer if Supabase/Google process outside EU (e.g. standard contractual clauses).

---

## 7. Children and eligibility

- We do not knowingly collect data from children under 13 (or 16 in EU if we target EU). The app is for adults who are eligible to file claims.
- **Policy must say:** Claimly is not intended for minors; we do not knowingly collect their data. If we learn we have done so, we will delete it.

---

## 8. Changes and contact

- **Updates:** We may update the policy; we’ll post the new version and, for material changes, notify (e.g. in-app or email) and/or ask consent where required by law.
- **Contact:** One clear contact for privacy (e.g. `privacy@tryclaimly.app` or a contact form). Include in policy and in app (e.g. Profile → “Privacy policy” link → contact at bottom).

---

## 9. Arbitration and dispute resolution (Terms of Service)

**Privacy Policy vs Terms of Service:** The **Privacy Policy** describes how we handle data. **Arbitration, class-action waivers, and “agreement to use the app”** belong in **Terms of Service** (or “Terms of Use”), not in the Privacy Policy. Many apps have both: Privacy Policy for data; ToS for legal relationship, liability, and dispute resolution.

**Arbitration:** It’s common to include in ToS:

- **Arbitration agreement** – Disputes are resolved by binding arbitration (e.g. AAA or JAMS) instead of court, with narrow exceptions (e.g. small-claims court, injunctive relief).
- **Class-action waiver** – Users agree to bring claims only individually, not as a class or collective action.

**Why it’s used:** Such clauses can make it harder to be sued in court or in a class action; disputes are channeled into individual arbitration. Enforceability depends on jurisdiction and drafting (e.g. US federal law and many state laws enforce them, but there are limits; EU/UK and some other regions may limit or invalidate them). **This is not legal advice** – have a lawyer draft or review your ToS if you want arbitration.

**Spec recommendation:**

- Add **Terms of Service** (or a single “Legal” page with ToS + link to Privacy Policy).
- In ToS, include (if desired, after legal review):
  - Governing law (e.g. Delaware or your state).
  - Arbitration clause (rules, admin body, opt-out window if you offer one).
  - Class-action waiver.
  - Limitation of liability, disclaimer of warranties, indemnification as appropriate.
- In the **Privacy Policy**, add one line: *“Use of the app is also governed by our [Terms of Service](url). Disputes and arbitration are described there.”*
- In-app: link to both Privacy Policy and ToS (e.g. Profile → “Privacy” and “Terms”).

---

## 10. In-app implementation checklist

- [ ] Link to full policy URL from Profile (and optionally onboarding).
- [ ] If we add Gmail: explicit consent screen before connecting (“We request Gmail read-only access to detect settlement payouts; see Privacy Policy”).
- [ ] If we add account deletion: flow that removes account and Gmail token from Supabase and points user to clear device data.
- [ ] Avoid logging or sending profile/vault contents to our servers or third parties except as described (prefill to user-chosen settlement sites is user-initiated).
- [ ] Link to Terms of Service from Profile and from Privacy Policy; ensure ToS includes arbitration / dispute resolution if desired (see §9).

---

## 11. Suggested policy structure (sections for draft)

1. **Introduction** (who we are, scope: app and website)
2. **Data we collect** (by category: account, profile, vault, queue, Gmail, onboarding)
3. **How we use your data** (provide service, prefill, track status, optional Gmail)
4. **Where data is stored** (device vs Supabase; no vault on server)
5. **Sharing and third parties** (Supabase, Google, settlement sites; no selling)
6. **Retention**
7. **Security**
8. **Your rights** (access, correct, delete, opt-out; CCPA/GDPR bullets)
9. **Children**
10. **International transfers** (if applicable)
11. **Changes to this policy**
12. **Contact**
13. **Reference to Terms of Service** (disputes, arbitration – see §9)

---

*Once the legal text is drafted, host it at the canonical URL and add the link in the app. Revisit this spec when adding sync, Gmail, or new subprocessors. Have a lawyer review ToS (including arbitration) and Privacy Policy before launch.*
