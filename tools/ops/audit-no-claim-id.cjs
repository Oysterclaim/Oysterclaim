const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function readText(rel) {
  return fs.readFileSync(path.join(__dirname, "..", rel), "utf8");
}

function readJson(rel) {
  return JSON.parse(readText(rel));
}

const ID_LIKE_SECRET_TYPES = new Set([
  "claim_id",
  "pin",
  "claim_number",
  "class_member_id",
  "unique_id",
  "notice_id",
  "passcode",
]);

function loadTop20Claims() {
  // Parse `src/data/top20Claims.ts` into a real JS object so the audit matches app behavior.
  // We intentionally avoid regex-based slicing (too error-prone).
  let code = readText("src/data/top20Claims.ts");

  // Drop the TS import line(s).
  code = code.replace(/^\s*import\s+type\s+\{[^}]+\}\s+from\s+["'][^"']+["'];\s*$/gm, "");

  // Convert the export to CommonJS assignment and remove the TS type annotation.
  code = code.replace(/export\s+const\s+TOP20_CLAIMS\s*:\s*ClaimCard\[\]\s*=\s*/m, "module.exports = ");

  const context = { module: { exports: null }, exports: null, require, console };
  vm.createContext(context);
  vm.runInContext(code, context, { filename: "top20Claims.ts" });
  const claims = context.module.exports;
  if (!Array.isArray(claims)) {
    throw new Error("Failed to load TOP20_CLAIMS from top20Claims.ts");
  }
  return claims;
}

function listAdapterFilesFromRegistry() {
  const text = readText("src/lib/adapters/index.ts");
  const re = /require\("\.\.\/\.\.\/data\/adapters\/(claim-[^"]+\.json)"\)/g;
  const files = [];
  let m;
  while ((m = re.exec(text))) files.push(m[1]);
  return files;
}

function getAdapterRequiredSecretsByClaimId() {
  const files = listAdapterFilesFromRegistry();
  const out = new Map();
  for (const file of files) {
    const full = path.join(__dirname, "..", "src", "data", "adapters", file);
    if (!fs.existsSync(full)) continue;
    const json = JSON.parse(fs.readFileSync(full, "utf8"));
    const claimId = String(json.claim_id || "").trim();
    if (!claimId) continue;
    const req = Array.isArray(json.requirements?.required_secrets) ? json.requirements.required_secrets : [];
    out.set(claimId, req.map((x) => String(x || "").trim().toLowerCase()).filter(Boolean));
  }
  return out;
}

function extractPdfRegistryRequiresNoticeIds() {
  const text = readText("src/data/claimPdfRegistry.ts");
  const out = new Set();
  // Heuristic: claim registry entries have `requiresNoticeId: true` near a claimId.
  // We'll capture `claimId: "..."` blocks where `requiresNoticeId: true` appears before block ends.
  const entryRe = /claimId:\s*"([^"]+)"([\s\S]*?)(?=\n\s*claimId:\s*"|\n\];|\n\};)/g;
  let m;
  while ((m = entryRe.exec(text))) {
    const id = m[1];
    const block = m[2] || "";
    if (/requiresNoticeId:\s*true/.test(block)) out.add(id);
  }
  return out;
}

function isClaimIdRequired(claimId, idReq, adapterSecrets, pdfRequiresSet) {
  if (idReq?.requires_notice_id) return true;
  if (pdfRequiresSet.has(claimId)) return true;
  const requiredSecrets = adapterSecrets.get(claimId) || [];
  return requiredSecrets.some((t) => ID_LIKE_SECRET_TYPES.has(t));
}

function main() {
  const claims = loadTop20Claims();
  const ids = Array.from(new Set(claims.map((c) => String(c?.claim_id || "").trim()).filter(Boolean)));
  const adapterSecrets = getAdapterRequiredSecretsByClaimId();
  const pdfRequiresSet = extractPdfRegistryRequiresNoticeIds();

  const noId = [];
  const yesId = [];
  const byId = new Map(claims.map((c) => [String(c?.claim_id || "").trim(), c]));
  for (const id of ids) {
    const claim = byId.get(id) || {};
    const req = claim.id_requirements || null;
    const required = isClaimIdRequired(id, req, adapterSecrets, pdfRequiresSet);
    (required ? yesId : noId).push({
      claimId: id,
      requires_notice_id: Boolean(req?.requires_notice_id),
      allows_filing_without_notice: Boolean(req?.allows_filing_without_notice),
      adapter_required_secrets: adapterSecrets.get(id) || [],
      pdf_requires_notice_id: pdfRequiresSet.has(id),
    });
  }

  noId.sort((a, b) => a.claimId.localeCompare(b.claimId));
  yesId.sort((a, b) => a.claimId.localeCompare(b.claimId));

  console.log(JSON.stringify({ counts: { total: ids.length, no_claim_id: noId.length, needs_claim_id: yesId.length }, noId, yesId }, null, 2));
}

main();

