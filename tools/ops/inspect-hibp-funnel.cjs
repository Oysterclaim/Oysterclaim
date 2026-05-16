const fs = require("node:fs");

function emailMetaForLog(email) {
  const s = String(email || "");
  const at = s.lastIndexOf("@");
  if (at <= 0) return { email_shape: "invalid" };
  return {
    email_domain: s.slice(at + 1),
    local_part_len: at,
    total_len: s.length,
  };
}

function summarizeErrorPayload(payload) {
  if (payload == null) return {};
  if (typeof payload !== "object" || Array.isArray(payload)) {
    return { kind: typeof payload };
  }
  const out = {};
  if (typeof payload.error === "string") out.error = payload.error.slice(0, 240);
  if (typeof payload.message === "string") out.message = payload.message.slice(0, 240);
  if (typeof payload.code === "string" || typeof payload.code === "number") out.code = payload.code;
  return out;
}

function loadEnv(filePath) {
  const raw = fs.readFileSync(filePath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const match = line.match(/^([^=]+)=(.*)$/);
    if (!match) continue;
    process.env[match[1]] = match[2];
  }
}

async function main() {
  const email = String(process.argv[2] || "").trim().toLowerCase();
  if (!email) {
    console.error("Usage: node tools/ops/inspect-hibp-funnel.cjs <email>");
    process.exit(1);
  }

  loadEnv(".env");

  const response = await fetch(`${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/hibp-breach-scan`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
      "x-sync-secret": process.env.HIBP_SCAN_SECRET || "claimly-hibp-debug-2026-03-14",
    },
    body: JSON.stringify({
      email,
      trigger: "onboarding",
      includeBreaches: true,
    }),
  });

  const payload = await response.json();
  if (!response.ok) {
    console.error(
      JSON.stringify(
        { httpStatus: response.status, ...summarizeErrorPayload(payload) },
        null,
        2,
      ),
    );
    process.exit(1);
  }

  const debug = payload.debugBreakdown || {};
  const breaches = Array.isArray(debug.breaches) ? debug.breaches : [];
  const mapped = breaches.filter((item) => Array.isArray(item.matchedClaimIds) && item.matchedClaimIds.length > 0);
  const unmapped = breaches.filter((item) => !Array.isArray(item.matchedClaimIds) || item.matchedClaimIds.length === 0);

  console.log(JSON.stringify({
    ...emailMetaForLog(email),
    scannedBreaches: payload.scannedBreaches,
    mappedBreaches: payload.mappedBreaches,
    unmappedBreaches: payload.unmappedBreaches,
    matchedClaims: payload.matchedClaims,
    rawMatchedClaimIds: debug.rawMatchedClaimIds || [],
    activeClaimIds: debug.activeClaimIds || [],
    filteredOutClaimIds: debug.filteredOutClaimIds || [],
    mappedBreachCount: mapped.length,
    unmappedBreachCount: unmapped.length,
  }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
