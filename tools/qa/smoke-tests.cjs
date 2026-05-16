#!/usr/bin/env node
/* eslint-disable no-console */
const fs = require("node:fs");
const path = require("node:path");
const cp = require("node:child_process");
const ts = require("typescript");

const ROOT = path.resolve(__dirname, "..");

const failures = [];
const warnings = [];
const FIELD_INVENTORY_ALLOWED_SOURCES = new Set(["profile", "secret", "constant"]);
const SECRET_ALIAS_MAP = {
  claim_number: "claim_id",
  class_member_id: "claim_id",
  unique_id: "claim_id",
  notice_id: "claim_id",
  passcode: "pin",
  password: "pin",
  netuser: "claim_id",
  netpass: "pin",
};
const PROFILE_KEY_ALIASES = new Map([
  ["identity.firstname", "identity.first_name"],
  ["identity.first_name", "identity.first_name"],
  ["identity.lastname", "identity.last_name"],
  ["identity.last_name", "identity.last_name"],
  ["contact.email", "contact.email"],
  ["contact.phone", "contact.phone"],
  ["contact.phone_number", "contact.phone"],
  ["address.street", "address.street1"],
  ["address.street1", "address.street1"],
  ["address.city", "address.city"],
  ["address.state", "address.region"],
  ["address.region", "address.region"],
  ["address.zip", "address.postal_code"],
  ["address.postalcode", "address.postal_code"],
  ["address.postal_code", "address.postal_code"],
  ["address.country", "address.country"],
]);

function fail(message) {
  failures.push(message);
}

function warn(message) {
  warnings.push(message);
}

