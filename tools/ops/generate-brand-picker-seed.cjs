/* eslint-disable no-console */
require("dotenv").config();

const fs = require("node:fs");
const path = require("node:path");
const { createClient } = require("@supabase/supabase-js");

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error("Missing EXPO_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

function uniqueByBrand(rows) {
  const seen = new Set();
  const out = [];
  for (const row of rows) {
    const brand = String(row.brand ?? "").trim();
    const key = brand.toLowerCase();
    if (!brand || seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}

function asIsoDate(value) {
  if (!value) return null;
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return null;
  return dt.toISOString();
}

async function main() {
  const { data, error } = await supabase
    .from("claim_catalog")
    .select(
      "claim_id,brand,title,status,deadline_date,official_claim_url,official_info_url,last_verified_at,discovery_priority,mode_default,country_code",
    )
    .eq("country_code", "US")
    .eq("status", "open")
    .not("official_claim_url", "is", null)
    .order("discovery_priority", { ascending: false })
    .order("last_verified_at", { ascending: false, nullsFirst: false })
    .order("updated_at", { ascending: false, nullsFirst: false })
    .limit(250);

  if (error) {
    throw new Error(`claim_catalog query failed: ${error.message}`);
  }

  const rows = (data ?? []).map((row) => ({
    claim_id: row.claim_id,
    brand: row.brand,
    title: row.title,
    status: row.status,
    deadline_date: row.deadline_date,
    official_claim_url: row.official_claim_url,
    official_info_url: row.official_info_url,
    discovery_priority: row.discovery_priority,
    mode_default: row.mode_default,
    verification_status: row.last_verified_at ? "verified" : "unverified",
    last_verified_at: asIsoDate(row.last_verified_at),
  }));

  const brandSeed = uniqueByBrand(rows);
  const verifiedCount = brandSeed.filter((row) => row.verification_status === "verified").length;
  const unverifiedCount = brandSeed.length - verifiedCount;

  const payload = {
    generated_at_utc: new Date().toISOString(),
    source: "public.claim_catalog",
    filter: {
      country_code: "US",
      status: "open",
      requires_official_claim_url: true,
    },
    totals: {
      open_rows_with_claim_url: rows.length,
      unique_brand_rows: brandSeed.length,
      verified_brands: verifiedCount,
      unverified_brands: unverifiedCount,
    },
    brands: brandSeed,
  };

  const outDir = path.join(process.cwd(), "docs");
  const outFile = path.join(outDir, "brand_picker_seed_v1_2026-03-03.json");
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify(payload, null, 2) + "\n", "utf8");

  console.log("Wrote:", outFile);
  console.log(JSON.stringify(payload.totals, null, 2));
}

main().catch((err) => {
  console.error("generate-brand-picker-seed failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
