/* eslint-disable no-console */
require("dotenv").config();

const fs = require("node:fs");
const path = require("node:path");

function toIsoDate(value) {
  if (!value) return null;
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return null;
  return dt.toISOString().slice(0, 10);
}

function addDaysIso(baseDate, days) {
  const dt = new Date(baseDate);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function hostFromUrl(url) {
  if (!url) return null;
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function csvEscape(value) {
  const text = value == null ? "" : String(value);
  if (text.includes(",") || text.includes("\"") || text.includes("\n")) {
    return `"${text.replace(/"/g, "\"\"")}"`;
  }
  return text;
}

function toCsv(rows, headers) {
  const lines = [];
  lines.push(headers.join(","));
  for (const row of rows) {
    lines.push(headers.map((header) => csvEscape(row[header])).join(","));
  }
  return `${lines.join("\n")}\n`;
}

function buildP0Brief(rows, dateTag, seedPathRel) {
  const p0Rows = rows.filter((row) => row.priority === "P0");
  const lines = [];
  lines.push("# Brand Picker P0 Verification Brief");
  lines.push(`Date: ${dateTag}`);
  lines.push(`Seed: \`${seedPathRel}\``);
  lines.push("");
  lines.push("## Scope");
  lines.push(`1. Verify top-priority brands first (${p0Rows.length} rows).`);
  lines.push("2. Confirm URL health, redirects, form accessibility, deadline validity.");
  lines.push("3. Set final route mode and result in the checklist CSV.");
  lines.push("");
  lines.push("## P0 Queue");
  for (const row of p0Rows) {
    lines.push(
      `${row.rank}. ${row.brand} | ${row.claim_id} | claim: ${row.official_claim_url || "n/a"} | info: ${row.official_info_url || "n/a"}`,
    );
  }
  lines.push("");
  lines.push("## Completion Definition");
  lines.push("1. `check_result` filled (`pass`, `warn`, or `fail`).");
  lines.push("2. `check_route_mode_final` set (`adapter`, `generic`, `external_only`, `track_only`).");
  lines.push("3. `notes` includes blocker/reason if not pass.");
  lines.push("");
  return `${lines.join("\n")}\n`;
}

function priorityForRank(rank) {
  if (rank <= 5) return "P0";
  if (rank <= 12) return "P1";
  return "P2";
}

function buildChecklistRows(seedBrands, generatedAtIso) {
  const dueDate = addDaysIso(generatedAtIso, 3);

  return seedBrands.map((item, idx) => {
    const rank = idx + 1;
    const claimHost = hostFromUrl(item.official_claim_url);
    const infoHost = hostFromUrl(item.official_info_url);
    const allowlistHosts = Array.from(new Set([claimHost, infoHost].filter(Boolean))).join(";");

    return {
      rank,
      priority: priorityForRank(rank),
      brand: item.brand,
      claim_id: item.claim_id,
      title: item.title,
      deadline_date: item.deadline_date || "",
      official_claim_url: item.official_claim_url || "",
      official_info_url: item.official_info_url || "",
      allowlist_hosts: allowlistHosts,
      mode_default: item.mode_default || "",
      seed_verification_status: item.verification_status || "unverified",
      seed_last_verified_at: item.last_verified_at || "",
      verification_owner: "",
      verification_due_date: dueDate,
      check_https: "",
      check_claim_url_http_200: "",
      check_redirect_chain_safe: "",
      check_form_accessible: "",
      check_deadline_current: "",
      check_notice_or_pin_required: "",
      check_route_mode_final: "",
      check_result: "",
      notes: "",
    };
  });
}

function main() {
  const cwd = process.cwd();
  const docsDir = path.join(cwd, "docs");
  const seedPath = process.argv[2] || path.join(docsDir, "brand_picker_seed_v1_2026-03-03.json");

  if (!fs.existsSync(seedPath)) {
    console.error(`Seed file not found: ${seedPath}`);
    process.exit(1);
  }

  const raw = fs.readFileSync(seedPath, "utf8");
  const parsed = JSON.parse(raw);
  const brands = Array.isArray(parsed.brands) ? parsed.brands : [];
  if (brands.length === 0) {
    console.error("Seed file has no brands.");
    process.exit(1);
  }

  const generatedAtIso = new Date().toISOString();
  const rows = buildChecklistRows(brands, generatedAtIso);

  const headers = [
    "rank",
    "priority",
    "brand",
    "claim_id",
    "title",
    "deadline_date",
    "official_claim_url",
    "official_info_url",
    "allowlist_hosts",
    "mode_default",
    "seed_verification_status",
    "seed_last_verified_at",
    "verification_owner",
    "verification_due_date",
    "check_https",
    "check_claim_url_http_200",
    "check_redirect_chain_safe",
    "check_form_accessible",
    "check_deadline_current",
    "check_notice_or_pin_required",
    "check_route_mode_final",
    "check_result",
    "notes",
  ];

  const csvBody = toCsv(rows, headers);
  const dateTag = toIsoDate(generatedAtIso);

  const outCsv = path.join(docsDir, `brand_picker_verification_checklist_v1_${dateTag}.csv`);
  const outMeta = path.join(docsDir, `brand_picker_verification_checklist_v1_${dateTag}.json`);
  const outP0Csv = path.join(docsDir, `brand_picker_verification_p0_v1_${dateTag}.csv`);
  const outP0Brief = path.join(docsDir, `brand_picker_verification_p0_brief_v1_${dateTag}.md`);
  const p0Rows = rows.filter((row) => row.priority === "P0");
  const seedPathRel = path.relative(cwd, seedPath);

  fs.writeFileSync(outCsv, csvBody, "utf8");
  fs.writeFileSync(outP0Csv, toCsv(p0Rows, headers), "utf8");
  fs.writeFileSync(outP0Brief, buildP0Brief(rows, dateTag, seedPathRel), "utf8");
  fs.writeFileSync(
    outMeta,
    JSON.stringify(
      {
        generated_at_utc: generatedAtIso,
        seed_file: seedPathRel,
        rows: rows.length,
        priorities: {
          p0: p0Rows.length,
          p1: rows.filter((row) => row.priority === "P1").length,
          p2: rows.filter((row) => row.priority === "P2").length,
        },
        outputs: {
          checklist_csv: path.relative(cwd, outCsv),
          p0_csv: path.relative(cwd, outP0Csv),
          p0_brief_md: path.relative(cwd, outP0Brief),
        },
      },
      null,
      2,
    ) + "\n",
    "utf8",
  );

  console.log("Wrote:", outCsv);
  console.log("Wrote:", outP0Csv);
  console.log("Wrote:", outP0Brief);
  console.log("Wrote:", outMeta);
  console.log(
    JSON.stringify(
      {
        rows: rows.length,
        p0: rows.filter((row) => row.priority === "P0").length,
        p1: rows.filter((row) => row.priority === "P1").length,
        p2: rows.filter((row) => row.priority === "P2").length,
      },
      null,
      2,
    ),
  );
}

main();
