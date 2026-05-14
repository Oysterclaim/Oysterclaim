const fs = require("node:fs");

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
    console.error("Usage: node scripts/inspect-hibp-funnel.cjs <email>");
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
    console.error(JSON.stringify(payload, null, 2));
    process.exit(1);
  }

  const debug = payload.debugBreakdown || {};
  const breaches = Array.isArray(debug.breaches) ? debug.breaches : [];
  const mapped = breaches.filter((item) => Array.isArray(item.matchedClaimIds) && item.matchedClaimIds.length > 0);
  const unmapped = breaches.filter((item) => !Array.isArray(item.matchedClaimIds) || item.matchedClaimIds.length === 0);

  console.log(JSON.stringify({
    email,
    scannedBreaches: payload.scannedBreaches,
    mappedBreaches: payload.mappedBreaches,
    unmappedBreaches: payload.unmappedBreaches,
    matchedClaims: payload.matchedClaims,
    rawMatchedClaimIds: debug.rawMatchedClaimIds || [],
    activeClaimIds: debug.activeClaimIds || [],
    filteredOutClaimIds: debug.filteredOutClaimIds || [],
    mappedBreachNames: mapped.map((item) => item.breachName),
    unmappedBreachNames: unmapped.map((item) => item.breachName),
  }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
