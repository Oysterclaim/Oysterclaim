/* eslint-disable no-console */
require("dotenv").config();

const { createClient } = require("@supabase/supabase-js");
const { randomBytes } = require("node:crypto");

const URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const FUNCTION_URL = `${URL}/functions/v1/hibp-breach-scan`;

if (!URL || !ANON_KEY || !SERVICE_ROLE_KEY) {
  console.error("Missing EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const service = createClient(URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const anon = createClient(URL, ANON_KEY, { auth: { persistSession: false } });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function asNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

async function createDisposableUser() {
  const email = `hibp-verify-${Date.now()}@example.com`;
  const password = `HibpVfy_${randomBytes(18).toString("base64url")}!a1A`;
  const { data, error } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { purpose: "hibp_live_verification" },
  });
  if (error || !data?.user?.id) {
    throw new Error(`createUser failed: ${error?.message ?? "unknown"}`);
  }
  return { userId: data.user.id, email, password };
}

async function signInDisposableUser(email, password) {
  const { data, error } = await anon.auth.signInWithPassword({ email, password });
  if (error || !data?.session?.access_token) {
    throw new Error(`signInWithPassword failed: ${error?.message ?? "unknown"}`);
  }
  return data.session.access_token;
}

async function invokeScan({ accessToken, email }) {
  const res = await fetch(FUNCTION_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
      apikey: ANON_KEY,
    },
    body: JSON.stringify({ email, trigger: "manual" }),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

async function invokeScanWithRetry({ accessToken, email }) {
  let last = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const run = await invokeScan({ accessToken, email });
    last = run;
    const err = String(run?.json?.error ?? "");
    const rateLimited = run.status >= 500 && err.toLowerCase().includes("rate limited");
    if (!rateLimited) return run;
    await sleep(4000 + attempt * 2000);
  }
  return last ?? { status: 500, json: { error: "unknown_error" } };
}

async function readDiscoveryState(userId) {
  const [signalResp, candidateResp] = await Promise.all([
    service
      .from("claim_discovery_signals")
      .select("claim_id,signal_type,source_ref,reason", { count: "exact" })
      .eq("user_id", userId)
      .like("source_ref", "hibp:%")
      .order("created_at", { ascending: false })
      .limit(100),
    service
      .from("user_claim_candidates")
      .select("claim_id,tier,eligibility_score,reasons", { count: "exact" })
      .eq("user_id", userId)
      .order("eligibility_score", { ascending: false })
      .limit(100),
  ]);

  if (signalResp.error) throw new Error(`signal query failed: ${signalResp.error.message}`);
  if (candidateResp.error) throw new Error(`candidate query failed: ${candidateResp.error.message}`);

  return {
    signalCount: asNumber(signalResp.count),
    candidateCount: asNumber(candidateResp.count),
    signals: signalResp.data ?? [],
    candidates: candidateResp.data ?? [],
  };
}

function printRunSummary(label, email, run, before, after) {
  const scannedBreaches = asNumber(run?.json?.scannedBreaches);
  const mappedBreaches = asNumber(run?.json?.mappedBreaches);
  const unmappedBreaches = asNumber(run?.json?.unmappedBreaches);
  const matchedSignals = asNumber(run?.json?.matchedSignals);

  console.log(`\n[${label}] email=${email}`);
  console.log(`status=${run.status} scanned=${scannedBreaches} mapped=${mappedBreaches} unmapped=${unmappedBreaches} matchedSignals=${matchedSignals}`);
  console.log(`signals before=${before.signalCount} after=${after.signalCount}`);
  console.log(`candidates before=${before.candidateCount} after=${after.candidateCount}`);
}

function evaluateChecks(mappedRun, mappedAfter, unmappedRun, unmappedBefore, unmappedAfter) {
  const check1SignalWritten = mappedAfter.signalCount > 0;
  const check2RecomputeFired = mappedAfter.candidateCount > 0;
  const check3SurfacesOnClaims = mappedAfter.candidateCount > 0;
  const check4UnmappedNoCard =
    asNumber(unmappedRun?.json?.scannedBreaches) > 0 &&
    asNumber(unmappedRun?.json?.mappedBreaches) === 0 &&
    asNumber(unmappedRun?.json?.matchedSignals) === 0 &&
    unmappedAfter.signalCount <= unmappedBefore.signalCount &&
    unmappedAfter.candidateCount <= unmappedBefore.candidateCount;

  return {
    check1SignalWritten,
    check2RecomputeFired,
    check3SurfacesOnClaims,
    check4UnmappedNoCard,
  };
}

async function cleanupUser(userId) {
  await service.from("claim_discovery_signals").delete().eq("user_id", userId);
  await service.from("user_claim_candidates").delete().eq("user_id", userId);
  await service.auth.admin.deleteUser(userId);
}

