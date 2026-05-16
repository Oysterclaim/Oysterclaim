/* eslint-disable no-console */
require("dotenv").config();

const fs = require("node:fs");
const path = require("node:path");

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === "\"" && next === "\"") {
        cell += "\"";
        i += 1;
        continue;
      }
      if (ch === "\"") {
        inQuotes = false;
        continue;
      }
      cell += ch;
      continue;
    }

    if (ch === "\"") {
      inQuotes = true;
      continue;
    }
    if (ch === ",") {
      row.push(cell);
      cell = "";
      continue;
    }
    if (ch === "\n") {
      row.push(cell);
      cell = "";
      rows.push(row);
      row = [];
      continue;
    }
    if (ch === "\r") {
      continue;
    }
    cell += ch;
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  if (rows.length === 0) return { headers: [], records: [] };
  const headers = rows[0];
  const records = rows.slice(1).filter((r) => r.length > 1 || (r.length === 1 && r[0] !== "")).map((r) => {
    const rec = {};
    headers.forEach((header, idx) => {
      rec[header] = r[idx] ?? "";
    });
    return rec;
  });
  return { headers, records };
}

function csvEscape(value) {
  const text = value == null ? "" : String(value);
  if (text.includes(",") || text.includes("\"") || text.includes("\n")) {
    return `"${text.replace(/"/g, "\"\"")}"`;
  }
  return text;
}

function toCsv(headers, records) {
  const lines = [];
  lines.push(headers.join(","));
  for (const rec of records) {
    lines.push(headers.map((h) => csvEscape(rec[h] ?? "")).join(","));
  }
  return `${lines.join("\n")}\n`;
}

function normalizeResult(value) {
  const v = String(value || "").trim().toLowerCase();
  if (v === "pass" || v === "warn" || v === "fail") return v;
  return "pending";
}

function ownerPool(priority) {
  if (priority === "P0") return ["ops_owner_p0_a", "ops_owner_p0_b"];
  if (priority === "P1") return ["ops_owner_p1_a", "ops_owner_p1_b", "ops_owner_p1_c"];
  return ["ops_owner_p2_a", "ops_owner_p2_b"];
}

function assignOwners(records) {
  const counters = { P0: 0, P1: 0, P2: 0 };
  for (const rec of records) {
    const priority = String(rec.priority || "P2").toUpperCase();
    if (String(rec.verification_owner || "").trim()) continue;
    const pool = ownerPool(priority);
    const idx = counters[priority] ?? 0;
    rec.verification_owner = pool[idx % pool.length];
    counters[priority] = idx + 1;
  }
  return records;
}

function buildStatus(records, todayIso) {
  const totals = {
    total: records.length,
    pending: 0,
    pass: 0,
    warn: 0,
    fail: 0,
    overdue_pending: 0,
  };

  const byPriority = {
    P0: { total: 0, pending: 0, pass: 0, warn: 0, fail: 0, overdue_pending: 0 },
    P1: { total: 0, pending: 0, pass: 0, warn: 0, fail: 0, overdue_pending: 0 },
    P2: { total: 0, pending: 0, pass: 0, warn: 0, fail: 0, overdue_pending: 0 },
  };

  const byOwner = {};

  for (const rec of records) {
    const priority = String(rec.priority || "P2").toUpperCase();
    const owner = String(rec.verification_owner || "").trim() || "unassigned";
    const status = normalizeResult(rec.check_result);
    const due = String(rec.verification_due_date || "").trim();
    const overdue = status === "pending" && due && due < todayIso;

    totals[status] += 1;
    totals.total += 0;
    if (overdue) totals.overdue_pending += 1;

    if (!byPriority[priority]) {
      byPriority[priority] = { total: 0, pending: 0, pass: 0, warn: 0, fail: 0, overdue_pending: 0 };
    }
    byPriority[priority].total += 1;
    byPriority[priority][status] += 1;
    if (overdue) byPriority[priority].overdue_pending += 1;

    if (!byOwner[owner]) {
      byOwner[owner] = { total: 0, pending: 0, pass: 0, warn: 0, fail: 0, overdue_pending: 0 };
    }
    byOwner[owner].total += 1;
    byOwner[owner][status] += 1;
    if (overdue) byOwner[owner].overdue_pending += 1;
  }

  return { totals, byPriority, byOwner };
}

