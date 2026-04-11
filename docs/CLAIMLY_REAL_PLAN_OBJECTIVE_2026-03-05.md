# Claimly - The Real Plan (Objective Version)
**Date:** March 5, 2026  
**Status:** Operating spec. Measurable execution only.

Companion docs:
- Narrative/change log: `docs/CLAIMLY_TODAY_VS_YESTERDAY_2026-03-04.md`
- Operator SQL checklist: `docs/CLAIMLY_OPERATOR_DASHBOARD_SQL_CHECKLIST_2026-03-05.md`
- Reviewed checkpoint + closed-test gate: `docs/CLAIMLY_REVIEWED_SIGNAL_AND_CLOSED_TEST_READINESS_2026-03-05.md`
- Tracker migration source: `supabase/migrations/20260305090000_claim_filing_tracker_v1.sql`

---

## 1) Mission
Build a durable claim-filing business by maximizing **qualified filed claims** and improving evidence quality over time, then convert that track record into administrator pilot access.

---

## 2) Product Truth (as of March 5, 2026)
What is working:
- In-app filing via WebView runner with profile prefill.
- Encrypted local secrets vault for notice IDs/PINs.
- Active settlement catalog and filing routes.
- Brand-picker cold start without Gmail.
- Gmail OAuth connect flow + sync pipeline.
- Claim submission tracking table (`user_claim_submissions`).
- Gmail-connect gate after first submitted claim (soft gate).

What is not fully landed:
- Google OAuth review outcome risk.
- Discovery quality without Gmail remains lower-confidence.
- No external-scale stranger filing volume yet.
- Administrator integration is not yet formalized.

---

## 3) North Star Metric
Use one primary metric:

**QFC = Qualified Filed Claims**

Definition:
- A claim with status `submitted_user` (or later state) **and** evidence tier assigned.

Evidence tiers:
- `T0_attested`: user attestation only.
- `T1_notice_secret`: claim ID/PIN captured.
- `T2_gmail_receipt`: Gmail-backed receipt/purchase evidence.
- `T3_gmail_notice_plus_receipt`: both notice secret + receipt-backed signals.

Operational weighting (for planning only):
- `T0=1.0`, `T1=1.3`, `T2=1.6`, `T3=2.0`

Derived score:
- **Weighted QFC = sum(tier_weight per filed claim)**

---

## 4) Objective Dashboard (Minimum)
Track daily and 7-day rolling:
- `total_claims_filed`
- `claims_per_user` (avg, p50, p90)
- `gmail_connected` yes/no
- `settlement_name` per filed claim
- `evidence_tier` distribution (`T0/T1/T2/T3`)

Current implementation base:
- `ops_claim_filing_tracker_v1`
- `ops_claim_filing_summary_v1`
- `ops_claim_filing_phase_exit_v1` (one-row readiness check for phase thresholds)
- `user_claim_submissions.evidence_tier` (default writes start at `T0_attested`)

---

## 5) Gate Strategy (Objective)
Gate policy:
- Claim 1 remains free-flow.
- Starting after first submitted claim: show Gmail connect interstitial when user is not connected.
- Interstitial must allow skip (`Not now`) to avoid hard conversion collapse.
- Re-prompt on next claim-add/open-form action until connected.

Purpose:
- Increase evidence quality and discovery depth, not immediate monetization.

Stripe policy:
- Keep payout-linked collection operational in background.
- Do not put early growth friction on claim 1/2.
- Reintroduce stronger Stripe friction only after evidence and pipeline maturity.

---

## 6) Phase Plan with Exit Criteria
## Phase 1 - Volume Build (Now to Month 2)
Goal:
- Build filing pipeline and baseline evidence coverage.

Exit criteria:
- `>= 250` total filed claims.
- `>= 75` unique filing users.
- `>= 35%` claims from Gmail-connected users.
- `>= 50%` claims at `T1+` evidence.

## Phase 2 - Evidence Upgrade (Month 2 to Month 3)
Goal:
- Convert attested pipeline into defensible verified pipeline.

Exit criteria:
- `>= 500` total filed claims.
- `>= 50%` Gmail-connected filing users.
- `>= 65%` claims at `T1+`.
- `>= 35%` claims at `T2+`.

## Phase 3 - Infrastructure + Admin Entry (Month 3+)
Goal:
- Turn proof into administrator pilot conversations and enforceable economics.

Pilot outreach trigger:
- `>= 500` filed claims.
- `>= 40%` claims at `T2+`.
- Duplicate/fraud anomaly rate below agreed threshold.
- Agent authorization language live in terms.
- Admin data packet prepared (CSV + evidence summary + fraud controls).

---

## 7) Administrator Readiness Checklist
Must-have before outreach:
- Volume history by week.
- Evidence-tier breakdown.
- Per-claim lineage (submission + evidence references).
- Fraud controls narrative (identity, dedupe, guardrails).
- Terms language covering authorized filing on user behalf.

Nice-to-have for pilot acceleration:
- Administrator-specific export mapper.
- Security controls readiness checklist (SOC2 path documented).
- E&O insurance plan with timing and budget.

---

## 8) Daily Operating Order (Execution)
Priority order:
1. Increase QFC today.
2. Improve evidence tier mix.
3. Maintain filing reliability.
4. Expand acquisition channels.

Today-level actions should map directly to:
- `QFC up`
- `T2/T3 mix up`
- `failure rate down`

---

## 9) Failure Modes (Explicit)
Critical risks:
- Content/distribution consistency drops.
- Filing runner reliability degrades and submission rate falls.
- OAuth delays stall evidence improvements.
- Legal/compliance gaps block administrator progress.

Kill condition is not low vanity metrics.
Kill condition is sustained inability to grow QFC and evidence quality simultaneously.

---

## 10) Weekly Review Template
Every week answer with numbers:
- How many new filed claims?
- How many unique filers?
- Gmail-connected share?
- Evidence-tier distribution?
- Top settlements by filed volume?
- Submission failure rate trend?
- What changed this week that moved QFC?

If metric movement is unclear, work is not prioritized correctly.

---

## 11) This Week (Objective Commitments)
- Keep Gmail post-claim gate live and measurable.
- Keep filing tracker views live and used.
- Publish closed beta acquisition posts.
- Personally onboard and follow up every new tester.
- Add evidence-tier tagging to submission reporting path.

---

This document is the operating baseline for execution decisions from March 5, 2026 onward.
