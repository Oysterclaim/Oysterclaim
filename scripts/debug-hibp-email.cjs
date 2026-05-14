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

async function createDisposableUser(email) {
  const password = `HibpDbg_${randomBytes(18).toString("base64url")}!a1A`;
  const { data, error } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { purpose: "hibp_debug_single_email" },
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

async function invokeScan({ accessToken, userId, email }) {
  const res = await fetch(FUNCTION_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
      apikey: ANON_KEY,
    },
    body: JSON.stringify({ userId, email, trigger: "manual", includeBreaches: true }),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

async function readDiscoveryState(userId) {
  const [signalResp, candidateResp] = await Promise.all([
    service
      .from("claim_discovery_signals")
      .select("claim_id,signal_type,source_ref,reason", { count: "exact" })
      .eq("user_id", userId)
      .like("source_ref", "hibp:%")
      .order("created_at", { ascending: false })
      .limit(50),
    service
      .from("user_claim_candidates")
      .select("claim_id,tier,eligibility_score,reasons,signal_summary,last_evaluated_at", { count: "exact" })
      .eq("user_id", userId)
      .order("eligibility_score", { ascending: false })
      .limit(20),
  ]);

  if (signalResp.error) throw new Error(`signal query failed: ${signalResp.error.message}`);
  if (candidateResp.error) throw new Error(`candidate query failed: ${candidateResp.error.message}`);

  return {
    signalCount: Number(signalResp.count || 0),
    candidateCount: Number(candidateResp.count || 0),
    signals: signalResp.data ?? [],
    candidates: candidateResp.data ?? [],
  };
}

async function cleanupUser(userId) {
  await service.from("claim_discovery_signals").delete().eq("user_id", userId);
  await service.from("user_claim_candidates").delete().eq("user_id", userId);
  await service.auth.admin.deleteUser(userId);
}

async function main() {
  const email = process.argv[2] || "a@gmail.com";
  const disposable = await createDisposableUser(email);
  try {
    const accessToken = await signInDisposableUser(disposable.email, disposable.password);
    const run = await invokeScan({
      accessToken,
      userId: disposable.userId,
      email: disposable.email,
    });
    const state = await readDiscoveryState(disposable.userId);
    console.log(
      JSON.stringify(
        {
          email: disposable.email,
          status: run.status,
          scan: run.json,
          signalCount: state.signalCount,
          candidateCount: state.candidateCount,
          signals: state.signals,
          candidates: state.candidates,
        },
        null,
        2,
      ),
    );
  } finally {
    await cleanupUser(disposable.userId);
  }
}

main().catch((err) => {
  console.error("debug-hibp-email failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