function buildBoardMarkdown(status, records, dateTag) {
  const lines = [];
  lines.push("# Brand Picker Verification Status Board");
  lines.push(`Date: ${dateTag}`);
  lines.push("");
  lines.push("## Totals");
  lines.push(`1. Total rows: ${status.totals.total}`);
  lines.push(`2. Pending: ${status.totals.pending}`);
  lines.push(`3. Pass: ${status.totals.pass}`);
  lines.push(`4. Warn: ${status.totals.warn}`);
  lines.push(`5. Fail: ${status.totals.fail}`);
  lines.push(`6. Overdue pending: ${status.totals.overdue_pending}`);
  lines.push("");
  lines.push("## By Priority");
  lines.push("| Priority | Total | Pending | Pass | Warn | Fail | Overdue Pending |");
  lines.push("|---|---:|---:|---:|---:|---:|---:|");
  for (const priority of ["P0", "P1", "P2"]) {
    const p = status.byPriority[priority] || { total: 0, pending: 0, pass: 0, warn: 0, fail: 0, overdue_pending: 0 };
    lines.push(`| ${priority} | ${p.total} | ${p.pending} | ${p.pass} | ${p.warn} | ${p.fail} | ${p.overdue_pending} |`);
  }
  lines.push("");
  lines.push("## By Owner");
  lines.push("| Owner | Total | Pending | Pass | Warn | Fail | Overdue Pending |");
  lines.push("|---|---:|---:|---:|---:|---:|---:|");
  Object.keys(status.byOwner)
    .sort((a, b) => a.localeCompare(b))
    .forEach((owner) => {
      const o = status.byOwner[owner];
      lines.push(`| ${owner} | ${o.total} | ${o.pending} | ${o.pass} | ${o.warn} | ${o.fail} | ${o.overdue_pending} |`);
    });
  lines.push("");
  lines.push("## Pending Queue");
  records
    .filter((rec) => normalizeResult(rec.check_result) === "pending")
    .sort((a, b) => Number(a.rank || 999) - Number(b.rank || 999))
    .forEach((rec) => {
      lines.push(`${rec.rank}. [${rec.priority}] ${rec.brand} | owner=${rec.verification_owner || "unassigned"} | due=${rec.verification_due_date || "n/a"}`);
    });
  lines.push("");
  return `${lines.join("\n")}\n`;
}

function main() {
  const cwd = process.cwd();
  const docsDir = path.join(cwd, "docs");
  const inputPath =
    process.argv[2] || path.join(docsDir, "brand_picker_verification_checklist_v1_2026-03-03.csv");

  if (!fs.existsSync(inputPath)) {
    console.error(`Checklist file not found: ${inputPath}`);
    process.exit(1);
  }

  const raw = fs.readFileSync(inputPath, "utf8");
  const { headers, records } = parseCsv(raw);
  if (headers.length === 0 || records.length === 0) {
    console.error("Checklist CSV is empty or invalid.");
    process.exit(1);
  }

  const now = new Date();
  const dateTag = now.toISOString().slice(0, 10);
  const todayIso = dateTag;

  const assigned = assignOwners(records);
  const status = buildStatus(assigned, todayIso);
  const outCsv = path.join(docsDir, `brand_picker_verification_checklist_assigned_v1_${dateTag}.csv`);
  const outJson = path.join(docsDir, `brand_picker_verification_status_board_v1_${dateTag}.json`);
  const outMd = path.join(docsDir, `brand_picker_verification_status_board_v1_${dateTag}.md`);

  fs.writeFileSync(outCsv, toCsv(headers, assigned), "utf8");
  fs.writeFileSync(
    outJson,
    JSON.stringify(
      {
        generated_at_utc: now.toISOString(),
        source_checklist: path.relative(cwd, inputPath),
        output_assigned_csv: path.relative(cwd, outCsv),
        status,
      },
      null,
      2,
    ) + "\n",
    "utf8",
  );
  fs.writeFileSync(outMd, buildBoardMarkdown(status, assigned, dateTag), "utf8");

  console.log("Wrote:", outCsv);
  console.log("Wrote:", outJson);
  console.log("Wrote:", outMd);
  console.log(
    JSON.stringify(
      {
        total: status.totals.total,
        pending: status.totals.pending,
        pass: status.totals.pass,
        warn: status.totals.warn,
        fail: status.totals.fail,
      },
      null,
      2,
    ),
  );
}

main();
