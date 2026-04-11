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
    if (ch === "\r") continue;
    cell += ch;
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  if (rows.length === 0) return { headers: [], records: [] };
  const headers = rows[0];
  const records = rows
    .slice(1)
    .filter((r) => r.some((v) => String(v || "").trim().length > 0))
    .map((r) => {
      const rec = {};
      headers.forEach((h, idx) => {
        rec[h] = r[idx] ?? "";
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

function hostFromUrl(url) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function toRootDomain(host) {
  if (!host) return null;
  const parts = host.split(".").filter(Boolean);
  if (parts.length < 2) return host;
  return `${parts[parts.length - 2]}.${parts[parts.length - 1]}`;
}

async function fetchChain(url, maxHops = 8) {
  const visited = [];
  let current = url;
  let finalResponse = null;

  for (let hop = 0; hop < maxHops; hop += 1) {
    const response = await fetch(current, {
      method: "GET",
      redirect: "manual",
      headers: {
        "user-agent": "claimly-verifier/1.0",
        accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
    });

    visited.push({
      url: current,
      status: response.status,
      location: response.headers.get("location") || "",
      contentType: response.headers.get("content-type") || "",
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) break;
      current = new URL(location, current).toString();
      continue;
    }

    finalResponse = response;
    break;
  }

  return { visited, finalResponse };
}

function boolToCheck(value) {
  return value ? "yes" : "no";
}

function evaluateDeadline(deadlineDate, todayIso) {
  const d = String(deadlineDate || "").trim();
  if (!d) return { value: "unknown", isFail: false };
  return d >= todayIso ? { value: "yes", isFail: false } : { value: "no", isFail: true };
}

function aggregateResult(checks) {
  if (checks.some((c) => c === "no")) return "fail";
  if (checks.some((c) => c === "unknown")) return "warn";
  return "pass";
}

async function runCheckForRow(row, todayIso) {
  const claimUrl = String(row.official_claim_url || "").trim();
  const isHttps = claimUrl.startsWith("https://");
  const allowedHosts = String(row.allowlist_hosts || "")
    .split(";")
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);
  const allowedRoots = Array.from(new Set(allowedHosts.map(toRootDomain).filter(Boolean)));

  let chain = [];
  let finalStatus = 0;
  let finalContentType = "";
  let redirectSafe = false;
  let formAccessible = false;
  let http200 = false;
  let errorMessage = "";

  if (claimUrl && isHttps) {
    try {
      const { visited, finalResponse } = await fetchChain(claimUrl, 8);
      chain = visited;
      finalStatus = finalResponse ? finalResponse.status : visited[visited.length - 1]?.status || 0;
      finalContentType =
        finalResponse?.headers.get("content-type") || visited[visited.length - 1]?.contentType || "";

      const seenHosts = visited
        .map((step) => hostFromUrl(step.url))
        .filter(Boolean)
        .map((h) => toRootDomain(h));

      redirectSafe = seenHosts.every((h) => allowedRoots.includes(h));
      http200 = finalStatus >= 200 && finalStatus < 300;
      formAccessible = http200 && finalContentType.toLowerCase().includes("text/html");
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : String(err);
    }
  }

  const deadline = evaluateDeadline(row.deadline_date, todayIso);
  const checkHttps = boolToCheck(isHttps);
  const checkHttp200 = boolToCheck(http200);
  const checkRedirect = boolToCheck(redirectSafe);
  const checkAccessible = boolToCheck(formAccessible);

  row.check_https = checkHttps;
  row.check_claim_url_http_200 = checkHttp200;
  row.check_redirect_chain_safe = checkRedirect;
  row.check_form_accessible = checkAccessible;
  row.check_deadline_current = deadline.value;
  row.check_notice_or_pin_required = row.check_notice_or_pin_required || "unknown_auto";

  // Preliminary route recommendation only; manual QA can override.
  if (row.mode_default === "track") {
    row.check_route_mode_final = row.check_route_mode_final || "track_only";
  } else if (http200 && formAccessible && redirectSafe) {
    row.check_route_mode_final = row.check_route_mode_final || "generic";
  } else {
    row.check_route_mode_final = row.check_route_mode_final || "external_only";
  }

  row.check_result = aggregateResult([checkHttps, checkHttp200, checkRedirect, checkAccessible, deadline.value]);

  const chainText =
    chain.length > 0
      ? chain
          .map((s) => `${s.status}@${hostFromUrl(s.url) || "?"}`)
          .join(" -> ")
      : "no_chain";

  const notes = [];
  notes.push(`auto_probe: ${chainText}`);
  notes.push(`content_type: ${finalContentType || "unknown"}`);
  if (errorMessage) notes.push(`error: ${errorMessage}`);
  row.notes = [String(row.notes || "").trim(), ...notes].filter(Boolean).join(" | ");

  return {
    claim_id: row.claim_id,
    brand: row.brand,
    result: row.check_result,
    final_status: finalStatus,
    redirect_safe: redirectSafe,
    form_accessible: formAccessible,
  };
}

async function main() {
  const cwd = process.cwd();
  const docsDir = path.join(cwd, "docs");
  const inputPath =
    process.argv[2] || path.join(docsDir, "brand_picker_verification_checklist_assigned_v1_2026-03-03.csv");

  if (!fs.existsSync(inputPath)) {
    console.error(`Assigned checklist not found: ${inputPath}`);
    process.exit(1);
  }

  const raw = fs.readFileSync(inputPath, "utf8");
  const { headers, records } = parseCsv(raw);
  if (!headers.length || !records.length) {
    console.error("Checklist CSV is empty or invalid.");
    process.exit(1);
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const p0Rows = records.filter((row) => String(row.priority || "").toUpperCase() === "P0");

  const summary = [];
  for (const row of p0Rows) {
    // eslint-disable-next-line no-await-in-loop
    const result = await runCheckForRow(row, todayIso);
    summary.push(result);
  }

  const outCsv = path.join(docsDir, `brand_picker_verification_checklist_p0_autocheck_v1_${todayIso}.csv`);
  const outJson = path.join(docsDir, `brand_picker_verification_p0_autocheck_summary_v1_${todayIso}.json`);

  fs.writeFileSync(outCsv, toCsv(headers, records), "utf8");
  fs.writeFileSync(
    outJson,
    JSON.stringify(
      {
        generated_at_utc: new Date().toISOString(),
        input_csv: path.relative(cwd, inputPath),
        output_csv: path.relative(cwd, outCsv),
        p0_checked: p0Rows.length,
        results: summary,
        counts: {
          pass: summary.filter((x) => x.result === "pass").length,
          warn: summary.filter((x) => x.result === "warn").length,
          fail: summary.filter((x) => x.result === "fail").length,
        },
      },
      null,
      2,
    ) + "\n",
    "utf8",
  );

  console.log("Wrote:", outCsv);
  console.log("Wrote:", outJson);
  console.log(
    JSON.stringify(
      {
        p0_checked: p0Rows.length,
        pass: summary.filter((x) => x.result === "pass").length,
        warn: summary.filter((x) => x.result === "warn").length,
        fail: summary.filter((x) => x.result === "fail").length,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error("run-p0-url-health-check failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