function readFile(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

function stripBom(text) {
  return String(text || "").replace(/^\uFEFF/, "");
}

function parseUrlHost(urlValue) {
  try {
    return new URL(String(urlValue || "")).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function isHttpsUrl(urlValue) {
  try {
    const parsed = new URL(String(urlValue || ""));
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function hostMatchesAllowed(host, allowedHost) {
  const cleanAllowed = String(allowedHost || "").toLowerCase().replace(/^\*\./, "").trim();
  if (!cleanAllowed || !host) return false;
  return host === cleanAllowed || host.endsWith(`.${cleanAllowed}`);
}

function canonicalizeSecretType(value) {
  const normalized = String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_");
  if (!normalized) return "";
  return SECRET_ALIAS_MAP[normalized] || normalized;
}

function normalizeProfileKey(value) {
  const normalized = String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9._]+/g, "");
  return PROFILE_KEY_ALIASES.get(normalized) || "";
}

function extractActionTargets(action) {
  const out = [];
  if (!action || typeof action !== "object") return out;

  const rawTargets = [];
  if (Array.isArray(action.targets)) rawTargets.push(...action.targets);
  if (action.target && typeof action.target === "object") rawTargets.push(action.target);

  for (const target of rawTargets) {
    if (!target || typeof target !== "object") continue;
    const next = {};
    if (typeof target.byName === "string" && target.byName.trim()) next.byName = target.byName.trim();
    if (typeof target.byId === "string" && target.byId.trim()) next.byId = target.byId.trim();
    if (typeof target.bySelector === "string" && target.bySelector.trim()) next.bySelector = target.bySelector.trim();
    if (next.byName || next.byId || next.bySelector) out.push(next);
  }

  const deduped = [];
  const seen = new Set();
  for (const target of out) {
    const sig = JSON.stringify(target);
    if (seen.has(sig)) continue;
    seen.add(sig);
    deduped.push(target);
  }
  return deduped;
}

function buildInventoryMap(adapter, claimId, adapterFileName) {
  const map = new Map();
  if (!adapter.field_inventory || typeof adapter.field_inventory !== "object") {
    fail(`Guided adapter ${adapterFileName} (${claimId}) is missing field_inventory.`);
    return map;
  }

  if (!Array.isArray(adapter.field_inventory.fields)) {
    fail(`Guided adapter ${adapterFileName} (${claimId}) has invalid field_inventory.fields.`);
    return map;
  }

  for (const entry of adapter.field_inventory.fields) {
    if (!entry || typeof entry !== "object") {
      fail(`Guided adapter ${adapterFileName} (${claimId}) has non-object field inventory entry.`);
      continue;
    }

    const source = String(entry.source || "").trim();
    const rawKey = String(entry.key || "").trim();
    if (!FIELD_INVENTORY_ALLOWED_SOURCES.has(source)) {
      fail(`Guided adapter ${adapterFileName} (${claimId}) has invalid field inventory source: ${source || "(empty)"}.`);
      continue;
    }
    if (!rawKey) {
      fail(`Guided adapter ${adapterFileName} (${claimId}) has empty field inventory key.`);
      continue;
    }

    let normalizedKey = rawKey;
    if (source === "profile") {
      normalizedKey = normalizeProfileKey(rawKey);
    } else if (source === "secret") {
      normalizedKey = canonicalizeSecretType(rawKey);
    }
    if (!normalizedKey) {
      fail(
        `Guided adapter ${adapterFileName} (${claimId}) has unrecognized ${source} field inventory key: ${rawKey}.`,
      );
      continue;
    }

    if (entry.targets != null) {
      if (!Array.isArray(entry.targets)) {
        fail(`Guided adapter ${adapterFileName} (${claimId}) field ${source}:${normalizedKey} has non-array targets.`);
      } else {
        for (const target of entry.targets) {
          if (!target || typeof target !== "object") {
            fail(`Guided adapter ${adapterFileName} (${claimId}) field ${source}:${normalizedKey} has invalid target.`);
            continue;
          }
          const hasLocator =
            (typeof target.byName === "string" && target.byName.trim().length > 0) ||
            (typeof target.byId === "string" && target.byId.trim().length > 0) ||
            (typeof target.bySelector === "string" && target.bySelector.trim().length > 0);
          if (!hasLocator) {
            fail(`Guided adapter ${adapterFileName} (${claimId}) field ${source}:${normalizedKey} has empty target.`);
          }
        }
      }
    }

    const signature = `${source}:${normalizedKey}`;
    if (map.has(signature)) {
      fail(`Guided adapter ${adapterFileName} (${claimId}) has duplicate field inventory entry ${signature}.`);
      continue;
    }
    map.set(signature, entry);
  }

  return map;
}

function validateGuidedFieldInventory(adapter, claimId, adapterFileName) {
  const inventoryMap = buildInventoryMap(adapter, claimId, adapterFileName);
  if (!inventoryMap.size) return;

  let actionableActionCount = 0;
  const steps = Array.isArray(adapter.steps) ? adapter.steps : [];
  for (const step of steps) {
    const actions = Array.isArray(step.prefill_actions) ? step.prefill_actions : [];
    for (const action of actions) {
      const source = String(action?.value?.source || "").trim();
      if (source !== "profile" && source !== "secret") continue;

      const rawKey = String(action?.value?.key || action?.value?.type || "").trim();
      if (!rawKey) continue;

      const key = source === "profile" ? normalizeProfileKey(rawKey) : canonicalizeSecretType(rawKey);
      if (!key) continue;

      actionableActionCount += 1;
      const signature = `${source}:${key}`;
      if (!inventoryMap.has(signature)) {
        fail(`Guided adapter ${adapterFileName} (${claimId}) missing field inventory entry for action ${signature}.`);
        continue;
      }

      const targets = extractActionTargets(action);
      if (targets.length === 0) continue;
      const entry = inventoryMap.get(signature);
      const entryTargets = Array.isArray(entry?.targets) ? entry.targets : [];
      if (entryTargets.length === 0) {
        fail(`Guided adapter ${adapterFileName} (${claimId}) field ${signature} missing targets in field_inventory.`);
      }
    }
  }

  const requiredSecrets = Array.isArray(adapter.requirements?.required_secrets)
    ? adapter.requirements.required_secrets
    : [];
  for (const secretType of requiredSecrets) {
    const key = canonicalizeSecretType(secretType);
    if (!key) continue;
    const signature = `secret:${key}`;
    const entry = inventoryMap.get(signature);
    if (!entry) {
      fail(`Guided adapter ${adapterFileName} (${claimId}) missing required secret inventory entry ${signature}.`);
      continue;
    }
    if (entry.required !== true) {
      fail(`Guided adapter ${adapterFileName} (${claimId}) required secret ${signature} must set required=true.`);
    }
  }

  if (actionableActionCount === 0 && requiredSecrets.length === 0 && inventoryMap.size === 0) {
    warn(`Guided adapter ${adapterFileName} (${claimId}) has no prefill actions or required secrets.`);
  }
}

function getPropertyName(nameNode) {
  if (!nameNode) return null;
  if (ts.isIdentifier(nameNode)) return nameNode.text;
  if (ts.isStringLiteral(nameNode)) return nameNode.text;
  if (ts.isNumericLiteral(nameNode)) return nameNode.text;
  return null;
}

function parseExpression(node) {
  if (!node) return undefined;

  if (ts.isParenthesizedExpression(node)) return parseExpression(node.expression);
  if (ts.isAsExpression(node) || ts.isSatisfiesExpression(node)) return parseExpression(node.expression);
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
  if (node.kind === ts.SyntaxKind.NullKeyword) return null;
  if (ts.isArrayLiteralExpression(node)) return node.elements.map((element) => parseExpression(element));
  if (ts.isObjectLiteralExpression(node)) return parseObjectLiteral(node);
  if (ts.isIdentifier(node)) return node.text;
  if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.MinusToken) {
    const value = parseExpression(node.operand);
    return typeof value === "number" ? -value : undefined;
  }
  if (ts.isCallExpression(node)) {
    if (
      ts.isIdentifier(node.expression) &&
      node.expression.text === "require" &&
      node.arguments.length === 1 &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      return { __require: node.arguments[0].text };
    }
  }
  return undefined;
}

function parseObjectLiteral(node) {
  const out = {};
  for (const prop of node.properties) {
    if (ts.isPropertyAssignment(prop)) {
      const key = getPropertyName(prop.name);
      if (!key) continue;
      out[key] = parseExpression(prop.initializer);
      continue;
    }
    if (ts.isShorthandPropertyAssignment(prop)) {
      out[prop.name.text] = prop.name.text;
      continue;
    }
  }
  return out;
}

function findConstInitializer(sourceFile, constName) {
  for (const statement of sourceFile.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (!ts.isIdentifier(declaration.name)) continue;
      if (declaration.name.text !== constName) continue;
      return declaration.initializer || null;
    }
  }
  return null;
}

function loadClaims() {
  const filePath = path.join(ROOT, "src/data/top20Claims.ts");
  const source = stripBom(fs.readFileSync(filePath, "utf8"));
  const sourceFile = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const initializer = findConstInitializer(sourceFile, "TOP20_CLAIMS");
  if (!initializer || !ts.isArrayLiteralExpression(initializer)) {
    fail("Could not parse TOP20_CLAIMS array from src/data/top20Claims.ts.");
    return [];
  }
  return parseExpression(initializer) || [];
}

function loadBrandLogoMap() {
  const filePath = path.join(ROOT, "src/data/claimBrandLogos.ts");
  const source = stripBom(fs.readFileSync(filePath, "utf8"));
  const sourceFile = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const initializer = findConstInitializer(sourceFile, "CLAIM_BRAND_LOGOS");
  if (!initializer || !ts.isObjectLiteralExpression(initializer)) {
    fail("Could not parse CLAIM_BRAND_LOGOS object from src/data/claimBrandLogos.ts.");
    return {};
  }
  return parseExpression(initializer) || {};
}

function loadAdapters() {
  const adapterDir = path.join(ROOT, "src/data/adapters");
  const adapters = new Map();
  const adapterFiles = fs
    .readdirSync(adapterDir)
    .filter((name) => name.endsWith(".json") && name.startsWith("claim-"))
    .sort((a, b) => a.localeCompare(b));

  for (const name of adapterFiles) {
    const fullPath = path.join(adapterDir, name);
    try {
      const raw = stripBom(fs.readFileSync(fullPath, "utf8"));
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") {
        fail(`Adapter ${name} is not a JSON object.`);
        continue;
      }
      const claimId = String(parsed.claim_id || "").trim();
      if (!claimId) {
        fail(`Adapter ${name} missing claim_id.`);
        continue;
      }
      adapters.set(claimId, { fileName: name, data: parsed });
    } catch (err) {
      fail(`Adapter ${name} failed JSON parse: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return adapters;
}

function runTscCheck() {
  const result =
    process.platform === "win32"
      ? cp.spawnSync("cmd.exe", ["/d", "/s", "/c", "npx tsc --noEmit"], {
          cwd: ROOT,
          encoding: "utf8",
          shell: false,
        })
      : cp.spawnSync("npx", ["tsc", "--noEmit"], {
          cwd: ROOT,
          encoding: "utf8",
          shell: false,
        });

  if (result.error) {
    fail(`TypeScript check failed to run: ${result.error.message}`);
    return;
  }

  if (result.status !== 0) {
    fail(`TypeScript check failed.\n${result.stdout || ""}\n${result.stderr || ""}`.trim());
  }
}

function assertScreenSortUsage() {
  const screens = [
    "src/screens/ClaimsScreen.tsx",
    "src/screens/QueueScreen.tsx",
    "src/screens/BrowseClaimsScreen.tsx",
  ];
  for (const relPath of screens) {
    const text = readFile(relPath);
    if (!text.includes("sortClaimsByBrandPriority")) {
      fail(`${relPath} is missing sortClaimsByBrandPriority usage.`);
    }
  }
}

function validateClaims(claims, adapters, brandLogos) {
  if (!Array.isArray(claims) || claims.length === 0) {
    fail("No claims loaded from catalog.");
    return;
  }

  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(
    today.getDate(),
  ).padStart(2, "0")}`;

  const seenIds = new Set();
  const seenTitles = new Set();
  const brandsUsed = new Set();

  const logoSourceDir = path.join(ROOT, "src/data");

  for (const claim of claims) {
    const claimId = String(claim.claim_id || "").trim();
    if (!claimId) {
      fail("Claim found without claim_id.");
      continue;
    }

    if (seenIds.has(claimId)) fail(`Duplicate claim_id in catalog: ${claimId}`);
    seenIds.add(claimId);

    const title = String(claim.title || "").trim();
    if (!title) fail(`Claim ${claimId} missing title.`);
    if (seenTitles.has(title)) warn(`Duplicate title found: "${title}"`);
    seenTitles.add(title);

    const brand = String(claim.brand || "").trim();
    if (!brand) fail(`Claim ${claimId} missing brand.`);
    brandsUsed.add(brand);

    if (claim.mode_default !== "guided_webview" && claim.mode_default !== "track_only") {
      fail(`Claim ${claimId} has invalid mode_default: ${String(claim.mode_default)}`);
    }

    if (claim.status !== "open" && claim.status !== "closed") {
      fail(`Claim ${claimId} has invalid status: ${String(claim.status)}`);
    }

    if (!isHttpsUrl(claim.official_info_url)) {
      fail(`Claim ${claimId} official_info_url must be https: ${String(claim.official_info_url)}`);
    }
    if (!isHttpsUrl(claim.official_claim_url)) {
      fail(`Claim ${claimId} official_claim_url must be https: ${String(claim.official_claim_url)}`);
    }

    const deadline = claim.deadline_date;
    if (deadline != null) {
      const normalized = String(deadline).trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
        fail(`Claim ${claimId} has invalid deadline format: ${String(deadline)}`);
      } else if (claim.status === "open" && normalized < todayKey) {
        fail(`Claim ${claimId} is open but has past deadline ${normalized} (today ${todayKey}).`);
      }
    }

    const payout = claim.payout_up_to;
    if (!(payout == null || (typeof payout === "number" && Number.isFinite(payout) && payout > 0))) {
      fail(`Claim ${claimId} has invalid payout_up_to: ${String(payout)}`);
    }

    if (claim.id_requirements && typeof claim.id_requirements !== "object") {
      fail(`Claim ${claimId} id_requirements must be an object.`);
    }

    if (claim.id_requirements?.requires_notice_id && !claim.id_requirements?.primary_label) {
      fail(`Claim ${claimId} requires notice ID but has no primary_label.`);
    }

    const adapterEntry = adapters.get(claimId);
    if (!adapterEntry) {
      fail(`Missing adapter for claim ${claimId}.`);
      continue;
    }
    const adapter = adapterEntry.data;

    if (adapter.mode !== claim.mode_default) {
      fail(
        `Mode mismatch for ${claimId}: claim=${claim.mode_default} adapter=${adapter.mode} (${adapterEntry.fileName})`,
      );
    }
    if (adapter.mode === "guided_webview") {
      validateGuidedFieldInventory(adapter, claimId, adapterEntry.fileName);
    }

    const allowedHosts = Array.isArray(adapter.allowlist?.allowed_hosts) ? adapter.allowlist.allowed_hosts : [];
    if (!allowedHosts.length) {
      fail(`Adapter ${adapterEntry.fileName} has empty allowlist.allowed_hosts.`);
    } else {
      const claimHosts = [parseUrlHost(claim.official_info_url), parseUrlHost(claim.official_claim_url)].filter(Boolean);
      for (const host of claimHosts) {
        const matched = allowedHosts.some((allowed) => hostMatchesAllowed(host, allowed));
        if (!matched) {
          fail(
            `Adapter ${adapterEntry.fileName} allowlist does not cover claim host ${host} for claim ${claimId}.`,
          );
        }
      }
    }

    if (claim.id_requirements?.requires_notice_id) {
      const requiredSecrets = Array.isArray(adapter.requirements?.required_secrets)
        ? adapter.requirements.required_secrets.map((value) => String(value || "").toLowerCase())
        : [];
      const idSecretTypes = new Set([
        "claim_id",
        "claim_number",
        "class_member_id",
        "unique_id",
        "notice_id",
      ]);
      const hasIdSecret = requiredSecrets.some((secret) => idSecretTypes.has(secret));
      if (!hasIdSecret) {
        fail(`ID-required claim ${claimId} has no ID-like required secret in ${adapterEntry.fileName}.`);
      }

      const secondaryLabel = String(claim.id_requirements.secondary_label || "").toLowerCase();
      if (/pin|pass/.test(secondaryLabel)) {
        const hasPin = requiredSecrets.includes("pin") || requiredSecrets.includes("passcode");
        if (!hasPin) {
          fail(`ID-required claim ${claimId} expects PIN/passcode but adapter missing pin/passcode secret.`);
        }
      }
      if (/vin/.test(secondaryLabel)) {
        const hasVin = requiredSecrets.includes("vin") || requiredSecrets.includes("vin_last7");
        if (!hasVin) {
          fail(`ID-required claim ${claimId} expects VIN but adapter missing vin/vin_last7 secret.`);
        }
      }
    }
  }

  for (const brand of brandsUsed) {
    if (!(brand in brandLogos)) {
      fail(`Missing brand logo mapping for brand "${brand}".`);
      continue;
    }
    const mapping = brandLogos[brand];
    if (!mapping || typeof mapping !== "object" || !mapping.__require) {
      warn(`Brand "${brand}" has a non-standard logo mapping.`);
      continue;
    }
    const logoRelPath = String(mapping.__require);
    const logoPath = path.resolve(logoSourceDir, logoRelPath);
    if (!fs.existsSync(logoPath)) {
      fail(`Logo file for brand "${brand}" does not exist: ${mapping.__require}`);
    }
  }

  if (claims.length > 20) {
    warn(`Catalog currently has ${claims.length} claims (file name still top20Claims.ts).`);
  }
}

function printSummary(claims, adapters) {
  console.log("Smoke Test Summary");
  console.log(`- Claims in catalog: ${claims.length}`);
  console.log(`- Adapter files loaded: ${adapters.size}`);
  console.log(`- Warnings: ${warnings.length}`);
  console.log(`- Failures: ${failures.length}`);

  if (warnings.length > 0) {
    console.log("\nWarnings:");
    warnings.forEach((entry, index) => console.log(`  ${index + 1}. ${entry}`));
  }

  if (failures.length > 0) {
    console.log("\nFailures:");
    failures.forEach((entry, index) => console.log(`  ${index + 1}. ${entry}`));
  }
}

function main() {
  runTscCheck();
  const claims = loadClaims();
  const adapters = loadAdapters();
  const brandLogos = loadBrandLogoMap();
  assertScreenSortUsage();
  validateClaims(claims, adapters, brandLogos);
  printSummary(claims, adapters);

  if (failures.length > 0) {
    process.exit(1);
  }
}

main();
