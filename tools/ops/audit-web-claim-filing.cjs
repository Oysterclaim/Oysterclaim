#!/usr/bin/env node
/**
 * Audits each adapter's primary filing URL for web UX:
 * - iframe: X-Frame-Options / CSP frame-ancestors (heuristic; many CDNs differ by path)
 * - query string on URL (GET prefill usually needs per-site research — flagged only)
 *
 * Run: node tools/ops/audit-web-claim-filing.cjs
 * Requires network. Writes src/data/webClaimFilingSupport.json
 */
/* eslint-disable no-console */
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const ADAPTERS_DIR = path.join(ROOT, "src", "data", "adapters");
const OUT = path.join(ROOT, "src", "data", "webClaimFilingSupport.json");

function chooseInitialUrl(adapter) {
  const cf = String(adapter.urls?.claim_form_url || "").trim();
  if (cf) return cf;
  const st = String(adapter.urls?.start_url || "").trim();
  if (st) return st;
  return String(adapter.urls?.landing_url || "").trim();
}

function classifyIframe(headers) {
  const xfo = (headers.get("x-frame-options") || "").trim();
  if (xfo) {
    const u = xfo.toUpperCase();
    if (u === "DENY" || u === "SAMEORIGIN") return "unlikely";
    if (u.startsWith("ALLOW-FROM")) return "unlikely";
  }

  const csp = headers.get("content-security-policy") || "";
  const m = /frame-ancestors\s+([^;]+)/i.exec(csp);
  if (m) {
    const fa = m[1].trim().toLowerCase();
    if (fa.includes("'none'") || fa === "'none'") return "unlikely";
    if (fa.includes("*")) return "likely";
    if (fa.includes("'self'") && !fa.includes("*")) return "unlikely";
  }

  if (!xfo && (!csp || !/frame-ancestors/i.test(csp))) return "likely";
  if (!xfo && csp && !/frame-ancestors/i.test(csp)) return "likely";

  return "unknown";
}

async function auditUrl(url) {
  if (!url || !/^https?:\/\//i.test(url)) {
    return {
      iframeEmbed: "unknown",
      queryPrefill: "unknown",
      urlHasQueryString: false,
      auditedUrl: url || "",
      error: "invalid_url",
    };
  }

  const urlHasQueryString = url.includes("?");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 22000);
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; OysterWebAudit/1.0; +https://example.invalid)",
        Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
      },
    });
    const iframeEmbed = classifyIframe(res.headers);
    let notes = "Could not classify clearly (headers or redirect chain).";
    if (iframeEmbed === "likely") {
      notes = "No DENY/SAMEORIGIN XFO; no restrictive frame-ancestors observed on this response.";
    } else if (iframeEmbed === "unlikely") {
      notes = "Headers suggest embedding in another origin is blocked; use new tab or native app.";
    }
    return {
      iframeEmbed,
      queryPrefill: urlHasQueryString ? "unknown" : "none",
      urlHasQueryString,
      auditedUrl: res.url || url,
      httpStatus: res.status,
      notes,
      checkedAt: new Date().toISOString(),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      iframeEmbed: "unknown",
      queryPrefill: urlHasQueryString ? "unknown" : "none",
      urlHasQueryString,
      auditedUrl: url,
      error: msg,
      notes: "Fetch failed — run again on a reliable network or check TLS.",
      checkedAt: new Date().toISOString(),
    };
  } finally {
    clearTimeout(timer);
  }
}

function listAdapterFiles() {
  const out = [];
  for (const name of fs.readdirSync(ADAPTERS_DIR)) {
    if (!name.startsWith("claim-") || !name.endsWith(".json")) continue;
    if (name.includes("scaffold")) continue;
    out.push(path.join(ADAPTERS_DIR, name));
  }
  return out.sort((a, b) => a.localeCompare(b));
}

async function main() {
  const files = listAdapterFiles();
  const claims = {};
  console.log(`Auditing ${files.length} adapter filing URLs…`);

  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    const raw = fs.readFileSync(file, "utf8");
    let adapter;
    try {
      adapter = JSON.parse(raw);
    } catch {
      console.warn("Skip invalid JSON:", file);
      continue;
    }
    const claimId = adapter.claim_id;
    const url = chooseInitialUrl(adapter);
    process.stdout.write(`[${i + 1}/${files.length}] ${claimId} … `);
    const result = await auditUrl(url);
    claims[claimId] = result;
    console.log(result.iframeEmbed + (result.httpStatus ? ` (${result.httpStatus})` : "") + (result.error ? ` err` : ""));
    await new Promise((r) => setTimeout(r, 350));
  }

  const payload = {
    version: 1,
    description:
      "Per-claim web filing hints. iframeEmbed is a best-effort from one HTTP response; administrators may vary by path. queryPrefill: real GET prefill must be researched claim-by-claim.",
    generatedBy: "tools/ops/audit-web-claim-filing.cjs",
    claims,
  };

  fs.writeFileSync(OUT, JSON.stringify(payload, null, 2), "utf8");
  console.log("\nWrote", path.relative(ROOT, OUT));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