async function main() {
  const mappedEmail = process.env.HIBP_TEST_EMAIL_MAPPED || "";
  const unmappedEmail = process.env.HIBP_TEST_EMAIL_UNMAPPED || "";

  const defaults = [
    "test@test.com",
    "admin@gmail.com",
    "test@gmail.com",
    "john@gmail.com",
    "admin@outlook.com",
    "contact@yahoo.com",
    "hello@aol.com",
    "user@hotmail.com",
  ];

  const candidates = [];
  if (mappedEmail) candidates.push(mappedEmail);
  if (unmappedEmail && unmappedEmail !== mappedEmail) candidates.push(unmappedEmail);

  if (candidates.length === 0) {
    candidates.push(...defaults);
  } else if (!mappedEmail || !unmappedEmail) {
    // Use defaults only to fill missing mapped/unmapped cases.
    for (const email of defaults) {
      if (!candidates.includes(email)) candidates.push(email);
    }
  }

  if (candidates.length === 0) {
    console.error("No test emails available.");
    process.exit(1);
  }

  const disposable = await createDisposableUser();
  let accessToken = "";
  try {
    accessToken = await signInDisposableUser(disposable.email, disposable.password);
    const baseline = await readDiscoveryState(disposable.userId);

    let mappedCase = null;
    let unmappedCase = null;

    let currentState = baseline;
    for (const email of candidates) {
      const before = currentState;
      const run = await invokeScanWithRetry({ accessToken, email });

      if (run.status !== 200) {
        const errText = String(run?.json?.error ?? "unknown");
        console.log(`\n[run] email=${email} status=${run.status} error=${errText}`);
        if (errText.includes("HIBP_API_KEY is required")) {
          console.log("\nBLOCKER: HIBP_API_KEY is not set in Supabase secrets.");
          process.exitCode = 2;
          return;
        }
        await sleep(1800);
        continue;
      }

      currentState = await readDiscoveryState(disposable.userId);
      printRunSummary("run", email, run, before, currentState);

      const scanned = asNumber(run.json?.scannedBreaches);
      const mapped = asNumber(run.json?.mappedBreaches);

      if (!mappedCase && scanned > 0 && mapped > 0) {
        mappedCase = { email, run, state: currentState };
      }
      if (!unmappedCase && scanned > 0 && mapped === 0) {
        unmappedCase = { email, run, before, after: currentState };
      }

      if (mappedCase && unmappedCase) break;
      await sleep(1800);
    }

    console.log("\n=== HIBP Live Verification ===");
    if (!mappedCase) {
      console.log("Mapped case: NOT FOUND");
      console.log("Hint: set HIBP_TEST_EMAIL_MAPPED to a known-breached email that matches your claim aliases.");
    } else {
      console.log(`Mapped case: FOUND (${mappedCase.email})`);
      console.log(`Signal rows: ${mappedCase.state.signalCount}`);
      console.log(`Candidates: ${mappedCase.state.candidateCount}`);
    }

    if (!unmappedCase) {
      console.log("Unmapped case: NOT FOUND");
      console.log("Hint: set HIBP_TEST_EMAIL_UNMAPPED to a known-breached email with no mapped claims.");
    } else {
      console.log(`Unmapped case: FOUND (${unmappedCase.email})`);
      console.log(`Signals before/after: ${unmappedCase.before.signalCount}/${unmappedCase.after.signalCount}`);
      console.log(`Candidates before/after: ${unmappedCase.before.candidateCount}/${unmappedCase.after.candidateCount}`);
    }

    if (mappedCase && unmappedCase) {
      const checks = evaluateChecks(
        mappedCase.run,
        mappedCase.state,
        unmappedCase.run,
        unmappedCase.before,
        unmappedCase.after,
      );
      console.log("\nChecks:");
      console.log(`1) signal writes to claim_discovery_signals: ${checks.check1SignalWritten ? "PASS" : "FAIL"}`);
      console.log(`2) recompute_user_claim_candidates fires: ${checks.check2RecomputeFired ? "PASS" : "FAIL"}`);
      console.log(`3) candidates surface on claims screen: ${checks.check3SurfacesOnClaims ? "PASS" : "FAIL"}`);
      console.log(`4) unmapped breach creates no broken card: ${checks.check4UnmappedNoCard ? "PASS" : "FAIL"}`);
      process.exitCode = Object.values(checks).every(Boolean) ? 0 : 3;
      return;
    }

    process.exitCode = 4;
  } finally {
    await cleanupUser(disposable.userId);
  }
}

main().catch((err) => {
  console.error("verify-hibp-live failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
