/**
 * Enrich brand -> domain overrides using CUFinder (name -> website/domain),
 * then your app can use Hunter (domain -> logo) at runtime.
 *
 * Usage:
 *   CUFINDER_API_KEY=... node tools/ops/enrich-brand-domains-from-cufinder.cjs --brand "Keurig"
 *   CUFINDER_API_KEY=... node tools/ops/enrich-brand-domains-from-cufinder.cjs --file brands.txt
 *
 * Writes:
 *   src/data/brandDomainOverrides.json
 *
 * Docs:
 *   https://apidoc.cufinder.io/apis
 */
const fs = require("node:fs");
const path = require("node:path");

const PROJECT_ROOT = process.cwd();
const OUT_PATH = path.join(PROJECT_ROOT, "src", "data", "brandDomainOverrides.json");

function parseArgs(argv) {
  const args = { brands: [], file: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--brand") args.brands.push(String(argv[++i] || "").trim());
    if (a === "--file") args.file = String(argv[++i] || "").trim();
  }
  return args;
}

function readBrandsFromFile(filePath) {
  const abs = path.isAbsolute(filePath) ? filePath : path.join(PROJECT_ROOT, filePath);
  const raw = fs.readFileSync(abs, "utf8");
  return raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .filter((l) => !l.startsWith("#"));
}

function normalizeHost(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) return "";
  const noProto = s.replace(/^https?:\/\//i, "");
  const host = (noProto.split("/")[0] || "").replace(/^www\./i, "");
  return (host.split(":")[0] || "").trim();
}

async function cufinderCompanySearchByName({ apiKey, name }) {
  // Based on CUFinder docs: Company Search API (v2/cse)
  // https://apidoc.cufinder.io/apis/company-search
  const res = await fetch("https://api.cufinder.io/v2/cse", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
    },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`CUFinder HTTP ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json();
}

async function resolveDomainForBrand({ apiKey, brand }) {
  const payload = await cufinderCompanySearchByName({ apiKey, name: brand });
  const companies = payload?.data?.companies || payload?.data?.companies?.companies || payload?.data?.data?.companies || [];
  const first = Array.isArray(companies) ? companies[0] : null;
  const host = normalizeHost(first?.domain || first?.website || first?.url);
  return host || "";
}

async function main() {
  const apiKey = process.env.CUFINDER_API_KEY || "";
  if (!apiKey) {
    console.error("Missing CUFINDER_API_KEY env var.");
    process.exit(1);
  }

  const { brands, file } = parseArgs(process.argv.slice(2));
  const fileBrands = file ? readBrandsFromFile(file) : [];
  const targets = Array.from(new Set([...brands, ...fileBrands].map((b) => b.trim()).filter(Boolean)));
  if (targets.length === 0) {
    console.error("No brands provided. Use --brand \"Name\" or --file brands.txt");
    process.exit(1);
  }

  const before = fs.existsSync(OUT_PATH) ? JSON.parse(fs.readFileSync(OUT_PATH, "utf8")) : {};
  const next = { ...before };

  for (const brand of targets) {
    if (next[brand]) {
      console.log(`Skipping (already mapped): ${brand} -> ${next[brand]}`);
      continue;
    }
    try {
      const domain = await resolveDomainForBrand({ apiKey, brand });
      if (!domain) {
        console.warn(`No domain found for: ${brand}`);
        continue;
      }
      next[brand] = domain;
      console.log(`Mapped: ${brand} -> ${domain}`);
    } catch (e) {
      console.warn(`Failed: ${brand}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  const sorted = Object.fromEntries(Object.entries(next).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(OUT_PATH, JSON.stringify(sorted, null, 2) + "\n", "utf8");
  console.log(`Wrote ${Object.keys(sorted).length} mappings to ${path.relative(PROJECT_ROOT, OUT_PATH)}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

