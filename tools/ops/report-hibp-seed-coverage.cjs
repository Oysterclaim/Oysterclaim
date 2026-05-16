/* eslint-disable no-console */
require("dotenv").config();

const { createClient } = require("@supabase/supabase-js");

const URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!URL || !SERVICE_ROLE_KEY) {
  console.error("Missing EXPO_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}

const supabase = createClient(URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

function normalizeDomain(input) {
  if (!input) return null;
  return String(input).trim().toLowerCase().replace(/\.$/, "") || null;
}

function normalizeText(input) {
  if (!input) return "";
  return String(input).trim().toLowerCase().replace(/\s+/g, " ");
}

function normalizeComparableName(input) {
  return String(input ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

function domainMatches(actualDomain, expectedDomain) {
  if (!actualDomain || !expectedDomain) return false;
  return actualDomain === expectedDomain || actualDomain.endsWith(`.${expectedDomain}`);
}

function hibpNameMatches(breachName, aliasName) {
  const breachComparable = normalizeComparableName(breachName);
  const aliasComparable = normalizeComparableName(aliasName);
  if (!breachComparable || !aliasComparable) return false;
  return breachComparable === aliasComparable;
}

async function loadMatchers() {
  const { data, error } = await supabase
    .from("claim_aliases")
    .select("claim_id,alias_type,alias_value")
    .eq("is_active", true)
    .limit(10000);

  if (error) throw new Error(`claim_aliases query failed: ${error.message}`);

  const byClaim = new Map();
  for (const row of data ?? []) {
    const claimId = String(row.claim_id ?? "").trim();
    const aliasType = String(row.alias_type ?? "").trim().toLowerCase();
    const aliasValue = String(row.alias_value ?? "").trim();
    if (!claimId || !aliasType || !aliasValue) continue;

    const matcher =
      byClaim.get(claimId) ??
      {
        claimId,
        domains: new Set(),
        terms: new Set(),
        hibpNames: new Set(),
      };

    if (aliasType === "domain") {
      const d = normalizeDomain(aliasValue);
      if (d) matcher.domains.add(d);
    } else if (aliasType === "hibp_name") {
      const n = normalizeText(aliasValue);
      if (n) matcher.hibpNames.add(n);
    } else {
      const t = normalizeText(aliasValue);
      if (t) matcher.terms.add(t);
    }

    byClaim.set(claimId, matcher);
  }

  return Array.from(byClaim.values()).filter(
    (m) => m.domains.size > 0 || m.hibpNames.size > 0 || m.terms.size > 0,
  );
}

function evaluateCoverage(breaches, matchers, n) {
  const top = breaches.slice(0, n);
  const details = [];
  let mapped = 0;

  for (const breach of top) {
    const breachName = normalizeText(breach.Name ?? "");
    const breachDomain = normalizeDomain(breach.Domain ?? null);
    const matchedClaims = [];

    for (const matcher of matchers) {
      const domainMatch = breachDomain
        ? Array.from(matcher.domains).some((d) => domainMatches(breachDomain, d))
        : false;
      const hibpNameMatch = breachName
        ? Array.from(matcher.hibpNames).some((name) => hibpNameMatches(breachName, name))
        : false;
      const termMatch = breachName
        ? Array.from(matcher.terms).some((term) => term.length >= 4 && breachName.includes(term))
        : false;

      if (domainMatch || hibpNameMatch || termMatch) {
        matchedClaims.push(matcher.claimId);
      }
    }

    if (matchedClaims.length > 0) mapped += 1;
    details.push({
      rank: details.length + 1,
      name: breach.Name,
      domain: breach.Domain || null,
      pwn_count: Number(breach.PwnCount || 0),
      mapped: matchedClaims.length > 0,
      match_count: matchedClaims.length,
      matched_claims: matchedClaims.slice(0, 8),
    });
  }

  return {
    total: n,
    mapped,
    unmapped: n - mapped,
    coverage_pct: Number(((mapped / n) * 100).toFixed(1)),
    details,
  };
}

async function main() {
  const matchers = await loadMatchers();
  const res = await fetch("https://haveibeenpwned.com/api/v3/breaches", {
    headers: { "user-agent": "claimly-native/hibp-seed-coverage" },
  });
  if (!res.ok) {
    throw new Error(`HIBP /breaches fetch failed: ${res.status}`);
  }

  const breaches = await res.json();
  breaches.sort((a, b) => Number(b.PwnCount || 0) - Number(a.PwnCount || 0));

  const top20 = evaluateCoverage(breaches, matchers, 20);
  const top30 = evaluateCoverage(breaches, matchers, 30);

  console.log(JSON.stringify({
    measured_at_utc: new Date().toISOString(),
    alias_matchers: matchers.length,
    hibp_breach_count: breaches.length,
    top20: {
      mapped: top20.mapped,
      total: top20.total,
      coverage_pct: top20.coverage_pct,
      mapped_slice_ranks: top20.details.filter((d) => d.mapped).map((d) => d.rank),
      mapped_slice_pwn_counts: top20.details.filter((d) => d.mapped).map((d) => d.pwn_count),
    },
    top30: {
      mapped: top30.mapped,
      total: top30.total,
      coverage_pct: top30.coverage_pct,
      mapped_slice_ranks: top30.details.filter((d) => d.mapped).map((d) => d.rank),
      mapped_slice_pwn_counts: top30.details.filter((d) => d.mapped).map((d) => d.pwn_count),
    },
  }, null, 2));
}

main().catch((err) => {
  console.error(`report-hibp-seed-coverage failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
